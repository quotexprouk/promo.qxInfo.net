import {
  Bookmark,
  BookmarkCheck,
  MessageCircle,
  Pin,
  Reply,
  Trash2,
  Flame,
  Heart,
  Smile,
  Sparkles,
} from 'lucide-react';
import type { Message, ReactionEmoji } from '../types';
import { formatMessageTime } from '../utils/formatters';
import { Avatar } from './Avatar';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  canPin: boolean;
  canDelete: boolean;
  isBookmarked: boolean;
  userReaction: ReactionEmoji | null;
  onReply: (msg: Message) => void;
  onReact: (msg: Message, emoji: ReactionEmoji) => void;
  onOpenComments: (msg: Message) => void;
  onToggleBookmark: (msg: Message) => void;
  onTogglePin: (msg: Message) => void;
  onDelete: (msg: Message) => void;
  onOpenLightbox: (msg: Message) => void;
}

const REACTIONS: { id: ReactionEmoji; label: string; Icon: typeof Heart }[] = [
  { id: 'heart', label: 'Like', Icon: Heart },
  { id: 'fire', label: 'Fire', Icon: Flame },
  { id: 'laugh', label: 'Laugh', Icon: Smile },
  { id: 'clap', label: 'Nice', Icon: Sparkles },
];

export function MessageBubble({
  message,
  isOwn,
  canPin,
  canDelete,
  isBookmarked,
  userReaction,
  onReply,
  onReact,
  onOpenComments,
  onToggleBookmark,
  onTogglePin,
  onDelete,
  onOpenLightbox,
}: MessageBubbleProps) {
  const hasPhoto = Boolean(message.imageData);

  return (
    <div className={`flex items-end gap-2.5 group ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && (
        <Avatar
          name={message.senderName}
          photoURL={message.senderPhoto}
          size="sm"
          className="mb-1 hidden sm:flex"
        />
      )}

      <div
        className={`relative max-w-[92%] sm:max-w-[78%] lg:max-w-[68%] rounded-2xl px-3.5 py-2.5 space-y-2 border ${
          isOwn
            ? 'bg-[#D9ECFF] dark:bg-[#2B5278] text-[#102A43] dark:text-white border-[#B9DAFA] dark:border-[#37638E] rounded-br-md'
            : 'bg-white dark:bg-[#182533] text-[#102A43] dark:text-slate-100 border-slate-200/80 dark:border-[#223244] rounded-bl-md'
        }`}
      >
        {/* Header: sender name + pinned indicator */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 min-w-0">
            {!isOwn && (
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-300 truncate">
                {message.senderName}
              </span>
            )}
            {message.isPinned && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                <Pin className="w-3 h-3" />
                Pinned
              </span>
            )}
          </div>
          <span
            className={`text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${
              isOwn ? 'text-slate-600 dark:text-sky-100/80' : 'text-slate-400'
            }`}
          >
            {formatMessageTime(message.createdAt)}
          </span>
        </div>

        {/* Reply quote */}
        {message.replyToId && (
          <div
            className={`px-2.5 py-1.5 rounded-lg text-xs ${
              isOwn
                ? 'bg-sky-200/60 dark:bg-[#1E3B58] text-[#102A43] dark:text-sky-100'
                : 'bg-slate-100 dark:bg-[#101A24] text-slate-600 dark:text-slate-300'
            }`}
          >
            <p className="font-semibold truncate">{message.replyToSender}</p>
            <p className="truncate opacity-85">{message.replyToPreview || 'Shared photo'}</p>
          </div>
        )}

        {/* Photo attachment with title */}
        {hasPhoto && (
          <div className="space-y-1.5 pt-0.5">
            {message.imageTitle && (
              <h3 className="text-sm font-semibold leading-snug break-words">
                {message.imageTitle}
              </h3>
            )}
            <button
              type="button"
              onClick={() => onOpenLightbox(message)}
              className="block w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-300/40 dark:border-white/10 cursor-zoom-in group/img"
            >
              <img
                src={message.imageData}
                alt={message.imageTitle || message.text || 'Shared photo'}
                className="w-full max-h-[420px] object-contain mx-auto group-hover/img:scale-[1.01] transition-transform duration-150"
              />
            </button>
          </div>
        )}

        {/* Message text */}
        {message.text && (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {message.text}
          </p>
        )}

        {/* Action & reaction strip */}
        <div
          className={`pt-1 flex flex-wrap items-center justify-between gap-2 border-t ${
            isOwn
              ? 'border-sky-300/60 dark:border-white/15'
              : 'border-slate-100 dark:border-white/10'
          }`}
        >
          <div className="flex items-center gap-1">
            {REACTIONS.map(({ id, label, Icon }) => {
              const active = userReaction === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onReact(message, id)}
                  title={label}
                  aria-label={`${label} message`}
                  aria-pressed={active}
                  className={`h-7 px-2 rounded-lg text-xs inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? isOwn
                        ? 'bg-sky-700 text-white dark:bg-sky-400 dark:text-[#0E1621]'
                        : 'bg-sky-600 text-white'
                      : isOwn
                        ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                        : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'fill-current' : ''}`} />
                </button>
              );
            })}
            {message.reactionCount > 0 && (
              <span
                className={`text-xs font-mono tabular-nums pl-1 ${
                  isOwn ? 'text-slate-700 dark:text-sky-100' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                {message.reactionCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenComments(message)}
              title="Comments"
              aria-label="Open comments"
              className={`h-7 px-2 rounded-lg text-xs inline-flex items-center gap-1 transition-colors cursor-pointer ${
                isOwn
                  ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                  : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="tabular-nums">{message.commentCount}</span>
            </button>

            <button
              type="button"
              onClick={() => onReply(message)}
              title="Reply"
              aria-label="Reply to message"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isOwn
                  ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                  : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
              }`}
            >
              <Reply className="w-3.5 h-3.5" />
            </button>

            {hasPhoto && (
              <button
                type="button"
                onClick={() => onToggleBookmark(message)}
                title={isBookmarked ? 'Remove bookmark' : 'Save photo'}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Save photo'}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  isBookmarked
                    ? 'text-amber-500 dark:text-amber-300'
                    : isOwn
                      ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                      : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isBookmarked ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              </button>
            )}

            {canPin && (
              <button
                type="button"
                onClick={() => onTogglePin(message)}
                title={message.isPinned ? 'Unpin message' : 'Pin message'}
                aria-label={message.isPinned ? 'Unpin message' : 'Pin message'}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  message.isPinned
                    ? 'text-amber-600 dark:text-amber-300'
                    : isOwn
                      ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                      : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(message)}
                title="Delete message"
                aria-label="Delete message"
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:text-rose-500 ${
                  isOwn
                    ? 'hover:bg-sky-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-sky-100'
                    : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
