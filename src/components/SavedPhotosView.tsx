import { Bookmark, Trash2, Hash } from 'lucide-react';
import type { PhotoBookmark } from '../types';
import { formatListTime } from '../utils/formatters';

interface SavedPhotosViewProps {
  bookmarks: PhotoBookmark[];
  onRemove: (bookmark: PhotoBookmark) => void;
  onOpenChannel: (channelId: string) => void;
  onOpenLightbox: (bm: PhotoBookmark) => void;
}

export function SavedPhotosView({
  bookmarks,
  onRemove,
  onOpenChannel,
  onOpenLightbox,
}: SavedPhotosViewProps) {
  return (
    <div className="flex flex-col h-full bg-[#F0F4F8] dark:bg-[#0E1621]">
      <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#17212B] border-b border-slate-200 dark:border-[#0B121B] shrink-0">
        <h1 className="text-base font-semibold">Saved Photos</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your saved chart setups &amp; photos · <span className="tabular-nums">{bookmarks.length}</span> saved
        </p>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 sm:p-6">
        {bookmarks.length === 0 ? (
          <div className="max-w-md mx-auto py-20 text-center space-y-3">
            <span className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Bookmark className="w-6 h-6" />
            </span>
            <h2 className="text-base font-semibold">No saved photos yet</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              গুরুত্বপূর্ণ চার্ট সেটআপ বা ট্রেডিং ফটো বুকমার্ক করে এখানে প্রাইভেটভাবে সেভ করে রাখুন।
            </p>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 pb-8">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="rounded-2xl overflow-hidden bg-white dark:bg-[#17212B] border border-slate-200 dark:border-[#223244] flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onOpenLightbox(bm)}
                  className="w-full aspect-[4/3] bg-slate-950 overflow-hidden cursor-zoom-in group"
                >
                  <img
                    src={bm.imageData}
                    alt={bm.imageTitle || 'Saved photo'}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </button>
                <div className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {bm.imageTitle || 'Saved Photo'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Shared by {bm.senderName} · {formatListTime(bm.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenChannel(bm.channelId)}
                      title="Go to channel"
                      aria-label="Go to channel"
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#232E3C] text-sky-600 dark:text-sky-400 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#2D3C4E] cursor-pointer"
                    >
                      <Hash className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(bm)}
                      title="Remove bookmark"
                      aria-label="Remove bookmark"
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#232E3C] text-slate-500 hover:text-rose-500 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-[#2D3C4E] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
