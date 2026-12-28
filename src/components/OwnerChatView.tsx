import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ChevronLeft,
  MessageSquare,
  Paperclip,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  isAdminEmail,
  makeSafeDocId,
  sanitizeHandle,
  sanitizePhotoUrl,
  type MemberProfile,
  type OwnerChatMessage,
  type OwnerChatThread,
} from '../types';
import { formatDateDivider, formatListTime, formatMessageTime, getDateKey } from '../utils/formatters';
import {
  compressGalleryImage,
  formatFileSize,
  type CompressedImageResult,
} from '../utils/imageCompressor';
import { Avatar } from './Avatar';
import { PhotoLightbox } from './PhotoLightbox';

interface OwnerChatViewProps {
  user: User;
  profile: MemberProfile | null;
  isAdmin?: boolean;
  initialSubscriber?: MemberProfile | null;
  onBack: () => void;
}

export function OwnerChatView({
  user,
  profile,
  isAdmin: isAdminProp,
  initialSubscriber,
  onBack,
}: OwnerChatViewProps) {
  const isAdmin =
    typeof isAdminProp === 'boolean'
      ? isAdminProp
      : Boolean(user.emailVerified && isAdminEmail(user.email));

  // Admin inbox state
  const [threads, setThreads] = useState<OwnerChatThread[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(isAdmin);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    isAdmin ? initialSubscriber?.uid ?? null : user.uid,
  );

  // Active thread messages state
  const [messages, setMessages] = useState<OwnerChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<CompressedImageResult | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; title?: string; senderName?: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Admin: listen to all support conversations
  useEffect(() => {
    if (!isAdmin) return;
    setLoadingThreads(true);
    const q = query(
      collection(db, 'ownerChats'),
      orderBy('lastMessageAt', 'desc'),
      limit(60),
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OwnerChatThread, 'id'>),
        }));
        setThreads(list);
        setLoadingThreads(false);
      },
      (error) => {
        setLoadingThreads(false);
        const code = (error as { code?: string })?.code;
        if (code === 'permission-denied') {
          setErrorText('Chat Owner requires the latest firestore.rules to be published in Firebase Console.');
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'ownerChats');
      },
    );

    return unsubscribe;
  }, [isAdmin]);

  // If admin jumped from Subscribers list to message a specific member, ensure thread exists
  useEffect(() => {
    if (!isAdmin || !initialSubscriber) return;
    setSelectedThreadId(initialSubscriber.uid);
    const ensureThread = async () => {
      try {
        const ref = doc(db, 'ownerChats', initialSubscriber.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            userId: initialSubscriber.uid,
            userName: clampText(initialSubscriber.displayName || 'Member', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
            userHandle: sanitizeHandle(initialSubscriber.handle || 'member'),
            userPhoto: sanitizePhotoUrl(initialSubscriber.photoURL),
            lastMessageText: '',
            lastMessageSenderRole: 'admin',
            lastMessageAt: serverTimestamp(),
            unreadForAdmin: 0,
            unreadForUser: 0,
            messageCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        console.error('Could not open direct message thread', error);
      }
    };
    void ensureThread();
  }, [isAdmin, initialSubscriber?.uid]);

  // Listen to messages of the active thread
  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    setLoadingMessages(true);
    const path = `ownerChats/${selectedThreadId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OwnerChatMessage, 'id'>),
          }))
          .reverse();
        setMessages(list);
        setLoadingMessages(false);
      },
      (error) => {
        setLoadingMessages(false);
        const code = (error as { code?: string })?.code;
        if (code === 'permission-denied') {
          setErrorText('Chat Owner requires the latest firestore.rules to be published in Firebase Console.');
          return;
        }
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [selectedThreadId]);

  // Mark thread as read when opened (only if unread > 0 to avoid no-op writes)
  useEffect(() => {
    if (!selectedThreadId) return;
    let active = true;
    const clearUnread = async () => {
      try {
        const ref = doc(db, 'ownerChats', selectedThreadId);
        const snap = await getDoc(ref);
        if (!active || !snap.exists()) return;
        const data = snap.data() as OwnerChatThread;
        if (isAdmin && data.unreadForAdmin > 0) {
          await updateDoc(ref, {
            unreadForAdmin: 0,
            updatedAt: serverTimestamp(),
          });
        } else if (!isAdmin && data.unreadForUser > 0) {
          await updateDoc(ref, {
            unreadForUser: 0,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore read-receipt error if thread doesn't exist yet
      }
    };
    void clearUnread();
    return () => {
      active = false;
    };
  }, [selectedThreadId, isAdmin, messages.length]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedThreadId]);

  const handlePickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorText(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressGalleryImage(file);
      setSelectedPhoto(compressed);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not process image.');
      setSelectedPhoto(null);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || sending || processingPhoto) return;

    const cleanText = clampText(draftText, BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX);
    const imageData = selectedPhoto?.dataUrl ?? '';
    if (!cleanText && !imageData) {
      textInputRef.current?.focus();
      return;
    }

    setErrorText(null);
    setSending(true);

    const threadRef = doc(db, 'ownerChats', selectedThreadId);
    const msgId = makeSafeDocId('dm');
    const msgRef = doc(db, `ownerChats/${selectedThreadId}/messages/${msgId}`);
    const preview = clampText(
      cleanText || 'Sent a photo',
      BLUEPRINT_LIMITS.LAST_MSG_PREVIEW_MAX,
    );
    const safeDisplayName = clampText(
      isAdmin ? 'qxInfo.net Owner' : profile?.displayName || user.displayName || 'Member',
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
    );
    const safeHandle = sanitizeHandle(
      profile?.handle || user.email?.split('@')[0] || 'member',
    );
    const safePhoto = sanitizePhotoUrl(profile?.photoURL || user.photoURL);

    try {
      if (!isAdmin) {
        const snap = await getDoc(threadRef);
        if (!snap.exists()) {
          await setDoc(threadRef, {
            userId: user.uid,
            userName: safeDisplayName,
            userHandle: safeHandle,
            userPhoto: safePhoto,
            lastMessageText: '',
            lastMessageSenderRole: 'user',
            lastMessageAt: serverTimestamp(),
            unreadForAdmin: 0,
            unreadForUser: 0,
            messageCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const batch = writeBatch(db);
      batch.set(msgRef, {
        chatUserId: selectedThreadId,
        senderId: user.uid,
        senderName: safeDisplayName,
        senderRole: isAdmin ? 'admin' : 'user',
        text: cleanText,
        imageData,
        createdAt: serverTimestamp(),
      });

      if (isAdmin) {
        batch.update(threadRef, {
          lastMessageText: preview,
          lastMessageSenderRole: 'admin',
          lastMessageAt: serverTimestamp(),
          unreadForUser: increment(1),
          unreadForAdmin: 0,
          messageCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(threadRef, {
          userName: safeDisplayName,
          userHandle: safeHandle,
          userPhoto: safePhoto,
          lastMessageText: preview,
          lastMessageSenderRole: 'user',
          lastMessageAt: serverTimestamp(),
          unreadForAdmin: increment(1),
          messageCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setDraftText('');
      setSelectedPhoto(null);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'permission-denied') {
        setErrorText('Chat Owner requires the latest firestore.rules to be published in Firebase Console.');
      } else {
        setErrorText('Could not send message. Please try again.');
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `ownerChats/${selectedThreadId}/messages/${msgId}`,
        );
      }
    } finally {
      setSending(false);
    }
  };

  const activeThread = isAdmin
    ? threads.find((t) => t.id === selectedThreadId) ?? null
    : null;

  const hasDraft = Boolean(draftText.trim() || selectedPhoto);

  // Admin: thread inbox sidebar + active chat area
  if (isAdmin) {
    const showListMobile = !selectedThreadId;

    return (
      <div className="fixed inset-0 w-full h-[100dvh] bg-[#0C0E12] text-[#F1F3F5] flex overflow-hidden">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handlePickPhoto(e)}
          className="hidden"
        />

        {/* Inbox List */}
        <aside
          className={`${
            showListMobile ? 'flex' : 'hidden'
          } md:flex flex-col w-full md:w-[320px] lg:w-[350px] h-full shrink-0 border-r border-white/[0.08] bg-[#11141A]`}
        >
          <header className="h-14 px-3 flex items-center gap-2 border-b border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to hub"
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#F1F3F5] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold leading-tight truncate">
                Member Messages
              </h1>
              <p className="text-[11px] text-[#8E98A8] leading-tight">
                {threads.length} {threads.length === 1 ? 'conversation' : 'conversations'}
              </p>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto no-scrollbar">
            {errorText && !selectedThreadId && (
              <p role="alert" className="text-xs text-rose-400 px-4 pt-3 leading-relaxed">
                {errorText}
              </p>
            )}
            {loadingThreads ? (
              <p className="text-xs text-[#8E98A8] text-center py-8">Loading chats...</p>
            ) : threads.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center px-6 py-16 gap-2">
                <MessageSquare className="w-6 h-6 text-[#5B6472]" />
                <p className="text-sm font-medium text-[#D1D5DB]">No messages yet</p>
                <p className="text-xs text-[#8E98A8]">
                  When a member messages you from Chat Owner, it will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {threads.map((thread) => {
                  const selected = thread.id === selectedThreadId;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => setSelectedThreadId(thread.id)}
                      className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#1D2330]' : 'hover:bg-[#171B22]'
                      }`}
                    >
                      <Avatar
                        name={thread.userName}
                        photoURL={thread.userPhoto}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#F1F3F5] truncate">
                            {thread.userName}
                          </span>
                          <span className="text-[11px] text-[#8E98A8] tabular-nums shrink-0">
                            {formatListTime(thread.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-xs text-[#8E98A8] truncate">
                            {thread.lastMessageSenderRole === 'admin' ? 'You: ' : ''}
                            {thread.lastMessageText || 'No messages'}
                          </p>
                          {thread.unreadForAdmin > 0 && (
                            <span className="min-w-[19px] h-[19px] px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-semibold inline-flex items-center justify-center tabular-nums shrink-0">
                              {thread.unreadForAdmin}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Active Conversation Pane */}
        <section
          className={`${
            showListMobile ? 'hidden' : 'flex'
          } md:flex flex-col flex-1 min-w-0 h-full bg-[#0C0E12]`}
        >
          {!selectedThreadId || !activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-2">
              <MessageSquare className="w-7 h-7 text-[#4B5563]" />
              <p className="text-sm text-[#9AA4B2]">Select a conversation to reply</p>
            </div>
          ) : (
            <>
              <header className="h-14 px-3 sm:px-4 flex items-center gap-3 border-b border-white/[0.08] bg-[#11141A] shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedThreadId(null)}
                  aria-label="Back to inbox"
                  className="md:hidden w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#F1F3F5] cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <Avatar
                  name={activeThread.userName}
                  photoURL={activeThread.userPhoto}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F1F3F5] truncate leading-tight">
                    {activeThread.userName}
                  </p>
                  <p className="text-[11px] text-[#8E98A8] truncate leading-tight">
                    @{activeThread.userHandle}
                  </p>
                </div>
              </header>

              <main className="flex-1 overflow-y-auto no-scrollbar px-3 sm:px-5 py-4 space-y-2.5">
                {loadingMessages ? (
                  <p className="text-xs text-[#8E98A8] text-center py-8">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-[#8E98A8] text-center py-8">No messages yet</p>
                ) : (
                  messages.map((msg, idx) => {
                    const prev = messages[idx - 1];
                    const showDivider =
                      !prev || getDateKey(prev.createdAt) !== getDateKey(msg.createdAt);
                    const isMine = msg.senderRole === 'admin';

                    return (
                      <div key={msg.id} className="space-y-2">
                        {showDivider && (
                          <div className="flex justify-center py-1">
                            <span className="px-3 py-0.5 rounded-full bg-[#1B1F27] text-[11px] text-[#9AA4B2]">
                              {formatDateDivider(msg.createdAt)}
                            </span>
                          </div>
                        )}
                        <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3.5 py-2 space-y-1.5 ${
                              isMine
                                ? 'bg-[#2563EB] text-white rounded-br-sm'
                                : 'bg-[#191D24] border border-white/[0.08] text-[#F1F3F5] rounded-bl-sm'
                            }`}
                          >
                            {msg.imageData && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    src: msg.imageData!,
                                    senderName: msg.senderName,
                                  })
                                }
                                className="block rounded-xl overflow-hidden bg-black cursor-zoom-in"
                              >
                                <img
                                  src={msg.imageData}
                                  alt="Attachment"
                                  className="max-h-[300px] w-auto object-contain"
                                />
                              </button>
                            )}
                            {msg.text && (
                              <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                            )}
                            <p
                              className={`text-[10px] text-right tabular-nums ${
                                isMine ? 'text-blue-100/80' : 'text-[#8E98A8]'
                              }`}
                            >
                              {formatMessageTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </main>

              <footer className="px-3 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.08] bg-[#11141A] shrink-0 space-y-2">
                {selectedPhoto && (
                  <div className="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-white/10">
                    <img
                      src={selectedPhoto.dataUrl}
                      alt="Selected preview"
                      className="w-11 h-11 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-white truncate">Photo attached</p>
                      <p className="text-[11px] text-[#8E98A8] tabular-nums">
                        {formatFileSize(selectedPhoto.approxBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPhoto(null)}
                      aria-label="Remove photo"
                      className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9AA4B2] hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {errorText && (
                  <p role="alert" className="text-xs text-rose-400">
                    {errorText}
                  </p>
                )}

                <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processingPhoto}
                    aria-label="Attach photo"
                    className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9AA4B2] hover:text-white cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Paperclip className="w-5 h-5 -rotate-45" />
                  </button>
                  <input
                    ref={textInputRef}
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={processingPhoto ? 'Preparing photo...' : 'Write a reply...'}
                    className="flex-1 min-w-0 h-10 px-4 rounded-full bg-[#1B1F27] border border-white/[0.1] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-blue-500/70"
                  />
                  <button
                    type="submit"
                    disabled={sending || processingPhoto || !hasDraft}
                    aria-label="Send reply"
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                      hasDraft
                        ? 'bg-[#2563EB] hover:bg-blue-500 text-white cursor-pointer'
                        : 'bg-[#1B1F27] text-[#5B6472] cursor-not-allowed'
                    }`}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </footer>
            </>
          )}
        </section>

        {lightbox && (
          <PhotoLightbox
            src={lightbox.src}
            title={lightbox.title}
            senderName={lightbox.senderName}
            onClose={() => setLightbox(null)}
          />
        )}
      </div>
    );
  }

  // Regular Member: private 1-on-1 chat box with Owner/Admin
  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-[#0C0E12] text-[#F1F3F5] flex flex-col overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePickPhoto(e)}
        className="hidden"
      />

      {/* Top Header */}
      <header className="w-full border-b border-white/[0.08] bg-[#11141A] shrink-0">
        <div className="w-full max-w-3xl mx-auto h-14 px-3 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#F1F3F5] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="w-9 h-9 rounded-full bg-[#1E2533] border border-white/10 flex items-center justify-center text-[#E5E7EB] shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold text-white leading-tight truncate">
                Chat Owner
              </h1>
              <p className="text-[11px] text-[#8E98A8] leading-tight truncate">
                Private support · qxInfo.net Admin
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Messages area */}
      <main className="flex-1 overflow-y-auto no-scrollbar overscroll-contain">
        <div className="min-h-full w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 flex flex-col justify-end gap-2.5">
          {loadingMessages ? (
            <p className="text-xs text-[#8E98A8] text-center py-8">Loading chat...</p>
          ) : messages.length === 0 ? (
            <div className="my-auto text-center max-w-sm mx-auto px-4 py-10 space-y-2">
              <p className="text-sm font-medium text-[#E5E7EB]">
                Message the Owner directly
              </p>
              <p className="text-xs text-[#8E98A8] leading-relaxed">
                যেকোনো সমস্যা, প্রশ্ন বা ফিডব্যাক সরাসরি এখানে লিখে পাঠান। অ্যাডমিন দেখে দ্রুত উত্তর দেবেন। আপনার মেসেজ সম্পূর্ণ প্রাইভেট থাকবে।
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const prev = messages[idx - 1];
              const showDivider =
                !prev || getDateKey(prev.createdAt) !== getDateKey(msg.createdAt);
              const isMine = msg.senderRole === 'user';

              return (
                <div key={msg.id} className="space-y-2">
                  {showDivider && (
                    <div className="flex justify-center py-1">
                      <span className="px-3 py-0.5 rounded-full bg-[#1B1F27] text-[11px] text-[#9AA4B2]">
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}
                  <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 space-y-1.5 ${
                        isMine
                          ? 'bg-[#2563EB] text-white rounded-br-sm'
                          : 'bg-[#191D24] border border-white/[0.08] text-[#F1F3F5] rounded-bl-sm'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-semibold text-blue-400">
                          qxInfo.net Owner
                        </p>
                      )}
                      {msg.imageData && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              src: msg.imageData!,
                              senderName: isMine ? 'You' : 'qxInfo.net Owner',
                            })
                          }
                          className="block rounded-xl overflow-hidden bg-black cursor-zoom-in"
                        >
                          <img
                            src={msg.imageData}
                            alt="Attachment"
                            className="max-h-[300px] w-auto object-contain"
                          />
                        </button>
                      )}
                      {msg.text && (
                        <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      )}
                      <p
                        className={`text-[10px] text-right tabular-nums ${
                          isMine ? 'text-blue-100/80' : 'text-[#8E98A8]'
                        }`}
                      >
                        {formatMessageTime(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>
      </main>

      {/* Bottom composer */}
      <footer className="w-full border-t border-white/[0.08] bg-[#11141A] shrink-0">
        <div className="w-full max-w-3xl mx-auto px-3 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
          {selectedPhoto && (
            <div className="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-white/10">
              <img
                src={selectedPhoto.dataUrl}
                alt="Selected preview"
                className="w-11 h-11 rounded-lg object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white truncate">Photo attached</p>
                <p className="text-[11px] text-[#8E98A8] tabular-nums">
                  {formatFileSize(selectedPhoto.approxBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                aria-label="Remove photo"
                className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9AA4B2] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorText && (
            <p role="alert" className="text-xs text-rose-400">
              {errorText}
            </p>
          )}

          <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={processingPhoto}
              aria-label="Attach photo"
              className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9AA4B2] hover:text-white cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Paperclip className="w-5 h-5 -rotate-45" />
            </button>
            <input
              ref={textInputRef}
              type="text"
              maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={processingPhoto ? 'Preparing photo...' : 'Write a message...'}
              className="flex-1 min-w-0 h-10 px-4 rounded-full bg-[#1B1F27] border border-white/[0.1] text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-blue-500/70"
            />
            <button
              type="submit"
              disabled={sending || processingPhoto || !hasDraft}
              aria-label="Send message"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                hasDraft
                  ? 'bg-[#2563EB] hover:bg-blue-500 text-white cursor-pointer'
                  : 'bg-[#1B1F27] text-[#5B6472] cursor-not-allowed'
              }`}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </footer>

      {lightbox && (
        <PhotoLightbox
          src={lightbox.src}
          title={lightbox.title}
          senderName={lightbox.senderName}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
