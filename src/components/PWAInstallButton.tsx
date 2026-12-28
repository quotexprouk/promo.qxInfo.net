import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#4DA3FF] hover:bg-white/5 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#4DA3FF] hover:bg-white/5 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Install App (iOS)
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-2xl bg-[#1C1C1E] border border-white/10 p-5 space-y-3 text-white"
            >
              <h3 className="text-sm font-semibold">Install on iPhone / iPad</h3>
              <p className="text-xs text-white/75 leading-relaxed">
                1. Safari টুলবারে <strong>Share</strong> বাটনে ট্যাপ করুন।
                <br />
                2. নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
