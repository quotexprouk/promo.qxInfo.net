import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { DEFAULT_CHANNEL_LOGO_SRC, type ChannelStory } from '../types';
import { formatMessageTime } from '../utils/formatters';

interface StoryViewerModalProps {
  stories: ChannelStory[];
  channelTitle: string;
  channelPhoto: string;
  isAdmin: boolean;
  onClose: () => void;
  onDeleteStory?: (story: ChannelStory) => Promise<void>;
}

const STORY_DURATION_MS = 5000;

export function StoryViewerModal({
  stories,
  channelTitle,
  channelPhoto,
  isAdmin,
  onClose,
  onDeleteStory,
}: StoryViewerModalProps) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const safeIndex = Math.min(index, Math.max(0, stories.length - 1));
  const current = stories[safeIndex];

  useEffect(() => {
    if (!current) {
      onClose();
      return;
    }
    setProgress(0);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / STORY_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsed >= STORY_DURATION_MS) {
        if (safeIndex < stories.length - 1) {
          setIndex(safeIndex + 1);
        } else {
          onClose();
        }
      }
    }, 60);

    return () => window.clearInterval(timer);
  }, [current?.id, safeIndex, stories.length, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && safeIndex < stories.length - 1) setIndex(safeIndex + 1);
      if (e.key === 'ArrowLeft' && safeIndex > 0) setIndex(safeIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIndex, stories.length, onClose]);

  if (!current) return null;

  const handleDelete = async () => {
    if (!onDeleteStory || deleting) return;
    setDeleting(true);
    try {
      await onDeleteStory(current);
      if (stories.length <= 1) {
        onClose();
      } else if (safeIndex >= stories.length - 1) {
        setIndex(Math.max(0, safeIndex - 1));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${channelTitle} story`}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center"
    >
      <div className="relative w-full max-w-[440px] h-full sm:h-[90dvh] sm:rounded-3xl overflow-hidden bg-black flex flex-col">
        {/* Top progress segments + header */}
        <div className="absolute inset-x-0 top-0 z-20 px-3 pt-3 pb-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent space-y-2.5">
          <div className="flex items-center gap-1">
            {stories.map((st, idx) => (
              <div
                key={st.id}
                className="flex-1 h-[2.5px] rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{
                    width:
                      idx < safeIndex ? '100%' : idx === safeIndex ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={channelPhoto || DEFAULT_CHANNEL_LOGO_SRC}
                alt={channelTitle}
                className="w-8 h-8 rounded-full object-cover border border-white/25 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{channelTitle}</p>
                <p className="text-[10px] text-white/70 tabular-nums">
                  {formatMessageTime(current.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && onDeleteStory && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  aria-label="Delete story"
                  className="w-8 h-8 rounded-full bg-black/45 hover:bg-rose-600/80 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story"
                className="w-8 h-8 rounded-full bg-black/45 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Full-bleed story image */}
        <img
          src={current.imageData}
          alt={current.caption || 'Channel story'}
          className="w-full h-full object-contain bg-black select-none"
        />

        {/* Tap zones for previous/next story */}
        <button
          type="button"
          onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
          aria-label="Previous story"
          className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
        >
          {safeIndex > 0 && (
            <span className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center text-white">
              <ChevronLeft className="w-5 h-5" />
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            if (safeIndex < stories.length - 1) setIndex(safeIndex + 1);
            else onClose();
          }}
          aria-label="Next story"
          className="absolute inset-y-16 right-0 w-2/3 z-10 cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
        >
          {safeIndex < stories.length - 1 && (
            <span className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center text-white">
              <ChevronRight className="w-5 h-5" />
            </span>
          )}
        </button>

        {/* Bottom caption */}
        {current.caption && (
          <div className="absolute inset-x-0 bottom-0 z-20 px-4 pt-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/85 via-black/45 to-transparent">
            <p className="text-sm text-white text-center leading-relaxed break-words">
              {current.caption}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
