import {
  AlertCircle,
  Clock,
  Radio,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { PowerDial } from './components/PowerDial';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useFlashlight } from './hooks/useFlashlight';
import { LightMode, TIMER_OPTIONS } from './types/flashlight';
import { triggerHaptic } from './utils/sound';

const MODE_OPTIONS: { id: LightMode; label: string; icon: typeof Sun }[] = [
  { id: 'steady', label: 'Continua', icon: Sun },
  { id: 'strobe', label: 'Destello', icon: Zap },
  { id: 'sos', label: 'SOS', icon: Radio },
];

export default function App() {
  const {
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
    statusMessage,
    isAcquiring,
    isAndroidDevice,
    togglePower,
  } = useFlashlight();

  return (
    <div className="relative min-h-dvh flex flex-col bg-[#101114] text-[#F4F2EE] overflow-x-hidden">
      {/* Subtle ambient background tint when LED is active */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{
          opacity: isOn && pulseLit ? 0.16 : 0,
          background:
            'radial-gradient(circle at 50% 28%, #FFE5B4, transparent 65%)',
        }}
      />

      {/* Compact Android Mobile Top Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-white/[0.06] bg-[#101114]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-md items-center justify-between px-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="text-lg font-bold tracking-tight text-[#F4F2EE]">
              Lumia
            </span>
            <span aria-hidden="true" className="text-[#59564F]">
              ·
            </span>
            <span className="text-xs font-medium text-[#8D8981]">
              Android LED
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setSoundEnabled((prev) => !prev);
              }}
              aria-label={soundEnabled ? 'Silenciar clic táctil' : 'Activar clic táctil'}
              aria-pressed={soundEnabled}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B5B1AA] hover:bg-white/[0.06] hover:text-[#F4F2EE] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {soundEnabled ? (
                <Volume2 className="h-5 w-5" />
              ) : (
                <VolumeX className="h-5 w-5 text-[#6F6C66]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Mobile-First One-Handed Layout */}
      <main className="relative z-10 flex-1 flex flex-col justify-between mx-auto w-full max-w-md px-4 pt-4 pb-6">
        {/* Center Stretch Zone: Tactile Optical Power Dial */}
        <section
          aria-label="Control principal de linterna"
          className="flex-1 flex flex-col items-center justify-center my-2"
        >
          <PowerDial
            isOn={isOn}
            pulseLit={pulseLit}
            isAcquiring={isAcquiring}
            mode={mode}
            remainingSeconds={remainingSeconds}
            onToggle={() => void togglePower()}
          />
        </section>

        {/* Natural Thumb Zone: Android Controls */}
        <section
          aria-label="Ajustes de linterna Android"
          className="w-full"
        >
          <div className="rounded-3xl bg-[#17181D] border border-white/[0.07] p-4 sm:p-5 space-y-5">
            {/* Hardware compatibility or permission notice */}
            {(statusMessage || !isAndroidDevice) && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 text-xs leading-relaxed text-[#D4D0C8]"
              >
                <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <p>
                  {statusMessage ??
                    'Diseñada exclusivamente para celulares Android (Chrome). Ábrela desde tu teléfono para encender el flash LED trasero.'}
                </p>
              </div>
            )}

            {/* Light Mode Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-[#9F9B93]">
                  Modo de luz
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#101114] p-1.5 border border-white/[0.05]">
                {MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        setMode(opt.id);
                      }}
                      className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                        active
                          ? 'bg-amber-400 text-[#1B1610] font-semibold shadow-sm'
                          : 'text-[#9F9B93] hover:text-[#F4F2EE]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strobe Frequency Slider */}
            {mode === 'strobe' && (
              <div className="pt-1 border-t border-white/[0.06]">
                <div className="flex items-center justify-between mb-2.5 pt-3">
                  <label
                    htmlFor="strobe-hz-slider"
                    className="text-xs font-medium text-[#9F9B93]"
                  >
                    Velocidad de destello
                  </label>
                  <span className="font-mono text-xs tabular-nums text-amber-300">
                    {strobeHz} Hz
                  </span>
                </div>
                <input
                  id="strobe-hz-slider"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={strobeHz}
                  onChange={(e) => setStrobeHz(Number(e.target.value))}
                  className="lumia-slider w-full"
                  style={{
                    background: `linear-gradient(to right, #FBBF24 0%, #FBBF24 ${((strobeHz - 1) / 9) * 100}%, rgba(255,255,255,0.12) ${((strobeHz - 1) / 9) * 100}%, rgba(255,255,255,0.12) 100%)`,
                    borderRadius: '9999px',
                    height: '6px',
                  }}
                />
                <div className="mt-1.5 flex justify-between text-[11px] text-[#73706A]">
                  <span>Suave</span>
                  <span>Rápido</span>
                </div>
              </div>
            )}

            {/* Auto-Off Timer */}
            <div className="pt-1 border-t border-white/[0.06]">
              <div className="flex items-center justify-between mb-2 pt-3">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#9F9B93]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Apagado automático</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[#101114] p-1.5 border border-white/[0.05]">
                {TIMER_OPTIONS.map((opt) => {
                  const active = timerMinutes === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => selectTimer(opt.minutes)}
                      className={`min-h-[44px] rounded-xl px-2 text-xs font-medium transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                        active
                          ? 'bg-[#24262D] text-[#F4F2EE] shadow-sm'
                          : 'text-[#8D8981] hover:text-[#D4D0C8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
