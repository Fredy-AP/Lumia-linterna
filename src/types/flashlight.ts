export type LightMode = 'steady' | 'strobe' | 'sos';

export const TIMER_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'Sin límite' },
  { minutes: 1, label: '1 min' },
  { minutes: 5, label: '5 min' },
  { minutes: 15, label: '15 min' },
];

export interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

export interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

export type HardwareStatus =
  | 'idle'
  | 'led-active'
  | 'unsupported'
  | 'permission-denied'
  | 'not-android';
