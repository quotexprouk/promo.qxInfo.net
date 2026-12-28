import { useEffect } from 'react';
import { X, Download } from 'lucide-react';

interface PhotoLightboxProps {
  src: string | null;
  title?: string;
  senderName?: string;
  onClose: () => void;
}

export function PhotoLightbox({ src, title, senderName, onClose }: PhotoLightboxProps) {
  useEffect(() => {
    if (!src) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  const safeFilename = (title || 'qxinfo-chart')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'qxinfo-photo';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Photo preview'}
      className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex flex-col"
      onClick={onClose}
    >
      <div
        className="px-4 py-3 flex items-center justify-between gap-4 border-b border-white/10 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 text-white">
          <p className="text-sm font-semibold truncate">{title || 'Shared Photo'}</p>
          {senderName && <p className="text-xs text-slate-300 truncate">Shared by {senderName}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={src}
            download={safeFilename}
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4" />
            Save
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo preview"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
        <img
          src={src}
          alt={title || 'Shared community photo'}
          onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-[85vh] rounded-xl object-contain shadow-2xl"
        />
      </div>
    </div>
  );
}
