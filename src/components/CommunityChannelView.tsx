import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  Bell,
  BellOff,
  ChevronLeft,
  ExternalLink,
  FileBadge2,
  Flame,
  Heart,
  Link2,
  LogOut,
  MessageSquareText,
  Paperclip,
  Pin,
  Play,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  CHANNEL_MESSAGE_LINK,
  clampText,
  COMMUNITY_CHANNEL_ID,
  DEFAULT_CHANNEL_LOGO_SRC,
  isAdminEmail,
  makeSafeDocId,
  sanitizeHandle,
  sanitizePhotoUrl,
  type ChannelConfig,
  type ChannelStory,
  type MemberProfile,
  type Message,
  type ReactionEmoji,
  type VideoPlatform,
} from '../types';
import { formatDateDivider, formatMessageTime, getDateKey } from '../utils/formatters';
import {
  compressGalleryImage,
  formatFileSize,
  type CompressedImageResult,
} from '../utils/imageCompressor';
import { playCheckClick, playVerifiedChime, unlockAudio } from '../utils/soundEffects';
import { PhotoLightbox } from './PhotoLightbox';
import { AdminChannelProfileView } from './AdminChannelProfileView';
import { UserChannelProfileView } from './UserChannelProfileView';
import { StoryViewerModal } from './StoryViewerModal';

interface CommunityChannelViewProps {
  user: User;
  profile: MemberProfile | null;
  isAdmin?: boolean;
  channelConfig: ChannelConfig;
  stories: ChannelStory[];
  onDeleteStory: (story: ChannelStory) => Promise<void>;
  onMessageSubscriber: (subscriber: MemberProfile) => void;
  onViewCertificate: () => void;
  onSignOut: () => Promise<void>;
  onBack?: () => void;
}

const CHANNEL_MUTE_KEY = 'qxinfo_channel_muted';

const BROADCAST_REACTIONS: { id: ReactionEmoji; label: string; Icon: typeof Heart }[] = [
  { id: 'heart', label: 'Like', Icon: Heart },
  { id: 'fire', label: 'Fire', Icon: Flame },
  { id: 'clap', label: 'Great', Icon: Sparkles },
];

