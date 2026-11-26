import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HardwareStatus,
  LightMode,
  TorchCapabilities,
  TorchConstraintSet,
} from '../types/flashlight';
import { playSwitchClick, triggerHaptic } from '../utils/sound';

// Standard Morse SOS cadence in ms:
// Dot = 180ms, Dash = 540ms, Intra-char gap = 180ms, Inter-char gap = 420ms, Word pause = 1100ms
const SOS_SEQUENCE: { lit: boolean; duration: number }[] = [
  { lit: true, duration: 180 },
  { lit: false, duration: 180 },
  { lit: true, duration: 180 },
  { lit: false, duration: 180 },
  { lit: true, duration: 180 },
  { lit: false, duration: 420 },
  { lit: true, duration: 540 },
  { lit: false, duration: 180 },
  { lit: true, duration: 540 },
  { lit: false, duration: 180 },
  { lit: true, duration: 540 },
  { lit: false, duration: 420 },
  { lit: true, duration: 180 },
  { lit: false, duration: 180 },
  { lit: true, duration: 180 },
  { lit: false, duration: 180 },
  { lit: true, duration: 180 },
  { lit: false, duration: 1100 },
];

function detectIsAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function useFlashlight() {
  const [isOn, setIsOn] = useState(false);
  const [pulseLit, setPulseLit] = useState(false);
  const [mode, setMode] = useState<LightMode>('steady');
  const [strobeHz, setStrobeHz] = useState<number>(4);
  const [timerMinutes, setTimerMinutes] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [hardwareStatus, setHardwareStatus] = useState<HardwareStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isAcquiring, setIsAcquiring] = useState<boolean>(false);
  const [isAndroidDevice] = useState<boolean>(() => detectIsAndroid());

  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {
        // Wake lock is optional
      }
    }
  }, []);

  const stopCameraTrack = useCallback(async () => {
    const track = trackRef.current;
    if (track) {
      try {
        const capabilities = track.getCapabilities?.() as TorchCapabilities | undefined;
        if (capabilities?.torch) {
          await track.applyConstraints({
            advanced: [{ torch: false } as TorchConstraintSet],
          });
        }
      } catch {
        // Ignore constraint errors on shutdown
      }
      try {
        track.stop();
      } catch {
        // Ignore stop errors
      }
      trackRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }
  }, []);

  const applyTorchState = useCallback(async (lit: boolean): Promise<boolean> => {
    const track = trackRef.current;
    if (!track || track.readyState !== 'live') return false;
    try {
      await track.applyConstraints({
        advanced: [{ torch: lit } as TorchConstraintSet],
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  /**
   * Acquires the rear Android camera track that explicitly supports `torch`.
   * On multi-camera Android phones, checks available rear cameras if the default
   * environment lens does not expose the LED flash capability.
   */
  const acquireAndroidTorchTrack = useCallback(async (): Promise<{
    stream: MediaStream;
    track: MediaStreamTrack;
  } | null> => {
    // 1. Try default rear environment camera first
    const initialStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });

    const initialTrack = initialStream.getVideoTracks()[0];
    const initialCaps = initialTrack?.getCapabilities?.() as TorchCapabilities | undefined;
    if (initialTrack && initialCaps?.torch) {
      return { stream: initialStream, track: initialTrack };
    }

    // Stop initial track if it has no torch capability, then inspect all rear cameras
    const initialDeviceId = initialTrack?.getSettings?.().deviceId;
    initialStream.getTracks().forEach((t) => t.stop());

    if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter(
        (d) => d.kind === 'videoinput' && d.deviceId && d.deviceId !== initialDeviceId
      );

      // Prefer back/rear cameras first by label, then any remaining camera
      const sortedInputs = [...videoInputs].sort((a, b) => {
        const aBack = /back|rear|trasera|environment|0/i.test(a.label) ? 0 : 1;
        const bBack = /back|rear|trasera|environment|0/i.test(b.label) ? 0 : 1;
        return aBack - bBack;
      });

      for (const device of sortedInputs) {
        try {
          const candidateStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: device.deviceId } },
            audio: false,
          });
          const candidateTrack = candidateStream.getVideoTracks()[0];
          const caps = candidateTrack?.getCapabilities?.() as TorchCapabilities | undefined;
          if (candidateTrack && caps?.torch) {
            return { stream: candidateStream, track: candidateTrack };
          }
          candidateStream.getTracks().forEach((t) => t.stop());
        } catch {
          // Try next camera lens
        }
      }
    }

    return null;
  }, []);

  const initLedHardware = useCallback(async (): Promise<boolean> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setHardwareStatus(isAndroidDevice ? 'unsupported' : 'not-android');
      setStatusMessage(
        isAndroidDevice
          ? 'Usa Google Chrome o un navegador compatible en Android para controlar el flash LED.'
          : 'Esta aplicación está diseñada para activar el flash LED de un celular Android.'
      );
      return false;
    }

    setIsAcquiring(true);
    try {
      const acquired = await acquireAndroidTorchTrack();
      if (!acquired) {
        setHardwareStatus(isAndroidDevice ? 'unsupported' : 'not-android');
        setStatusMessage(
          isAndroidDevice
            ? 'No se encontró acceso al flash LED trasero en este navegador Android. Prueba abrirla en Google Chrome.'
            : 'No se detectó flash LED de celular Android en este dispositivo. Ábrela desde Chrome en Android.'
        );
        return false;
      }

      streamRef.current = acquired.stream;
      trackRef.current = acquired.track;
      await acquired.track.applyConstraints({
        advanced: [{ torch: true } as TorchConstraintSet],
      });
      setHardwareStatus('led-active');
      setStatusMessage(null);
      return true;
    } catch (err) {
      const errorName = err instanceof DOMException ? err.name : '';
      if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
        setHardwareStatus('permission-denied');
        setStatusMessage(
          'Permite el acceso a la cámara en tu celular Android para que el navegador pueda encender el flash LED.'
        );
      } else {
        setHardwareStatus(isAndroidDevice ? 'unsupported' : 'not-android');
        setStatusMessage(
          isAndroidDevice
            ? 'No pudimos acceder al flash LED. Verifica que otra app (como la cámara) no lo esté usando.'
            : 'Flash LED disponible únicamente en celulares Android compatibles.'
        );
      }
      return false;
    } finally {
      setIsAcquiring(false);
    }
  }, [acquireAndroidTorchTrack, isAndroidDevice]);

  const turnOff = useCallback(async () => {
    setIsOn(false);
    setPulseLit(false);
    setRemainingSeconds(null);
    await stopCameraTrack();
    await releaseWakeLock();
    if (hardwareStatus === 'led-active') {
      setHardwareStatus('idle');
    }
  }, [hardwareStatus, releaseWakeLock, stopCameraTrack]);

  const turnOn = useCallback(async () => {
    setIsOn(true);
    setPulseLit(true);
    await acquireWakeLock();

    if (timerMinutes > 0) {
      setRemainingSeconds(timerMinutes * 60);
    } else {
      setRemainingSeconds(null);
    }

    const ok = await initLedHardware();
    if (!ok) {
      setIsOn(false);
      setPulseLit(false);
      setRemainingSeconds(null);
      await releaseWakeLock();
    }
  }, [acquireWakeLock, initLedHardware, releaseWakeLock, timerMinutes]);

  const togglePower = useCallback(async () => {
    if (isAcquiring) return;
    const nextOn = !isOn;
    playSwitchClick(nextOn, soundEnabled);
    triggerHaptic(nextOn ? [18, 28, 12] : 14);

    if (nextOn) {
      await turnOn();
    } else {
      await turnOff();
    }
  }, [isAcquiring, isOn, soundEnabled, turnOff, turnOn]);

  const selectTimer = useCallback(
    (minutes: number) => {
      triggerHaptic(10);
      setTimerMinutes(minutes);
      if (isOn) {
        setRemainingSeconds(minutes > 0 ? minutes * 60 : null);
      } else {
        setRemainingSeconds(null);
      }
    },
    [isOn]
  );

  // Strobe & SOS modulation loop driving the Android hardware LED & dial feedback
  useEffect(() => {
    if (!isOn) {
      setPulseLit(false);
      return;
    }

    if (mode === 'steady') {
      setPulseLit(true);
      if (trackRef.current) {
        void applyTorchState(true);
      }
      return;
    }

    let cancelled = false;
    let timeoutId: number | undefined;

    if (mode === 'strobe') {
      const halfPeriodMs = Math.max(45, Math.round(1000 / (strobeHz * 2)));
      let lit = true;
      const tick = () => {
        if (cancelled) return;
        setPulseLit(lit);
        if (trackRef.current) {
          void applyTorchState(lit);
        }
        lit = !lit;
        timeoutId = window.setTimeout(tick, halfPeriodMs);
      };
      tick();
    } else if (mode === 'sos') {
      let stepIndex = 0;
      const runStep = () => {
        if (cancelled) return;
        const step = SOS_SEQUENCE[stepIndex];
        setPulseLit(step.lit);
        if (trackRef.current) {
          void applyTorchState(step.lit);
        }
        stepIndex = (stepIndex + 1) % SOS_SEQUENCE.length;
        timeoutId = window.setTimeout(runStep, step.duration);
      };
      runStep();
    }

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [applyTorchState, isOn, mode, strobeHz]);

  // Countdown auto-off timer
  useEffect(() => {
    if (!isOn || remainingSeconds === null) return;
    if (remainingSeconds <= 0) {
      void turnOff();
      return;
    }

    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [isOn, remainingSeconds, turnOff]);

  // Release camera & wake lock on unmount
  useEffect(() => {
    return () => {
      void stopCameraTrack();
      void releaseWakeLock();
    };
  }, [releaseWakeLock, stopCameraTrack]);

  return {
    isOn,
    pulseLit,
    mode,
    setMode,
    strobeHz,
    setStrobeHz,
    timerMinutes,
    selectTimer,
    remainingSeconds,
    soundEnabled,
    setSoundEnabled,
    hardwareStatus,
    statusMessage,
    isAcquiring,
    isAndroidDevice,
    togglePower,
  };
}
