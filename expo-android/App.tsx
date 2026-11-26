import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';

type LightMode = 'steady' | 'strobe' | 'sos';

const MODE_OPTIONS: {
  id: LightMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'steady', label: 'Continua', icon: 'sunny-outline' },
  { id: 'strobe', label: 'Destello', icon: 'flash-outline' },
  { id: 'sos', label: 'SOS', icon: 'radio-outline' },
];

const TIMER_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'Sin límite' },
  { minutes: 1, label: '1 min' },
  { minutes: 5, label: '5 min' },
  { minutes: 15, label: '15 min' },
];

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

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [isOn, setIsOn] = useState(false);
  const [pulseLit, setPulseLit] = useState(false);
  const [mode, setMode] = useState<LightMode>('steady');
  const [strobeHz, setStrobeHz] = useState<number>(4);
  const [timerMinutes, setTimerMinutes] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const dialScale = useRef(new Animated.Value(1)).current;
  const haloOpacity = useRef(new Animated.Value(0)).current;

  const isVisuallyLit = isOn && pulseLit;

  useEffect(() => {
    Animated.timing(haloOpacity, {
      toValue: isVisuallyLit ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [haloOpacity, isVisuallyLit]);

  // Keep screen awake while flashlight is active
  useEffect(() => {
    if (isOn) {
      activateKeepAwakeAsync('lumia-torch').catch(() => {});
    } else {
      deactivateKeepAwake('lumia-torch').catch(() => {});
    }
    return () => {
      deactivateKeepAwake('lumia-torch').catch(() => {});
    };
  }, [isOn]);

  // Strobe and SOS timing loop
  useEffect(() => {
    if (!isOn) {
      setPulseLit(false);
      return;
    }

    if (mode === 'steady') {
      setPulseLit(true);
      return;
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    if (mode === 'strobe') {
      const halfPeriod = Math.max(45, Math.round(1000 / (strobeHz * 2)));
      let lit = true;
      const tick = () => {
        if (cancelled) return;
        setPulseLit(lit);
        lit = !lit;
        timerId = setTimeout(tick, halfPeriod);
      };
      tick();
    } else {
      let stepIndex = 0;
      const runStep = () => {
        if (cancelled) return;
        const step = SOS_SEQUENCE[stepIndex];
        setPulseLit(step.lit);
        stepIndex = (stepIndex + 1) % SOS_SEQUENCE.length;
        timerId = setTimeout(runStep, step.duration);
      };
      runStep();
    }

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [isOn, mode, strobeHz]);

  const turnOff = useCallback(() => {
    setIsOn(false);
    setPulseLit(false);
    setRemainingSeconds(null);
  }, []);

  // Auto-off countdown
  useEffect(() => {
    if (!isOn || remainingSeconds === null) return;
    if (remainingSeconds <= 0) {
      turnOff();
      return;
    }

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        return prev <= 1 ? 0 : prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOn, remainingSeconds, turnOff]);

  const handleTogglePower = async () => {
    Animated.sequence([
      Animated.timing(dialScale, {
        toValue: 0.94,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(dialScale, {
        toValue: 1,
        friction: 5,
        tension: 180,
        useNativeDriver: true,
      }),
    ]).start();

    if (isOn) {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      turnOff();
      return;
    }

    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        setPermissionNotice(
          result.canAskAgain
            ? 'Permite el acceso a la cámara para encender el flash LED.'
            : 'Permiso denegado. Activa el permiso de cámara desde los ajustes de Android.'
        );
        return;
      }
    }

    setPermissionNotice(null);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsOn(true);
    setPulseLit(true);
    setRemainingSeconds(timerMinutes > 0 ? timerMinutes * 60 : null);
  };

  const handleSelectMode = (nextMode: LightMode) => {
    Haptics.selectionAsync().catch(() => {});
    setMode(nextMode);
  };

  const handleSelectTimer = (minutes: number) => {
    Haptics.selectionAsync().catch(() => {});
    setTimerMinutes(minutes);
    if (isOn) {
      setRemainingSeconds(minutes > 0 ? minutes * 60 : null);
    } else {
      setRemainingSeconds(null);
    }
  };

  const modeLabel =
    mode === 'steady' ? 'Continua' : mode === 'strobe' ? 'Destello' : 'Señal SOS';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" backgroundColor="#101114" />

      {/* Hidden 1x1 CameraView surface that drives the real Android LED torch */}
      {isOn && permission?.granted ? (
        <CameraView
          style={styles.hiddenCamera}
          facing="back"
          enableTorch={pulseLit}
          pointerEvents="none"
        />
      ) : null}

      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Text style={styles.brandTitle}>Lumia</Text>
          <Text style={styles.brandSeparator}>·</Text>
          <Text style={styles.brandSubtitle}>Android LED</Text>
        </View>
      </View>

      {/* Main Content */}
      <View style={styles.main}>
        {/* Center Power Dial */}
        <View style={styles.dialContainer}>
          <Animated.View
            pointerEvents="none"
            style={[styles.halo, { opacity: haloOpacity }]}
          />

          <View
            style={[
              styles.outerRing,
              isVisuallyLit ? styles.outerRingLit : null,
            ]}
          >
            <Animated.View style={{ transform: [{ scale: dialScale }] }}>
              <Pressable
                onPress={handleTogglePower}
                accessibilityRole="button"
                accessibilityState={{ selected: isOn }}
                accessibilityLabel={
                  isOn ? 'Apagar linterna LED' : 'Encender linterna LED'
                }
                style={[
                  styles.powerButton,
                  isVisuallyLit ? styles.powerButtonLit : styles.powerButtonOff,
                ]}
              >
                <View
                  style={[
                    styles.innerBezel,
                    isVisuallyLit
                      ? styles.innerBezelLit
                      : styles.innerBezelOff,
                  ]}
                />
                <Ionicons
                  name="power"
                  size={46}
                  color={isVisuallyLit ? '#1B1610' : '#E7E4DE'}
                />
                <Text
                  style={[
                    styles.powerButtonText,
                    isVisuallyLit
                      ? styles.powerButtonTextLit
                      : styles.powerButtonTextOff,
                  ]}
                >
                  {isOn ? 'Encendida' : 'Encender'}
                </Text>
              </Pressable>
            </Animated.View>
          </View>

          <View style={styles.statusMeta}>
            <View style={styles.statusRow}>
              <Text
                style={[
                  styles.statusPrimary,
                  isOn ? styles.statusPrimaryActive : null,
                ]}
              >
                {isOn ? 'Flash LED activo' : 'Flash LED listo'}
              </Text>
              <Text style={styles.statusDot}>·</Text>
              <Text style={styles.statusSecondary}>{modeLabel}</Text>
            </View>

            {remainingSeconds !== null && isOn ? (
              <Text style={styles.countdownText}>
                Apagado automático en {formatSeconds(remainingSeconds)}
              </Text>
            ) : (
              <Text style={styles.helperText}>
                {isOn
                  ? 'Toca el botón central para apagar'
                  : 'Toca para activar la linterna trasera'}
              </Text>
            )}
          </View>
        </View>

        {/* Bottom Thumb-Zone Controls */}
        <View style={styles.controlsCard}>
          {permissionNotice ? (
            <View style={styles.noticeBox}>
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color="#FCD34D"
                style={styles.noticeIcon}
              />
              <View style={styles.noticeContent}>
                <Text style={styles.noticeText}>{permissionNotice}</Text>
                {permission && !permission.canAskAgain ? (
                  <Pressable
                    onPress={() => Linking.openSettings()}
                    style={styles.settingsLinkBtn}
                  >
                    <Text style={styles.settingsLinkText}>Abrir ajustes</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Mode Selector */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>Modo de luz</Text>
            <View style={styles.segmentedTrack}>
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => handleSelectMode(opt.id)}
                    style={[
                      styles.segmentBtn,
                      active ? styles.segmentBtnAccent : null,
                    ]}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={16}
                      color={active ? '#1B1610' : '#9F9B93'}
                    />
                    <Text
                      style={[
                        styles.segmentText,
                        active ? styles.segmentTextAccent : null,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Strobe Frequency Stepper */}
          {mode === 'strobe' ? (
            <View style={[styles.sectionBlock, styles.sectionDivider]}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionLabel}>Velocidad de destello</Text>
                <Text style={styles.hzValue}>{strobeHz} Hz</Text>
              </View>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setStrobeHz((v) => Math.max(1, v - 1));
                  }}
                  accessibilityLabel="Reducir velocidad de destello"
                  style={styles.stepperBtn}
                >
                  <Ionicons name="remove" size={18} color="#F4F2EE" />
                </Pressable>

                <View style={styles.hzPresets}>
                  {[1, 2, 4, 7, 10].map((hz) => {
                    const selected = strobeHz === hz;
                    return (
                      <Pressable
                        key={hz}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          setStrobeHz(hz);
                        }}
                        style={[
                          styles.hzChip,
                          selected ? styles.hzChipActive : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.hzChipText,
                            selected ? styles.hzChipTextActive : null,
                          ]}
                        >
                          {hz}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setStrobeHz((v) => Math.min(10, v + 1));
                  }}
                  accessibilityLabel="Aumentar velocidad de destello"
                  style={styles.stepperBtn}
                >
                  <Ionicons name="add" size={18} color="#F4F2EE" />
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Auto-Off Timer */}
          <View style={[styles.sectionBlock, styles.sectionDivider]}>
            <View style={styles.timerLabelRow}>
              <Ionicons name="time-outline" size={14} color="#9F9B93" />
              <Text style={styles.sectionLabel}>Apagado automático</Text>
            </View>
            <View style={styles.segmentedTrack}>
              {TIMER_OPTIONS.map((opt) => {
                const active = timerMinutes === opt.minutes;
                return (
                  <Pressable
                    key={opt.minutes}
                    onPress={() => handleSelectTimer(opt.minutes)}
                    style={[
                      styles.segmentBtn,
                      active ? styles.segmentBtnSurface : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timerText,
                        active ? styles.timerTextActive : null,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#101114',
  },
  hiddenCamera: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0.01,
    top: 0,
    left: 0,
  },
  header: {
    height: 56,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F4F2EE',
    letterSpacing: -0.3,
  },
  brandSeparator: {
    fontSize: 14,
    color: '#59564F',
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8D8981',
  },
  main: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  dialContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  outerRing: {
    width: 236,
    height: 236,
    borderRadius: 118,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerRingLit: {
    borderColor: 'rgba(253, 230, 138, 0.45)',
  },
  powerButton: {
    width: 184,
    height: 184,
    borderRadius: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  powerButtonOff: {
    backgroundColor: '#1B1D23',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    elevation: 10,
  },
  powerButtonLit: {
    backgroundColor: '#FBBF24',
    borderColor: '#FEF3C7',
    elevation: 18,
  },
  innerBezel: {
    position: 'absolute',
    top: 12,
    right: 12,
    bottom: 12,
    left: 12,
    borderRadius: 80,
    borderWidth: 1,
  },
  innerBezelOff: {
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  innerBezelLit: {
    borderColor: 'rgba(27, 22, 16, 0.16)',
  },
  powerButtonText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  powerButtonTextOff: {
    color: '#B5B1AA',
  },
  powerButtonTextLit: {
    color: '#1B1610',
  },
  statusMeta: {
    marginTop: 18,
    alignItems: 'center',
    gap: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPrimary: {
    fontSize: 14,
    color: '#B8B4AC',
  },
  statusPrimaryActive: {
    fontWeight: '600',
    color: '#F4F2EE',
  },
  statusDot: {
    fontSize: 14,
    color: '#59564F',
  },
  statusSecondary: {
    fontSize: 14,
    color: '#B8B4AC',
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#FCD34D',
    fontVariant: ['tabular-nums'],
  },
  helperText: {
    fontSize: 12,
    color: '#7D7A74',
  },
  controlsCard: {
    backgroundColor: '#17181D',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    padding: 16,
    gap: 16,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 12,
    gap: 10,
  },
  noticeIcon: {
    marginTop: 1,
  },
  noticeContent: {
    flex: 1,
    gap: 6,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#D4D0C8',
  },
  settingsLinkBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  settingsLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FBBF24',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionDivider: {
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#9F9B93',
  },
  timerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hzValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FCD34D',
    fontVariant: ['tabular-nums'],
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#101114',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    padding: 5,
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  segmentBtnAccent: {
    backgroundColor: '#FBBF24',
  },
  segmentBtnSurface: {
    backgroundColor: '#24262D',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#9F9B93',
  },
  segmentTextAccent: {
    fontWeight: '700',
    color: '#1B1610',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8D8981',
  },
  timerTextActive: {
    color: '#F4F2EE',
    fontWeight: '600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#101114',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hzPresets: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  hzChip: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#101114',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  hzChipActive: {
    backgroundColor: '#24262D',
    borderColor: 'rgba(251, 191, 36, 0.45)',
  },
  hzChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#8D8981',
    fontVariant: ['tabular-nums'],
  },
  hzChipTextActive: {
    color: '#FCD34D',
    fontWeight: '700',
  },
});
