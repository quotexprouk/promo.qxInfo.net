import {
  Bookmark,
  BookmarkCheck,
  Image as ImageIcon,
  Heart,
  MessageCircle,
  Hash,
} from 'lucide-react';
import type { Channel, Message, ReactionEmoji } from '../types';
import { formatListTime } from '../utils/formatters';
import { Avatar } from './Avatar';

interface PhotoFeedViewProps {
  photos: Message[];
  channels: Channel[];
  loading: boolean;
  bookmarkedMessageIds: Set<string>;
  userReactions: Record<string, ReactionEmoji | null>;
  onReact: (msg: Message, emoji: ReactionEmoji) => void;
  onOpenComments: (msg: Message) => void;
  onToggleBookmark: (msg: Message) => void;
  onOpenChannel: (channelId: string) => void;
  onOpenLightbox: (msg: Message) => void;
}

export function PhotoFeedView({
  photos,
  channels,
  loading,
  bookmarkedMessageIds,
  userReactions,
  onReact,
  onOpenComments,
  onToggleBookmark,
  onOpenChannel,
  onOpenLightbox,
}: PhotoFeedViewProps) {
  const channelTitleMap = new Map(channels.map((ch) => [ch.id, ch.title]));

  return (
    <div className="flex flex-col h-full bg-[#F0F4F8] dark:bg-[#0E1621]">
      <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#17212B] border-b border-slate-200 dark:border-[#0B121B] shrink-0">
        <h1 className="text-base font-semibold">Photo Gallery</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">{photos.length}</span> chart setups &amp; trading photos shared on qxInfo.net
        </p>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 sm:p-6">
        {loading ? (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[320px] rounded-2xl bg-white dark:bg-[#17212B] border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <div className="max-w-md mx-auto py-20 text-center space-y-3">
            <span className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
              <ImageIcon className="w-6 h-6" />
            </span>
            <h2 className="text-base font-semibold">No photos posted yet</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              যেকোনো চ্যানেলে গ্যালারি থেকে চার্ট সেটআপ বা ট্রেডিং ফটো টাইটেলসহ পোস্ট করলেই এখানে চলে আসবে।
            </p>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 pb-8">
            {photos.map((photo) => {
              const isBookmarked = bookmarkedMessageIds.has(photo.id);
              const reacted = Boolean(userReactions[photo.id]);
              const chTitle = channelTitleMap.get(photo.channelId) || photo.channelId;

              return (
                <article
                  key={`${photo.channelId}_${photo.id}`}
                  className="rounded-2xl overflow-hidden bg-white dark:bg-[#17212B] border border-slate-200 dark:border-[#223244] flex flex-col"
                >
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={photo.senderName} photoURL={photo.senderPhoto} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{photo.senderName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{photo.senderHandle} · {formatListTime(photo.createdAt)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenChannel(photo.channelId)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 dark:text-sky-300 bg-slate-100 dark:bg-[#232E3C] hover:bg-slate-200 dark:hover:bg-[#2B3B4E] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Hash className="w-3.5 h-3.5" />
                      {chTitle}
                    </button>
                  </div>

                  {photo.imageData && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(photo)}
                      className="relative w-full aspect-[4/3] bg-slate-950 overflow-hidden cursor-zoom-in group"
                    >
                      <img
                        src={photo.imageData}
                        alt={photo.imageTitle || photo.text || 'Shared trading photo'}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </button>
                  )}

                  {(photo.imageTitle || photo.text) && (
                    <div className="px-4 pt-3 pb-2 space-y-1">
                      {photo.imageTitle && (
                        <h2 className="text-sm sm:text-base font-semibold leading-snug">
                          {photo.imageTitle}
                        </h2>
                      )}
                      {photo.text && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words line-clamp-3">
                          {photo.text}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-auto px-4 py-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReact(photo, 'heart')}
                        className={`h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          reacted
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-[#232E3C] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#2D3C4E]'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${reacted ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{photo.reactionCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenComments(photo)}
                        className="h-9 px-3 rounded-xl text-xs font-medium bg-slate-100 dark:bg-[#232E3C] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#2D3C4E] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="tabular-nums">{photo.commentCount}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(photo)}
                      className={`h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isBookmarked
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-[#232E3C] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#2D3C4E]'
                      }`}
                    >
                      {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                      {isBookmarked ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
