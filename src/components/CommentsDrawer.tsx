import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { Send, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  makeSafeDocId,
  sanitizePhotoUrl,
  type Comment,
  type MemberProfile,
  type Message,
} from '../types';
import { formatMessageTime } from '../utils/formatters';
import { Avatar } from './Avatar';

interface CommentsDrawerProps {
  message: Message | null;
  profile: MemberProfile | null;
  isAdmin: boolean;
  onClose: () => void;
}

export function CommentsDrawer({ message, profile, isAdmin, onClose }: CommentsDrawerProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const channelId = message?.channelId ?? null;
  const messageId = message?.id ?? null;

  useEffect(() => {
    if (!channelId || !messageId) {
      setComments([]);
      return;
    }

    setLoading(true);
    const commentsPath = `channels/${channelId}/messages/${messageId}/comments`;
    const q = query(collection(db, commentsPath), orderBy('createdAt', 'asc'), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Comment, 'id'>),
        }));
        setComments(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, commentsPath);
      },
    );

    return unsubscribe;
  }, [channelId, messageId]);

  if (!message) return null;

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !draft.trim() || sending) return;
    const text = clampText(draft, BLUEPRINT_LIMITS.COMMENT_TEXT_MAX);
    if (!text) return;

    setSending(true);
    const commentId = makeSafeDocId('c');
    const commentPath = `channels/${message.channelId}/messages/${message.id}/comments/${commentId}`;
    const msgPath = `channels/${message.channelId}/messages/${message.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, commentPath), {
        channelId: message.channelId,
        messageId: message.id,
        authorId: profile.uid,
        authorName: clampText(profile.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        authorPhoto: sanitizePhotoUrl(profile.photoURL),
        text,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, msgPath), {
        commentCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setDraft('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, commentPath);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (comment: Comment) => {
    const commentPath = `channels/${message.channelId}/messages/${message.id}/comments/${comment.id}`;
    const msgPath = `channels/${message.channelId}/messages/${message.id}`;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, commentPath));
      batch.update(doc(db, msgPath), {
        commentCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, commentPath);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Comments"
        className="w-full max-w-md h-full bg-white dark:bg-[#17212B] border-l border-slate-200 dark:border-[#0B121B] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#0B121B] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Comments</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {message.imageTitle || message.text || 'Shared photo'} · {message.senderName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100 dark:bg-[#202B36] animate-pulse" />
              ))}
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No comments yet</p>
              <p className="text-xs text-slate-400">Start the discussion below.</p>
            </div>
          ) : (
            comments.map((comment) => {
              const canDelete = isAdmin || comment.authorId === profile?.uid;
              return (
                <div key={comment.id} className="flex items-start gap-2.5">
                  <Avatar name={comment.authorName} photoURL={comment.authorPhoto} size="sm" />
                  <div className="flex-1 min-w-0 rounded-xl px-3 py-2 bg-slate-100 dark:bg-[#202B36]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{comment.authorName}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {formatMessageTime(comment.createdAt)}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(comment)}
                            aria-label="Delete comment"
                            className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm mt-1 whitespace-pre-wrap break-words leading-relaxed">
                      {comment.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="p-3 border-t border-slate-200 dark:border-[#0B121B] flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={draft}
            maxLength={BLUEPRINT_LIMITS.COMMENT_TEXT_MAX}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Post comment"
            className="w-10 h-10 rounded-xl bg-[#2B5278] hover:bg-[#35638F] text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
