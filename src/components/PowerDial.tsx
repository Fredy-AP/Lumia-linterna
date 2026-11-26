import { Power } from 'lucide-react';
import { motion } from 'motion/react';
import { LightMode } from '../types/flashlight';

interface PowerDialProps {
  isOn: boolean;
  pulseLit: boolean;
  isAcquiring: boolean;
  mode: LightMode;
  remainingSeconds: number | null;
  onToggle: () => void;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PowerDial({
  isOn,
  pulseLit,
  isAcquiring,
  mode,
  remainingSeconds,
  onToggle,
}: PowerDialProps) {
  const isVisuallyLit = isOn && pulseLit;
  const modeLabel =
    mode === 'steady' ? 'Continua' : mode === 'strobe' ? 'Destello' : 'Señal SOS';

  return (
    <div className="relative flex flex-col items-center justify-center py-3 select-none">
      {/* Ambient warm LED halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-80 w-80 rounded-full transition-opacity duration-200"
        style={{
          opacity: isVisuallyLit ? 0.9 : 0,
          background:
            'radial-gradient(circle, rgba(255, 214, 128, 0.42) 0%, rgba(245, 158, 11, 0.14) 44%, rgba(16, 17, 20, 0) 74%)',
          filter: 'blur(18px)',
        }}
      />

      {/* Precision concentric lens housing */}
      <div className="relative flex items-center justify-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 260 260"
          className="h-64 w-64 transition-transform duration-300"
          style={{
            transform: isVisuallyLit ? 'scale(1.02)' : 'scale(1)',
          }}
        >
          <circle
            cx="130"
            cy="130"
            r="124"
            fill="none"
            stroke={isVisuallyLit ? '#FDE68A' : 'rgba(255,255,255,0.08)'}
            strokeOpacity={isVisuallyLit ? 0.4 : 1}
            strokeWidth="1"
          />
          <circle
            cx="130"
            cy="130"
            r="112"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
        </svg>

        {/* Main tactile hardware button */}
        <motion.button
          type="button"
          onClick={onToggle}
          disabled={isAcquiring}
          aria-pressed={isOn}
          aria-label={isOn ? 'Apagar linterna LED' : 'Encender linterna LED'}
          whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 450, damping: 28 }}
          className="
            absolute flex flex-col items-center justify-center
            h-44 w-44 rounded-full
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#101114]
            transition-all duration-200 cursor-pointer
            disabled:opacity-70 disabled:cursor-wait
          "
          style={{
            background: isVisuallyLit
              ? 'radial-gradient(circle at 50% 35%, #FFF3C4, #F59E0B 88%)'
              : 'radial-gradient(circle at 50% 28%, #272930 0%, #17181C 72%, #121316 100%)',
            boxShadow: isVisuallyLit
              ? '0 0 52px rgba(251, 191, 36, 0.45), inset 0 2px 6px rgba(255,255,255,0.7), inset 0 -6px 14px rgba(180,83,9,0.35)'
              : '0 18px 40px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,255,255,0.12), inset 0 -4px 10px rgba(0,0,0,0.55)',
            border: isVisuallyLit
              ? '1px solid rgba(255, 248, 224, 0.75)'
              : '1px solid rgba(255, 255, 255, 0.09)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-full border transition-colors duration-200"
            style={{
              borderColor: isVisuallyLit
                ? 'rgba(27, 22, 16, 0.14)'
                : 'rgba(255, 255, 255, 0.05)',
            }}
          />

          <Power
            className={`h-11 w-11 transition-colors duration-150 ${
              isVisuallyLit ? 'text-[#1B1610]' : 'text-[#E7E4DE]'
            }`}
            strokeWidth={2}
          />
          <span
            className={`mt-2.5 text-sm font-semibold tracking-tight transition-colors duration-150 ${
              isVisuallyLit ? 'text-[#1B1610]' : 'text-[#B5B1AA]'
            }`}
          >
            {isAcquiring ? 'Activando...' : isOn ? 'Encendida' : 'Encender'}
          </span>
        </motion.button>
      </div>

      {/* Unboxed clean state metadata */}
      <div className="mt-4 flex flex-col items-center gap-1 text-center">
        <div className="flex items-center gap-2 text-sm text-[#B8B4AC]">
          <span className={isOn ? 'font-medium text-[#F4F2EE]' : ''}>
            {isOn ? 'Flash LED activo' : 'Flash LED listo'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{modeLabel}</span>
        </div>

        {remainingSeconds !== null && isOn ? (
          <p className="font-mono text-xs tabular-nums text-amber-300/90">
            Apagado automático en {formatSeconds(remainingSeconds)}
          </p>
        ) : (
          <p className="text-xs text-[#7D7A74]">
            {isOn
              ? 'Toca el botón central para apagar'
              : 'Toca para activar la linterna trasera'}
          </p>
        )}
      </div>
    </div>
  );
}
