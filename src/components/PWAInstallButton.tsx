import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled || !isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="min-h-[44px] flex items-center gap-1.5 rounded-xl bg-amber-400/15 px-3 text-xs font-medium text-amber-200 hover:bg-amber-400/25 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
    >
      <Download className="h-4 w-4" />
      <span>Instalar</span>
    </button>
  );
}