function detectVideoPlatform(url: string): VideoPlatform {
  const lower = url.toLowerCase();
  if (!lower) return 'none';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('vimeo.com')) return 'vimeo';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('drive.google.com')) return 'gdrive';
  if (/\.mp4(\?|$)/.test(lower)) return 'mp4';
  return 'link';
}

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function CommunityChannelView({
  user,
  profile,
  isAdmin: isAdminProp,
  channelConfig,
  stories,
  onDeleteStory,
  onMessageSubscriber,
  onViewCertificate,
  onSignOut,
  onBack,
}: CommunityChannelViewProps) {
  const isAdmin =
    typeof isAdminProp === 'boolean'
      ? isAdminProp
      : Boolean(user.emailVerified && isAdminEmail(user.email));

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [subscriberCount, setSubscriberCount] = useState<number>(1);
  const [userReactions, setUserReactions] = useState<Record<string, ReactionEmoji | null>>({});

  // UI state
  const [showAdminProfile, setShowAdminProfile] = useState(false);
  const [showUserProfile, setShowUserProfile] = useState(false);
  const [showStoryViewer, setShowStoryViewer] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showLinksModal, setShowLinksModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; title?: string; senderName?: string } | null>(null);

  // Subscriber Mute toggle (persisted locally)
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHANNEL_MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const isMutedRef = useRef(isMuted);

  // Admin Composer state
  const [draftText, setDraftText] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [tutorialUrl, setTutorialUrl] = useState('');
  const [showExtras, setShowExtras] = useState(false);
  const [silentBroadcast, setSilentBroadcast] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<CompressedImageResult | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const broadcastInputRef = useRef<HTMLInputElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const initialLoadDoneRef = useRef(false);
  const prevCountRef = useRef(0);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 2400);
  }, []);

  // Fetch exact live subscriber count via 1-read aggregation query
  useEffect(() => {
    let active = true;
    const loadSubscriberCount = async () => {
      try {
        const q = query(collection(db, 'members'), where('visibility', '==', 'community'));
        const snap = await getCountFromServer(q);
        if (active) {
          setSubscriberCount(Math.max(1, snap.data().count));
        }
      } catch {
        // Fallback gracefully to 1 if aggregation unavailable
        if (active) setSubscriberCount((curr) => Math.max(1, curr));
      }
    };
    void loadSubscriberCount();
    return () => {
      active = false;
    };
  }, []);

  // Live messages listener for qxinfo-community broadcast channel
  useEffect(() => {
    const path = `channels/${COMMUNITY_CHANNEL_ID}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Message, 'id'>),
          }))
          .reverse();

        if (initialLoadDoneRef.current && list.length > prevCountRef.current) {
          const newest = list[list.length - 1];
          if (newest && newest.senderId !== user.uid && !isMutedRef.current) {
            playVerifiedChime(false);
          }
        }
        initialLoadDoneRef.current = true;
        prevCountRef.current = list.length;
        setMessages(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [user.uid]);

  // Smooth scroll to bottom when new post arrives
  useEffect(() => {
    if (!showSearch) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, showSearch]);

  const handleToggleMute = async () => {
    const next = !isMuted;
    setIsMuted(next);
    try {
      localStorage.setItem(CHANNEL_MUTE_KEY, next ? 'true' : 'false');
    } catch {
      // ignore
    }
    if (!next) {
      await unlockAudio();
      playCheckClick(false);
      showToast('Notifications unmuted');
    } else {
      showToast('Notifications muted');
    }
  };

  const handlePickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setComposerError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressGalleryImage(file);
      setSelectedPhoto(compressed);
      setShowExtras(true);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not process photo.');
      setSelectedPhoto(null);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const clearComposerExtras = () => {
    setSelectedPhoto(null);
    setPostTitle('');
    setTutorialUrl('');
    setShowExtras(false);
    setComposerError(null);
  };

  const ensureCommunityChannelExists = async () => {
    const chRef = doc(db, 'channels', COMMUNITY_CHANNEL_ID);
    const snap = await getDoc(chRef);
    if (!snap.exists()) {
      await setDoc(chRef, {
        title: 'qxInfo.net',
        description:
          'Official qxInfo.net broadcast channel for software updates, trading tutorials, and important announcements.',
        channelType: 'announcements',
        visibility: 'community',
        iconKey: 'news',
        createdBy: user.uid,
        lastMessageText: '',
        lastMessageSender: 'qxInfo.net',
        lastMessageAt: serverTimestamp(),
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleBroadcastSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || sending || processingPhoto) return;

    const cleanText = clampText(draftText, BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX);
    const cleanTitle = clampText(postTitle, BLUEPRINT_LIMITS.IMAGE_TITLE_MAX);
    const rawUrl = tutorialUrl.trim();
    const cleanUrl = rawUrl ? clampText(rawUrl, BLUEPRINT_LIMITS.VIDEO_URL_MAX) : '';
    const imageData = selectedPhoto?.dataUrl ?? '';

    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setComposerError('Please enter a valid https:// tutorial link.');
      return;
    }

    if (!cleanText && !imageData && !cleanUrl) {
      broadcastInputRef.current?.focus();
      return;
    }

    setComposerError(null);
    setSending(true);
    void unlockAudio();

    try {
      await ensureCommunityChannelExists();

      const msgId = makeSafeDocId('bc');
      const msgPath = `channels/${COMMUNITY_CHANNEL_ID}/messages/${msgId}`;
      const chPath = `channels/${COMMUNITY_CHANNEL_ID}`;
      const preview = cleanTitle || cleanText || (imageData ? 'Photo update' : 'Tutorial link');
      const senderDisplay = 'qxInfo.net';
      const senderHandle = sanitizeHandle(profile?.handle || 'qxinfo_admin');
      const videoPlatform = cleanUrl ? detectVideoPlatform(cleanUrl) : 'none';

      const batch = writeBatch(db);
      batch.set(doc(db, msgPath), {
        channelId: COMMUNITY_CHANNEL_ID,
        senderId: user.uid,
        senderName: senderDisplay,
        senderHandle,
        senderPhoto: sanitizePhotoUrl(profile?.photoURL),
        text: cleanText,
        videoUrl: cleanUrl,
        videoPlatform,
        videoTitle: cleanUrl ? cleanTitle || 'Watch Tutorial / Open Resource' : '',
        imageData,
        imageTitle: imageData ? cleanTitle : '',
        replyToId: '',
        replyToSender: '',
        replyToPreview: '',
        isPinned: false,
        reactionCount: 0,
        commentCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, chPath), {
        lastMessageText: clampText(preview, BLUEPRINT_LIMITS.LAST_MSG_PREVIEW_MAX),
        lastMessageSender: senderDisplay,
        lastMessageAt: serverTimestamp(),
        messageCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setDraftText('');
      clearComposerExtras();
      if (!silentBroadcast) {
        playVerifiedChime(false);
      }
      showToast('Broadcast published');
    } catch (error) {
      setComposerError('Could not send broadcast. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, `channels/${COMMUNITY_CHANNEL_ID}/messages`);
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (msg: Message, emoji: ReactionEmoji) => {
    void unlockAudio();
    const reactionPath = `channels/${msg.channelId}/messages/${msg.id}/reactions/${user.uid}`;
    const msgPath = `channels/${msg.channelId}/messages/${msg.id}`;

    try {
      const existingSnap = await getDoc(doc(db, reactionPath));
      if (!existingSnap.exists()) {
        const batch = writeBatch(db);
        batch.set(doc(db, reactionPath), {
          userId: user.uid,
          channelId: msg.channelId,
          messageId: msg.id,
          emoji,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, msgPath), {
          reactionCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setUserReactions((prev) => ({ ...prev, [msg.id]: emoji }));
        playCheckClick(isMutedRef.current);
      } else {
        const currentEmoji = (existingSnap.data() as { emoji: ReactionEmoji }).emoji;
        if (currentEmoji === emoji) {
          const batch = writeBatch(db);
          batch.delete(doc(db, reactionPath));
          batch.update(doc(db, msgPath), {
            reactionCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          setUserReactions((prev) => ({ ...prev, [msg.id]: null }));
        } else {
          await updateDoc(doc(db, reactionPath), { emoji });
          setUserReactions((prev) => ({ ...prev, [msg.id]: emoji }));
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, reactionPath);
    }
  };

  const handleTogglePin = async (msg: Message) => {
    if (!isAdmin) return;
    const path = `channels/${msg.channelId}/messages/${msg.id}`;
    try {
      await updateDoc(doc(db, path), {
        isPinned: !msg.isPinned,
        updatedAt: serverTimestamp(),
      });
      showToast(msg.isPinned ? 'Broadcast unpinned' : 'Broadcast pinned');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteMessage = async (msg: Message) => {
    if (!isAdmin) return;
    const msgPath = `channels/${msg.channelId}/messages/${msg.id}`;
    const chPath = `channels/${msg.channelId}`;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, msgPath));
      batch.update(doc(db, chPath), {
        messageCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setConfirmDeleteId(null);
      showToast('Broadcast deleted');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, msgPath);
    }
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        (m.imageTitle || '').toLowerCase().includes(q) ||
        (m.videoTitle || '').toLowerCase().includes(q),
    );
  }, [messages, searchQuery]);

  const pinnedMessage = useMemo(
    () => [...messages].reverse().find((m) => m.isPinned) ?? null,
    [messages],
  );

  const subscriberLabel = `${subscriberCount} ${subscriberCount === 1 ? 'subscriber' : 'subscribers'}`;
  const hasDraftContent = Boolean(draftText.trim() || selectedPhoto || tutorialUrl.trim());
  const hasStories = channelConfig.storiesEnabled && stories.length > 0;
  const channelTitle = channelConfig.title || 'qxInfo.net';

  const handleOpenProfile = () => {
    if (isAdmin) {
      setShowAdminProfile(true);
    } else {
      setShowUserProfile(true);
    }
  };

  if (showUserProfile && !isAdmin) {
    return (
      <>
        <UserChannelProfileView
          channelConfig={channelConfig}
          stories={stories}
          subscriberCount={subscriberCount}
          isMuted={isMuted}
          onToggleMute={() => void handleToggleMute()}
          onBack={() => setShowUserProfile(false)}
          onSearchChannel={() => {
            setShowUserProfile(false);
            setShowSearch(true);
          }}
          onOpenStories={() => setShowStoryViewer(true)}
          onViewCertificate={() => {
            setShowUserProfile(false);
            onViewCertificate();
          }}
          onSignOut={onSignOut}
        />
        {showStoryViewer && hasStories && (
          <StoryViewerModal
            stories={stories}
            channelTitle={channelTitle}
            channelPhoto={channelConfig.photoData}
            isAdmin={false}
            onClose={() => setShowStoryViewer(false)}
          />
        )}
      </>
    );
  }

  if (showAdminProfile && isAdmin) {
    return (
      <>
        <AdminChannelProfileView
          user={user}
          channelConfig={channelConfig}
          stories={stories}
          subscriberCount={subscriberCount}
          onBack={() => setShowAdminProfile(false)}
          onSearchChannel={() => {
            setShowAdminProfile(false);
            setShowSearch(true);
          }}
          onOpenStories={() => setShowStoryViewer(true)}
          onMessageSubscriber={(sub) => {
            setShowAdminProfile(false);
            onMessageSubscriber(sub);
          }}
          onViewCertificate={() => {
            setShowAdminProfile(false);
            onViewCertificate();
          }}
          onSignOut={onSignOut}
        />
        {showStoryViewer && hasStories && (
          <StoryViewerModal
            stories={stories}
            channelTitle={channelTitle}
            channelPhoto={channelConfig.photoData}
            isAdmin={isAdmin}
            onClose={() => setShowStoryViewer(false)}
            onDeleteStory={onDeleteStory}
          />
        )}
      </>
    );
  }

  return (
    <div className="fixed inset-0 w-full h-[100dvh] tg-channel-bg text-white flex flex-col overflow-hidden">
      {/* Hidden photo picker strictly for authorized admins */}
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handlePickPhoto(e)}
          className="hidden"
        />
      )}

      {/* Subtle status toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-[#242429]/95 border border-white/15 text-xs font-medium text-white shadow-xl backdrop-blur-md pointer-events-none">
          {toast}
        </div>
      )}

      {/* Top Floating Telegram-style Glass Pill Header */}
      <header className="relative z-30 w-full shrink-0 px-3 sm:px-5 pt-3 pb-2">
        <div className="w-full max-w-[760px] mx-auto flex items-center justify-between gap-2.5">
          {/* Left rounded capsule back button */}
          <button
            type="button"
            onClick={() => (onBack ? onBack() : setShowInfoModal(true))}
            aria-label={onBack ? 'Back to menu' : 'Channel information and menu'}
            className="h-11 px-3.5 rounded-full bg-[#242428]/85 hover:bg-[#2E2E34]/90 border border-white/12 backdrop-blur-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-lg shadow-black/40"
          >
            <ChevronLeft className="w-5 h-5 text-white -ml-0.5" />
            {messages.length > 0 && (
              <span className="min-w-[22px] h-[20px] px-1.5 rounded-full bg-white text-[#101014] text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                {messages.length}
              </span>
            )}
          </button>

          {/* Center title & live subscriber count capsule */}
          <button
            type="button"
            onClick={handleOpenProfile}
            className="h-11 px-5 sm:px-7 rounded-full bg-[#242428]/85 hover:bg-[#2E2E34]/90 border border-white/12 backdrop-blur-xl flex flex-col items-center justify-center min-w-0 flex-1 max-w-[280px] sm:max-w-[340px] transition-colors cursor-pointer shadow-lg shadow-black/40"
          >
            <span className="text-[15px] font-bold text-white leading-tight truncate max-w-full">
              {channelTitle}
            </span>
            <span className="text-[11px] text-white/65 leading-tight tabular-nums whitespace-nowrap">
              {subscriberLabel}
            </span>
          </button>

          {/* Right circular logo avatar (shows story ring when stories exist) */}
          <button
            type="button"
            onClick={() => {
              if (!isAdmin && hasStories) {
                setShowStoryViewer(true);
              } else {
                handleOpenProfile();
              }
            }}
            aria-label={`Open ${channelTitle} profile`}
            className={`w-11 h-11 rounded-full p-[2px] hover:brightness-105 active:scale-95 transition-all cursor-pointer shrink-0 shadow-lg shadow-black/45 ${
              hasStories
                ? 'bg-gradient-to-tr from-[#0A84FF] via-[#5AC8FA] to-[#30D158]'
                : 'bg-transparent'
            }`}
          >
            <img
              src={channelConfig.photoData || DEFAULT_CHANNEL_LOGO_SRC}
              alt={channelTitle}
              className="w-full h-full rounded-full object-cover border border-white/20"
            />
          </button>
        </div>

        {/* Maintenance / Pause Notice Banner */}
        {channelConfig.channelPaused && (
          <div className="w-full max-w-[760px] mx-auto mt-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/25 text-xs text-amber-200 text-center">
            {channelConfig.pauseNotice || 'Channel updates are temporarily paused.'}
          </div>
        )}

        {/* Expandable Search Bar */}
        {showSearch && (
          <div className="w-full max-w-[760px] mx-auto mt-2.5 flex items-center gap-2 px-4 h-10 rounded-full bg-[#1F1F24]/95 border border-white/15 backdrop-blur-xl shadow-lg">
            <Search className="w-4 h-4 text-white/55 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search updates & tutorials..."
              autoFocus
              className="flex-1 bg-transparent text-sm text-white placeholder:text-white/45 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setShowSearch(false);
              }}
              aria-label="Close search"
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Compact Pinned Post Bar */}
        {pinnedMessage && !showSearch && (
          <div className="w-full max-w-[760px] mx-auto mt-2 px-3.5 py-2 rounded-2xl bg-[#1A1A20]/90 border border-white/12 backdrop-blur-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-amber-300 leading-tight">Pinned Broadcast</p>
                <p className="text-xs text-white/80 truncate">
                  {pinnedMessage.imageTitle || pinnedMessage.videoTitle || pinnedMessage.text || 'Photo update'}
                </p>
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleTogglePin(pinnedMessage)}
                className="text-[11px] text-white/55 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Unpin
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Broadcast Feed */}
      <main
        className="relative z-10 flex-1 overflow-y-auto no-scrollbar overscroll-contain px-3 sm:px-5 pt-2 pb-4"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="min-h-full w-full max-w-[760px] mx-auto flex flex-col justify-end gap-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <span className="px-4 py-1.5 rounded-full bg-[#1E1E24]/85 border border-white/10 text-xs text-white/70 backdrop-blur-md">
                Loading broadcasts...
              </span>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-6 mt-auto">
              <span className="px-3.5 py-1 rounded-full bg-[#242429]/85 border border-white/10 text-xs font-medium text-white/95 backdrop-blur-md">
                Today
              </span>
              <span className="px-4 py-1.5 rounded-full bg-[#242429]/85 border border-white/10 text-xs font-medium text-white/85 backdrop-blur-md">
                {searchQuery ? 'No matching broadcasts found' : 'Channel created'}
              </span>
            </div>
          ) : (
            filteredMessages.map((msg, idx) => {
              const prev = filteredMessages[idx - 1];
              const showDateDivider =
                !prev || getDateKey(prev.createdAt) !== getDateKey(msg.createdAt);
              const myReaction = userReactions[msg.id] ?? null;

              return (
                <div key={msg.id} className="space-y-2.5">
                  {showDateDivider && (
                    <div className="flex justify-center pt-2 pb-0.5">
                      <span className="px-3.5 py-1 rounded-full bg-[#242429]/85 border border-white/10 text-[11px] font-medium text-white/90 backdrop-blur-md">
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  {/* Telegram Broadcast Card */}
                  <article className="w-full max-w-[600px] mx-auto sm:mx-0 rounded-2xl bg-[#16151D]/92 border border-white/12 backdrop-blur-md overflow-hidden shadow-xl shadow-black/45">
                    {/* Optional photo attachment */}
                    {msg.imageData && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: msg.imageData!,
                            title: msg.imageTitle || msg.text || 'qxInfo.net Update',
                            senderName: 'qxInfo.net Official',
                          })
                        }
                        className="block w-full bg-black cursor-zoom-in overflow-hidden"
                      >
                        <img
                          src={msg.imageData}
                          alt={msg.imageTitle || 'Broadcast update photo'}
                          className="w-full max-h-[440px] object-contain mx-auto hover:scale-[1.01] transition-transform duration-150"
                        />
                      </button>
                    )}

                    <div className="p-3.5 sm:p-4 space-y-2.5">
                      {/* Channel author line */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-[#F6B25E] truncate">
                            qxInfo.net
                          </span>
                          {msg.isPinned && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-300">
                              <Pin className="w-2.5 h-2.5" />
                              Pinned
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-white/45 tabular-nums whitespace-nowrap shrink-0">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>

                      {/* Optional bold title */}
                      {msg.imageTitle && (
                        <h3 className="text-[15px] font-bold text-white leading-snug break-words">
                          {msg.imageTitle}
                        </h3>
                      )}

                      {/* Post body text */}
                      {msg.text && (
                        <p className="text-[14px] text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      )}

                      {/* Optional Tutorial / Resource Link Card */}
                      {msg.videoUrl && isSafeHttpUrl(msg.videoUrl) && (
                        <a
                          href={msg.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
                        >
                          <span className="w-9 h-9 rounded-lg bg-[#2563EB]/25 text-sky-300 flex items-center justify-center shrink-0">
                            {msg.videoPlatform === 'youtube' || msg.videoPlatform === 'vimeo' || msg.videoPlatform === 'mp4' ? (
                              <Play className="w-4 h-4 fill-current" />
                            ) : (
                              <ExternalLink className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate group-hover:text-sky-300 transition-colors">
                              {msg.videoTitle || 'Open Tutorial Link'}
                            </p>
                            <p className="text-[11px] text-sky-400/85 truncate">{msg.videoUrl}</p>
                          </div>
                        </a>
                      )}

                      {/* Reactions + Admin controls */}
                      {(channelConfig.allowReactions || isAdmin) && (
                        <div className="pt-2 border-t border-white/8 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {channelConfig.allowReactions && (
                              <>
                                {BROADCAST_REACTIONS.map(({ id, label, Icon }) => {
                                  const active = myReaction === id;
                                  return (
                                    <button
                                      key={id}
                                      type="button"
                                      onClick={() => void handleReact(msg, id)}
                                      aria-label={label}
                                      aria-pressed={active}
                                      className={`h-7 px-2.5 rounded-full text-xs inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                        active
                                          ? 'bg-blue-600 text-white'
                                          : 'bg-white/6 hover:bg-white/12 text-white/70 hover:text-white'
                                      }`}
                                    >
                                      <Icon className={`w-3.5 h-3.5 ${active ? 'fill-current' : ''}`} />
                                    </button>
                                  );
                                })}
                                {msg.reactionCount > 0 && (
                                  <span className="text-xs font-semibold text-white/75 tabular-nums pl-1">
                                    {msg.reactionCount}
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                        {isAdmin && (
                          <div className="flex items-center gap-1">
                            {confirmDeleteId === msg.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg)}
                                  className="h-7 px-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="h-7 px-2 rounded-full bg-white/10 text-white/80 text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePin(msg)}
                                  aria-label={msg.isPinned ? 'Unpin broadcast' : 'Pin broadcast'}
                                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                                    msg.isPinned
                                      ? 'text-amber-300 bg-amber-500/15'
                                      : 'text-white/55 hover:text-white hover:bg-white/10'
                                  }`}
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(msg.id)}
                                  aria-label="Delete broadcast"
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-white/55 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })
          )}
          <div ref={feedEndRef} />
        </div>
      </main>

      {/* Bottom Floating Bar — Exact Match to Uploaded Admin / User Screenshots */}
      <footer className="relative z-30 w-full shrink-0 px-3 sm:px-5 pt-1.5 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-[760px] mx-auto space-y-2">
          {isAdmin ? (
            /* ── ADMIN BROADCAST COMPOSER (matches Screenshot 2) ── */
            <>
              {(showExtras || selectedPhoto || composerError) && (
                <div className="rounded-2xl bg-[#1A1922]/95 border border-white/15 backdrop-blur-xl p-3 space-y-2.5 shadow-2xl">
                  {selectedPhoto && (
                    <div className="flex items-center gap-3 p-2 rounded-xl bg-black/40 border border-white/10">
                      <img
                        src={selectedPhoto.dataUrl}
                        alt="Selected preview"
                        className="w-12 h-12 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-white truncate">Photo attached</p>
                        <p className="text-[11px] text-white/50 tabular-nums">
                          {formatFileSize(selectedPhoto.approxBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPhoto(null)}
                        aria-label="Remove photo"
                        className="w-7 h-7 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {showExtras && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.IMAGE_TITLE_MAX}
                        value={postTitle}
                        onChange={(e) => setPostTitle(e.target.value)}
                        placeholder="Title (optional, e.g. Software v2 Update)"
                        className="h-9 px-3 rounded-xl bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400"
                      />
                      <input
                        type="url"
                        maxLength={BLUEPRINT_LIMITS.VIDEO_URL_MAX}
                        value={tutorialUrl}
                        onChange={(e) => setTutorialUrl(e.target.value)}
                        placeholder="Tutorial link (https://...)"
                        className="h-9 px-3 rounded-xl bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400"
                      />
                    </div>
                  )}

                  {composerError && (
                    <p role="alert" className="text-xs text-rose-400">
                      {composerError}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={clearComposerExtras}
                      className="text-[11px] text-white/55 hover:text-white cursor-pointer"
                    >
                      Close attachments
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={(e) => void handleBroadcastSubmit(e)} className="flex items-center gap-2.5">
                {/* Left paperclip attachment button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingPhoto}
                  aria-label="Attach photo"
                  className="w-11 h-11 rounded-full bg-[#242428]/90 hover:bg-[#303036] border border-white/12 backdrop-blur-xl flex items-center justify-center text-white/85 hover:text-white transition-colors cursor-pointer shrink-0 shadow-lg shadow-black/45 disabled:opacity-50"
                >
                  <Paperclip className="w-5 h-5 -rotate-45" />
                </button>

                {/* Center Broadcast capsule input */}
                <div className="flex-1 h-11 px-4 rounded-full bg-[#242428]/90 border border-white/12 backdrop-blur-xl flex items-center gap-2 shadow-lg shadow-black/45">
                  <input
                    ref={broadcastInputRef}
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={processingPhoto ? 'Preparing photo...' : 'Broadcast'}
                    className="flex-1 min-w-0 bg-transparent text-[15px] text-white placeholder:text-white/50 focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      const next = !silentBroadcast;
                      setSilentBroadcast(next);
                      showToast(next ? 'Silent broadcast enabled' : 'Sound notification enabled');
                    }}
                    title={silentBroadcast ? 'Silent broadcast' : 'Notify subscribers'}
                    aria-label={silentBroadcast ? 'Silent broadcast' : 'Notify subscribers'}
                    className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white/65 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    {silentBroadcast ? (
                      <BellOff className="w-4 h-4 text-amber-300" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowExtras((prev) => !prev)}
                    title="Add title or tutorial link"
                    aria-label="Add title or tutorial link"
                    className={`w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      showExtras || tutorialUrl ? 'text-sky-400' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Link2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Right circular Send button */}
                <button
                  type="submit"
                  disabled={sending || processingPhoto}
                  aria-label="Send broadcast"
                  className={`w-11 h-11 rounded-full border backdrop-blur-xl flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-lg shadow-black/45 disabled:opacity-60 ${
                    hasDraftContent
                      ? 'bg-[#2563EB] hover:bg-blue-500 border-blue-400/50 text-white'
                      : 'bg-[#242428]/90 hover:bg-[#303036] border-white/12 text-white/80'
                  }`}
                >
                  <Send className="w-4.5 h-4.5" />
                </button>
              </form>
            </>
          ) : (
            /* ── SUBSCRIBER READ-ONLY BOTTOM BAR (exact match to Screenshot 1) ── */
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Left circular direct message button (Gift removed) */}
              <a
                href={CHANNEL_MESSAGE_LINK}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Message on Telegram"
                title="Message on Telegram"
                className="w-12 h-12 rounded-full bg-[#26262A]/90 hover:bg-[#313136] border border-white/14 backdrop-blur-xl flex items-center justify-center text-white transition-colors shrink-0 shadow-lg shadow-black/50"
              >
                <MessageSquareText className="w-5 h-5" />
              </a>

              {/* Center wide Mute / Unmute capsule */}
              <button
                type="button"
                onClick={() => void handleToggleMute()}
                className="flex-1 h-12 rounded-full bg-[#26262A]/90 hover:bg-[#313136] border border-white/14 backdrop-blur-xl text-[15px] font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-black/50 whitespace-nowrap"
              >
                {isMuted ? 'Unmute' : 'Mute'}
              </button>

              {/* Right circular Search button */}
              <button
                type="button"
                onClick={() => setShowSearch((prev) => !prev)}
                aria-label="Search broadcasts"
                className={`w-12 h-12 rounded-full border backdrop-blur-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-lg shadow-black/50 ${
                  showSearch
                    ? 'bg-[#2563EB] border-blue-400/50 text-white'
                    : 'bg-[#26262A]/90 hover:bg-[#313136] border-white/14 text-white'
                }`}
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Channel Info & Account Modal */}
      {showInfoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Channel Information"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInfoModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#14131A] border border-white/15 p-6 text-white space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center text-center gap-2">
              <img
                src={channelConfig.photoData || DEFAULT_CHANNEL_LOGO_SRC}
                alt={channelTitle}
                className="w-16 h-16 rounded-full object-cover shadow-lg border border-white/15"
              />
              <h2 className="text-lg font-bold">{channelTitle}</h2>
              <p className="text-xs text-white/60 inline-flex items-center gap-1.5 tabular-nums">
                <Users className="w-3.5 h-3.5" />
                {subscriberLabel} · Official Broadcast Channel
              </p>
              <p className="text-xs text-white/75 leading-relaxed pt-1">
                {channelConfig.description}
              </p>
              {hasStories && (
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoModal(false);
                    setShowStoryViewer(true);
                  }}
                  className="mt-1 h-8 px-3.5 rounded-full bg-[#0A84FF]/20 hover:bg-[#0A84FF]/30 text-[#5AC8FA] text-xs font-medium cursor-pointer"
                >
                  View Story ({stories.length})
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-white/55">Your Account</span>
                <span className="font-semibold text-white inline-flex items-center gap-1">
                  {isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />}
                  {isAdmin ? 'Admin' : 'Subscriber'}
                </span>
              </div>
              <p className="text-white/75 truncate">{user.email}</p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowInfoModal(false);
                  onViewCertificate();
                }}
                className="w-full h-11 px-4 rounded-xl bg-white/8 hover:bg-white/12 border border-white/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileBadge2 className="w-4 h-4 text-sky-400" />
                View Verified Certificate
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full h-11 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 text-sm font-medium text-rose-200 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full h-10 rounded-xl text-xs font-medium text-white/60 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Official Links Modal (Gift button for Subscribers) */}
      {showLinksModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Official qxInfo.net Resources"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLinksModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#14131A] border border-white/15 p-6 text-white space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1 text-center">
              <h2 className="text-base font-bold">Official Links &amp; Updates</h2>
              <p className="text-xs text-white/60">
                Access official qxInfo.net software and trading community channels.
              </p>
            </div>

            <div className="space-y-2.5">
              <a
                href={channelConfig.startTradingUrl || 'https://market-qxinfo-trade.onrender.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white/6 hover:bg-white/12 border border-white/10 text-sm font-semibold text-white transition-colors"
              >
                <span>{channelTitle} Portal</span>
                <ExternalLink className="w-4 h-4 text-sky-400" />
              </a>
              <a
                href={channelConfig.tradingCommunityUrl || 'https://t.me/traderrifatFx'}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white/6 hover:bg-white/12 border border-white/10 text-sm font-semibold text-white transition-colors"
              >
                <span>Trading Community</span>
                <ExternalLink className="w-4 h-4 text-sky-400" />
              </a>
            </div>

            <button
              type="button"
              onClick={() => setShowLinksModal(false)}
              className="w-full h-10 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-medium text-white/80 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {showStoryViewer && hasStories && (
        <StoryViewerModal
          stories={stories}
          channelTitle={channelTitle}
          channelPhoto={channelConfig.photoData}
          isAdmin={isAdmin}
          onClose={() => setShowStoryViewer(false)}
          onDeleteStory={onDeleteStory}
        />
      )}

      <PhotoLightbox
        src={lightbox?.src ?? null}
        title={lightbox?.title}
        senderName={lightbox?.senderName}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
