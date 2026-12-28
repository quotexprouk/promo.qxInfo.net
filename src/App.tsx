import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
import {
  ArrowLeft,
  Bookmark,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Pin,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  DEFAULT_CHANNEL_CONFIG,
  isAdminEmail,
  makeSafeDocId,
  normalizeAdminEmailDocId,
  sanitizeHandle,
  sanitizePhotoUrl,
  SIGNATURE_DATA_PATTERN,
  type Channel,
  type ChannelConfig,
  type ChannelIconKey,
  type ChannelStory,
  type ChannelType,
  type MemberProfile,
  type Message,
  type OnboardingDetails,
  type PhotoBookmark,
  type ReactionEmoji,
  type ViewMode,
} from './types';
import { formatDateDivider, getDateKey } from './utils/formatters';
import { compressGalleryImage, formatFileSize, type CompressedImageResult } from './utils/imageCompressor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { WelcomeIntroView } from './components/WelcomeIntroView';
import { AgreementFlowView } from './components/AgreementFlowView';
import { OnboardingView } from './components/OnboardingView';
import { SignatureView } from './components/SignatureView';
import {
  VerificationCertificateView,
  type VerificationProfileData,
} from './components/VerificationCertificateView';
import { CommunityChannelView } from './components/CommunityChannelView';
import { CommunityHubView } from './components/CommunityHubView';
import { OwnerChatView } from './components/OwnerChatView';
import { AdminCertificatesView } from './components/AdminCertificatesView';
import { unlockAudio } from './utils/soundEffects';
import { Sidebar } from './components/Sidebar';
import { MessageBubble } from './components/MessageBubble';
import { CommentsDrawer } from './components/CommentsDrawer';
import { PhotoFeedView } from './components/PhotoFeedView';
import { SavedPhotosView } from './components/SavedPhotosView';
import { PhotoLightbox } from './components/PhotoLightbox';
import { CreateChannelModal, EditProfileModal, MembersModal } from './components/Modals';

interface LightboxState {
  src: string;
  title?: string;
  senderName?: string;
}

const SHOW_BLANK_PAGE_AFTER_ONBOARDING = true;

function QxInfoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [onboardingStatus, setOnboardingStatus] = useState<
    'loading' | 'welcome' | 'pending' | 'agreement' | 'signature' | 'verification' | 'completed'
  >('loading');
  const [postOnboardingScreen, setPostOnboardingScreen] = useState<'community' | 'hub' | 'ownerChat' | 'certificates'>('community');
  const historySeededRef = useRef(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [privateDetails, setPrivateDetails] = useState<VerificationProfileData>({
    firstName: '',
    lastName: '',
    email: '',
    telegramUsername: '',
    signatureData: '',
  });

  const [channels, setChannels] = useState<Channel[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [bookmarks, setBookmarks] = useState<PhotoBookmark[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [photoFeed, setPhotoFeed] = useState<Message[]>([]);
  const [loadingPhotoFeed, setLoadingPhotoFeed] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('chat');
  const [mobileShowList, setMobileShowList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('qxinfo_theme') ?? localStorage.getItem('addagram_theme');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  // Composer state (gallery photo + title + text)
  const [draftText, setDraftText] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<CompressedImageResult | null>(null);
  const [photoTitleInput, setPhotoTitleInput] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [userReactions, setUserReactions] = useState<Record<string, ReactionEmoji | null>>({});
  const [noticeText, setNoticeText] = useState<string | null>(null);

  // Modals & drawers
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [commentsMessage, setCommentsMessage] = useState<Message | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const shouldScrollRef = useRef(true);

  const [isDynamicAdmin, setIsDynamicAdmin] = useState(false);
  const [channelConfig, setChannelConfig] = useState<ChannelConfig>(DEFAULT_CHANNEL_CONFIG);
  const [channelStories, setChannelStories] = useState<ChannelStory[]>([]);
  const [dmTargetSubscriber, setDmTargetSubscriber] = useState<MemberProfile | null>(null);

  const isAdmin = Boolean(
    user?.emailVerified && (isAdminEmail(user?.email) || isDynamicAdmin),
  );

  // Check if signed-in Gmail was granted dynamic admin access in /adminEmails
  useEffect(() => {
    if (!user?.email || !user.emailVerified || isAdminEmail(user.email)) {
      setIsDynamicAdmin(false);
      return;
    }
    let active = true;
    const emailDocId = normalizeAdminEmailDocId(user.email);
    const checkDynamicAdmin = async () => {
      try {
        const snap = await getDoc(doc(db, 'adminEmails', emailDocId));
        if (active) setIsDynamicAdmin(snap.exists());
      } catch {
        if (active) setIsDynamicAdmin(false);
      }
    };
    void checkDynamicAdmin();
    return () => {
      active = false;
    };
  }, [user?.email, user?.emailVerified]);

  // Live subscription to global channelConfig/main
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'channelConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setChannelConfig({
            ...DEFAULT_CHANNEL_CONFIG,
            ...(snap.data() as Partial<ChannelConfig>),
          });
        } else {
          setChannelConfig(DEFAULT_CHANNEL_CONFIG);
        }
      },
      () => {
        // Fallback silently to defaults if doc doesn't exist yet or rules aren't deployed
      },
    );
    return unsub;
  }, [user?.uid]);

  // Live subscription to channel stories (unexpired only)
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'channelStories'),
      orderBy('createdAt', 'desc'),
      limit(12),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nowMs = Date.now();
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChannelStory, 'id'>),
          }))
          .filter((s) => !s.expiresAt || s.expiresAt.toMillis() > nowMs)
          .reverse();
        setChannelStories(list);
      },
      () => {
        // Ignore if rules not deployed yet
      },
    );
    return unsub;
  }, [user?.uid]);

  const handleDeleteStory = useCallback(async (story: ChannelStory) => {
    const path = `channelStories/${story.id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const flashNotice = useCallback((text: string) => {
    setNoticeText(text);
    window.setTimeout(() => {
      setNoticeText((curr) => (curr === text ? null : curr));
    }, 3200);
  }, []);

  // Browser / device back button handling between Community, Hub, and Owner Chat
  useEffect(() => {
    if (onboardingStatus !== 'completed' || !SHOW_BLANK_PAGE_AFTER_ONBOARDING) {
      historySeededRef.current = false;
      return;
    }

    if (!historySeededRef.current) {
      historySeededRef.current = true;
      window.history.replaceState({ qxScreen: 'hub' }, '');
      window.history.pushState({ qxScreen: 'community' }, '');
    }

    const handlePopState = (event: PopStateEvent) => {
      const next = (event.state as { qxScreen?: string } | null)?.qxScreen;
      if (next === 'community' || next === 'hub' || next === 'ownerChat' || next === 'certificates') {
        setPostOnboardingScreen(next);
      } else {
        setPostOnboardingScreen('hub');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [onboardingStatus]);

  const navigatePostOnboarding = useCallback((next: 'community' | 'hub' | 'ownerChat' | 'certificates') => {
    setPostOnboardingScreen(next);
    try {
      window.history.pushState({ qxScreen: next }, '');
    } catch {
      // ignore history errors inside restricted frames
    }
  }, []);

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('qxinfo_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Auth listener & profile bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthReady(true);
        setProfile(null);
        setOnboardingStatus('loading');
        setOnboardingError(null);
        setPrivateDetails({
          firstName: '',
          lastName: '',
          email: '',
          telegramUsername: '',
          signatureData: '',
        });
        setChannels([]);
        setMembers([]);
        setBookmarks([]);
        setMessages([]);
        setPhotoFeed([]);
        setActiveChannelId(null);
        return;
      }

      try {
        await fbUser.getIdToken();
      } catch {
        // continue with cached token
      }

      setUser(fbUser);
      setAuthReady(true);
      setOnboardingStatus('loading');
      setOnboardingError(null);

      const memberPath = `members/${fbUser.uid}`;
      const privatePath = `userPrivate/${fbUser.uid}`;
      let existingSnap;
      try {
        existingSnap = await getDoc(doc(db, 'members', fbUser.uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, memberPath);
        return;
      }

      if (existingSnap.exists()) {
        setProfile(existingSnap.data() as MemberProfile);
      } else {
        const fallbackName = clampText(fbUser.displayName || 'Community Member', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
        const emailPrefix = fbUser.email?.split('@')[0] || fbUser.uid.slice(0, 8);
        const newProfile = {
          uid: fbUser.uid,
          displayName: fallbackName,
          handle: sanitizeHandle(emailPrefix),
          photoURL: sanitizePhotoUrl(fbUser.photoURL),
          bio: '',
          visibility: 'community' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'members', fbUser.uid), newProfile);
          setProfile({ ...newProfile, createdAt: null, updatedAt: null });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, memberPath);
          return;
        }
      }

      let privateSnap;
      try {
        privateSnap = await getDoc(doc(db, 'userPrivate', fbUser.uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, privatePath);
        setOnboardingStatus('pending');
        return;
      }

      const privData = privateSnap.exists() ? privateSnap.data() : null;
      const nameParts = (fbUser.displayName || '').trim().split(/\s+/).filter(Boolean);
      const savedFirst = typeof privData?.firstName === 'string' ? privData.firstName : nameParts[0] || '';
      const savedLast =
        typeof privData?.lastName === 'string' ? privData.lastName : nameParts.slice(1).join(' ');
      const savedTelegram =
        typeof privData?.telegramUsername === 'string'
          ? privData.telegramUsername
          : '';
      const savedSig = typeof privData?.signatureData === 'string' ? privData.signatureData : '';

      setPrivateDetails({
        firstName: savedFirst,
        lastName: savedLast,
        email: fbUser.email || (typeof privData?.email === 'string' ? privData.email : ''),
        telegramUsername: savedTelegram,
        signatureData: savedSig,
      });

      const onboardingDone = Boolean(privData?.onboardingCompleted === true);
      const rulesDone = Boolean(privData?.rulesAgreementAccepted === true);
      const verificationDone = Boolean(privData?.verificationCompleted === true);

      if (verificationDone) {
        setOnboardingStatus('completed');
      } else if (!onboardingDone) {
        // 1. Dedicated Welcome Typing Page -> auto-opens clean Member Registration
        setOnboardingStatus('welcome');
      } else if (!rulesDone) {
        // 2. 3-Rule Agreement pages (Continue on all 3)
        setOnboardingStatus('agreement');
      } else if (!savedSig) {
        // 3. Signature Whiteboard page (Verify button)
        setOnboardingStatus('signature');
      } else {
        // 4. Verified Certificate page (opened after Verify)
        setOnboardingStatus('verification');
      }

      if (fbUser.email) {
        try {
          await setDoc(
            doc(db, 'userPrivate', fbUser.uid),
            {
              uid: fbUser.uid,
              email: clampText(fbUser.email, BLUEPRINT_LIMITS.EMAIL_MAX),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, privatePath);
        }
      }
    });

    return unsubscribe;
  }, []);

  // Live channels listener (paused while blank screen is shown after onboarding)
  useEffect(() => {
    if (!authReady || !user || onboardingStatus !== 'completed' || SHOW_BLANK_PAGE_AFTER_ONBOARDING) return;
    const path = 'channels';
    const q = query(collection(db, path), where('visibility', '==', 'community'), limit(30));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Channel, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const tb = b.lastMessageAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });

        setChannels(list);
        setActiveChannelId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user, onboardingStatus]);

  // Live members listener
  useEffect(() => {
    if (!authReady || !user || onboardingStatus !== 'completed' || SHOW_BLANK_PAGE_AFTER_ONBOARDING) return;
    const path = 'members';
    const q = query(collection(db, path), where('visibility', '==', 'community'), limit(60));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MemberProfile)
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        setMembers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user, onboardingStatus]);

  // Live private photo bookmarks listener
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || onboardingStatus !== 'completed' || SHOW_BLANK_PAGE_AFTER_ONBOARDING) return;
    const path = 'photoBookmarks';
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PhotoBookmark, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setBookmarks(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, uid, onboardingStatus]);

  // Live active channel messages listener
  useEffect(() => {
    if (!authReady || !user || !activeChannelId || onboardingStatus !== 'completed' || SHOW_BLANK_PAGE_AFTER_ONBOARDING) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    setShowPinnedOnly(false);
    setConfirmDeleteChannel(false);
    shouldScrollRef.current = true;
    const path = `channels/${activeChannelId}/messages`;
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
        setMessages(list);
        setLoadingMessages(false);
      },
      (error) => {
        setLoadingMessages(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user, activeChannelId]);

  // Scroll to newest message when messages change
  useEffect(() => {
    if (viewMode === 'chat' && shouldScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, viewMode, activeChannelId]);

  // Load cross-channel Photo Gallery when entering Photos view
  const loadPhotoFeed = useCallback(async () => {
    if (!user || channels.length === 0) {
      setPhotoFeed([]);
      return;
    }
    setLoadingPhotoFeed(true);
    try {
      const targetChannels = channels.slice(0, 6);
      const snapshots = await Promise.all(
        targetChannels.map(async (ch) => {
          const msgPath = `channels/${ch.id}/messages`;
          try {
            const q = query(collection(db, msgPath), orderBy('createdAt', 'desc'), limit(25));
            const snap = await getDocs(q);
            return snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Message, 'id'>),
            }));
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, msgPath);
            return [];
          }
        }),
      );
      const photos = snapshots
        .flat()
        .filter((m) => Boolean(m.imageData))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setPhotoFeed(photos);
    } finally {
      setLoadingPhotoFeed(false);
    }
  }, [user, channels]);

  useEffect(() => {
    if (viewMode === 'photos' && authReady && user) {
      void loadPhotoFeed();
    }
  }, [viewMode, authReady, user, loadPhotoFeed]);

  // Auth handlers
  const handleSignIn = async () => {
    setAuthError(null);
    void unlockAudio();
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveOnboarding = async (details: OnboardingDetails) => {
    if (!user || !user.email) {
      setOnboardingError('সেশন পাওয়া যায়নি, আবার Google দিয়ে সাইন ইন করুন।');
      return;
    }
    setOnboardingError(null);
    const cleanFirst = clampText(details.firstName, BLUEPRINT_LIMITS.FIRST_NAME_MAX);
    const cleanLast = clampText(details.lastName, BLUEPRINT_LIMITS.LAST_NAME_MAX);
    const cleanTelegram = clampText(details.telegramUsername, BLUEPRINT_LIMITS.TELEGRAM_MAX);
    const privatePath = `userPrivate/${user.uid}`;
    try {
      await setDoc(
        doc(db, 'userPrivate', user.uid),
        {
          uid: user.uid,
          email: clampText(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
          firstName: cleanFirst,
          lastName: cleanLast,
          telegramUsername: cleanTelegram,
          agreementAccepted: true,
          onboardingCompleted: true,
          onboardingCompletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setPrivateDetails((prev) => ({
        ...prev,
        firstName: cleanFirst,
        lastName: cleanLast,
        email: user.email || prev.email,
        telegramUsername: cleanTelegram,
      }));
      // After Member Registration -> proceed directly to 3-Rule Agreement flow
      setOnboardingStatus('agreement');
    } catch (error) {
      setOnboardingError('তথ্য সেভ করা যায়নি, আবার চেষ্টা করুন।');
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  };

  const handleCompleteAgreement = async () => {
    if (!user || !user.email) {
      setOnboardingError('Session expired. Please sign in with Google again.');
      return;
    }
    setOnboardingError(null);
    const privatePath = `userPrivate/${user.uid}`;
    try {
      await setDoc(
        doc(db, 'userPrivate', user.uid),
        {
          uid: user.uid,
          email: clampText(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
          rulesAgreementAccepted: true,
          rulesAgreementCompletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      // After all 3 Agreement Rules -> proceed to Signature Whiteboard page
      setOnboardingStatus('signature');
    } catch (error) {
      setOnboardingError('Could not save your agreement acceptance. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  };

  const handleSignatureContinue = (signatureDataUrl: string) => {
    const safeSig =
      signatureDataUrl.length <= BLUEPRINT_LIMITS.SIGNATURE_DATA_MAX &&
      SIGNATURE_DATA_PATTERN.test(signatureDataUrl)
        ? signatureDataUrl
        : '';
    setPrivateDetails((prev) => ({
      ...prev,
      signatureData: safeSig,
    }));
    setOnboardingError(null);
    setOnboardingStatus('verification');
  };

  const handleCompleteVerification = async (finalData: VerificationProfileData) => {
    if (!user || !user.email) {
      setOnboardingError('Session expired. Please sign in with Google again.');
      return;
    }
    setOnboardingError(null);
    const safeSig =
      finalData.signatureData.length <= BLUEPRINT_LIMITS.SIGNATURE_DATA_MAX &&
      SIGNATURE_DATA_PATTERN.test(finalData.signatureData)
        ? finalData.signatureData
        : '';
    const privatePath = `userPrivate/${user.uid}`;
    try {
      await setDoc(
        doc(db, 'userPrivate', user.uid),
        {
          uid: user.uid,
          email: clampText(finalData.email || user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
          firstName: clampText(finalData.firstName, BLUEPRINT_LIMITS.FIRST_NAME_MAX),
          lastName: clampText(finalData.lastName, BLUEPRINT_LIMITS.LAST_NAME_MAX),
          ...(finalData.telegramUsername
            ? { telegramUsername: clampText(finalData.telegramUsername, BLUEPRINT_LIMITS.TELEGRAM_MAX) }
            : {}),
          signatureData: safeSig,
          verificationCompleted: true,
          verificationCompletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setPrivateDetails({
        ...finalData,
        signatureData: safeSig,
      });
      setOnboardingStatus('completed');
    } catch (error) {
      setOnboardingError('Could not complete verification. Please try again.');
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  };

  // Starter channels seed (strictly user-triggered button, never on mount)
  const handleSeedStarterChannels = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    const starter: Array<{
      id: string;
      title: string;
      description: string;
      channelType: ChannelType;
      iconKey: ChannelIconKey;
    }> = [
      {
        id: 'trading-adda',
        title: 'Trading Adda',
        description: 'ট্রেডারদের প্রতিদিনের মার্কেট আলোচনা, অভিজ্ঞতা ও লাইভ আড্ডা।',
        channelType: 'chat',
        iconKey: 'general',
      },
      {
        id: 'chart-gallery',
        title: 'Chart Gallery',
        description: 'গ্যালারি থেকে চার্ট সেটআপ, ট্রেডিং স্ক্রিনশট ও ফটো টাইটেল সহ শেয়ার করুন।',
        channelType: 'photos',
        iconKey: 'videos',
      },
      {
        id: 'market-updates',
        title: 'Market Updates',
        description: 'কমিউনিটির গুরুত্বপূর্ণ ট্রেডিং আপডেট ও ঘোষণা।',
        channelType: 'announcements',
        iconKey: 'news',
      },
    ];

    try {
      const batch = writeBatch(db);
      for (const ch of starter) {
        batch.set(doc(db, 'channels', ch.id), {
          title: ch.title,
          description: ch.description,
          channelType: ch.channelType,
          visibility: 'community',
          iconKey: ch.iconKey,
          createdBy: user.uid,
          lastMessageText: '',
          lastMessageSender: '',
          lastMessageAt: serverTimestamp(),
          messageCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setActiveChannelId('trading-adda');
      setViewMode('chat');
      setMobileShowList(false);
      flashNotice('Starter channels ready.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'channels');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateChannel = async (input: {
    title: string;
    description: string;
    channelType: ChannelType;
    iconKey: ChannelIconKey;
  }) => {
    if (!user) return;
    const channelId = makeSafeDocId('ch');
    const path = `channels/${channelId}`;
    try {
      await setDoc(doc(db, path), {
        title: clampText(input.title, BLUEPRINT_LIMITS.CHANNEL_TITLE_MAX),
        description: clampText(input.description, BLUEPRINT_LIMITS.CHANNEL_DESC_MAX),
        channelType: input.channelType,
        visibility: 'community',
        iconKey: input.iconKey,
        createdBy: user.uid,
        lastMessageText: '',
        lastMessageSender: '',
        lastMessageAt: serverTimestamp(),
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveChannelId(channelId);
      setViewMode('chat');
      setMobileShowList(false);
      flashNotice(`Created "${input.title}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleDeleteActiveChannel = async () => {
    if (!activeChannelId) return;
    const path = `channels/${activeChannelId}`;
    try {
      await deleteDoc(doc(db, path));
      setConfirmDeleteChannel(false);
      setActiveChannelId(null);
      setMobileShowList(true);
      flashNotice('Channel deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveProfile = async (input: { displayName: string; handle: string; bio: string }) => {
    if (!user || !profile) return;
    const path = `members/${user.uid}`;
    const nextDisplay = clampText(input.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    const nextHandle = sanitizeHandle(input.handle);
    const nextBio = clampText(input.bio, BLUEPRINT_LIMITS.BIO_MAX);

    try {
      await updateDoc(doc(db, path), {
        displayName: nextDisplay,
        handle: nextHandle,
        photoURL: profile.photoURL,
        bio: nextBio,
        updatedAt: serverTimestamp(),
      });
      setProfile({
        ...profile,
        displayName: nextDisplay,
        handle: nextHandle,
        bio: nextBio,
      });
      flashNotice('Profile updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Gallery photo picker handler
  const handlePickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressGalleryImage(file);
      setSelectedPhoto(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not process image.';
      setPhotoError(msg);
      setSelectedPhoto(null);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const clearSelectedPhoto = () => {
    setSelectedPhoto(null);
    setPhotoTitleInput('');
    setPhotoError(null);
  };

  // Active channel helpers
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? null,
    [channels, activeChannelId],
  );

  const canPostInActiveChannel = Boolean(
    activeChannel &&
      (activeChannel.channelType !== 'announcements' ||
        isAdmin ||
        activeChannel.createdBy === user?.uid),
  );

  // Send message (text and/or gallery photo with title)
  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !activeChannel || !canPostInActiveChannel || sending || processingPhoto) {
      return;
    }

    const cleanText = clampText(draftText, BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX);
    const imageData = selectedPhoto?.dataUrl ?? '';
    const imageTitle = imageData ? clampText(photoTitleInput, BLUEPRINT_LIMITS.IMAGE_TITLE_MAX) : '';

    if (!cleanText && !imageData) return;

    setSending(true);
    const msgId = makeSafeDocId('m');
    const msgPath = `channels/${activeChannel.id}/messages/${msgId}`;
    const chPath = `channels/${activeChannel.id}`;
    const previewRaw = imageTitle
      ? `Photo: ${imageTitle}`
      : cleanText || 'Shared a photo';

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, msgPath), {
        channelId: activeChannel.id,
        senderId: user.uid,
        senderName: clampText(profile.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        senderHandle: sanitizeHandle(profile.handle),
        senderPhoto: sanitizePhotoUrl(profile.photoURL),
        text: cleanText,
        videoUrl: '',
        videoPlatform: 'none',
        videoTitle: '',
        imageData,
        imageTitle,
        replyToId: replyTo?.id ?? '',
        replyToSender: replyTo ? clampText(replyTo.senderName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) : '',
        replyToPreview: replyTo
          ? clampText(replyTo.imageTitle || replyTo.text || 'Shared photo', BLUEPRINT_LIMITS.REPLY_PREVIEW_MAX)
          : '',
        isPinned: false,
        reactionCount: 0,
        commentCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, chPath), {
        lastMessageText: clampText(previewRaw, BLUEPRINT_LIMITS.LAST_MSG_PREVIEW_MAX),
        lastMessageSender: clampText(profile.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        lastMessageAt: serverTimestamp(),
        messageCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      shouldScrollRef.current = true;
      setDraftText('');
      clearSelectedPhoto();
      setReplyTo(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, msgPath);
    } finally {
      setSending(false);
    }
  };

  // Reaction toggle (atomic batch with reactionCount sync)
  const handleReact = async (msg: Message, emoji: ReactionEmoji) => {
    if (!user) return;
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
        setPhotoFeed((prev) =>
          prev.map((p) => (p.id === msg.id ? { ...p, reactionCount: p.reactionCount + 1 } : p)),
        );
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
          setPhotoFeed((prev) =>
            prev.map((p) =>
              p.id === msg.id ? { ...p, reactionCount: Math.max(0, p.reactionCount - 1) } : p,
            ),
          );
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
    const path = `channels/${msg.channelId}/messages/${msg.id}`;
    try {
      await updateDoc(doc(db, path), {
        isPinned: !msg.isPinned,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteMessage = async (msg: Message) => {
    const msgPath = `channels/${msg.channelId}/messages/${msg.id}`;
    const chPath = `channels/${msg.channelId}`;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, msgPath));
      if ((activeChannel?.messageCount ?? 0) > 0) {
        batch.update(doc(db, chPath), {
          messageCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setPhotoFeed((prev) => prev.filter((p) => p.id !== msg.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, msgPath);
    }
  };

  // Private photo bookmark toggle
  const bookmarkedMessageIds = useMemo(
    () => new Set(bookmarks.map((b) => b.messageId)),
    [bookmarks],
  );

  const handleToggleBookmark = async (msg: Message) => {
    if (!user || !msg.imageData) return;
    const existing = bookmarks.find((b) => b.messageId === msg.id);
    if (existing) {
      const path = `photoBookmarks/${existing.id}`;
      try {
        await deleteDoc(doc(db, path));
        flashNotice('Removed from Saved.');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
      return;
    }

    const bookmarkId = makeSafeDocId('pb');
    const path = `photoBookmarks/${bookmarkId}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: user.uid,
        channelId: msg.channelId,
        messageId: msg.id,
        imageData: msg.imageData,
        imageTitle: clampText(msg.imageTitle || '', BLUEPRINT_LIMITS.IMAGE_TITLE_MAX),
        senderName: clampText(msg.senderName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        createdAt: serverTimestamp(),
      });
      flashNotice('Saved to your photo gallery.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleRemoveBookmark = async (bm: PhotoBookmark) => {
    const path = `photoBookmarks/${bm.id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSelectChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setViewMode('chat');
    setMobileShowList(false);
  };

  const visibleMessages = useMemo(
    () => (showPinnedOnly ? messages.filter((m) => m.isPinned) : messages),
    [messages, showPinnedOnly],
  );

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#040614]">
        <div className="text-sm text-slate-400">Loading qxInfo.net...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onSignIn={handleSignIn} errorMessage={authError} />;
  }

  if (onboardingStatus === 'loading') {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#040614]">
        <div className="text-sm text-slate-400">Loading...</div>
      </div>
    );
  }

  if (onboardingStatus === 'welcome') {
    return <WelcomeIntroView onDone={() => setOnboardingStatus('pending')} />;
  }

  if (onboardingStatus === 'pending') {
    return (
      <OnboardingView
        defaultFirstName={privateDetails.firstName}
        defaultLastName={privateDetails.lastName}
        defaultTelegramUsername={privateDetails.telegramUsername}
        onSave={handleSaveOnboarding}
        onSignOut={handleSignOut}
        errorMessage={onboardingError}
      />
    );
  }

  if (onboardingStatus === 'agreement') {
    return (
      <AgreementFlowView
        onComplete={handleCompleteAgreement}
        onSignOut={handleSignOut}
        errorMessage={onboardingError}
      />
    );
  }

  if (onboardingStatus === 'signature') {
    const fullName = `${privateDetails.firstName} ${privateDetails.lastName}`.trim();
    return (
      <SignatureView
        defaultName={fullName}
        onContinue={handleSignatureContinue}
        onSignOut={handleSignOut}
      />
    );
  }

  if (onboardingStatus === 'verification') {
    return (
      <VerificationCertificateView
        initialData={privateDetails}
        onComplete={handleCompleteVerification}
        onRequestRedraw={() => setOnboardingStatus('signature')}
        onSignOut={handleSignOut}
        errorMessage={onboardingError}
      />
    );
  }

  if (onboardingStatus === 'completed' && SHOW_BLANK_PAGE_AFTER_ONBOARDING) {
    if (postOnboardingScreen === 'hub' || (postOnboardingScreen === 'certificates' && !isAdmin)) {
      return (
        <CommunityHubView
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          channelConfig={channelConfig}
          onOpenCommunity={() => navigatePostOnboarding('community')}
          onOpenOwnerChat={() => {
            setDmTargetSubscriber(null);
            navigatePostOnboarding('ownerChat');
          }}
          onOpenCertificates={isAdmin ? () => navigatePostOnboarding('certificates') : undefined}
          onViewCertificate={() => setOnboardingStatus('verification')}
          onSignOut={handleSignOut}
          onProfileUpdated={(nextName, nextBio) => {
            setProfile((prev) =>
              prev ? { ...prev, displayName: nextName, bio: nextBio } : prev,
            );
          }}
        />
      );
    }

    if (postOnboardingScreen === 'certificates' && isAdmin) {
      return (
        <AdminCertificatesView
          isAdmin={isAdmin}
          onBack={() => navigatePostOnboarding('hub')}
        />
      );
    }

    if (postOnboardingScreen === 'ownerChat') {
      return (
        <OwnerChatView
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          initialSubscriber={dmTargetSubscriber}
          onBack={() => {
            setDmTargetSubscriber(null);
            navigatePostOnboarding('hub');
          }}
        />
      );
    }

    return (
      <CommunityChannelView
        user={user}
        profile={profile}
        isAdmin={isAdmin}
        channelConfig={channelConfig}
        stories={channelStories}
        onDeleteStory={handleDeleteStory}
        onMessageSubscriber={(sub) => {
          setDmTargetSubscriber(sub);
          navigatePostOnboarding('ownerChat');
        }}
        onViewCertificate={() => setOnboardingStatus('verification')}
        onSignOut={handleSignOut}
        onBack={() => navigatePostOnboarding('hub')}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col lg:flex-row overflow-hidden bg-[#F0F4F8] dark:bg-[#0E1621] text-[#102A43] dark:text-[#F5F7FA]">
      {/* Hidden gallery file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePickPhoto(e)}
        className="hidden"
      />

      {/* Desktop / Mobile Channel Sidebar */}
      <div
        className={`${
          mobileShowList ? 'flex' : 'hidden'
        } lg:flex flex-col w-full lg:w-[310px] xl:w-[330px] h-full shrink-0 pb-14 lg:pb-0`}
      >
        <Sidebar
          profile={profile}
          channels={channels}
          activeChannelId={activeChannelId}
          viewMode={viewMode}
          searchQuery={searchQuery}
          savedCount={bookmarks.length}
          memberCount={members.length}
          isDark={isDark}
          onSelectChannel={handleSelectChannel}
          onChangeView={(v) => {
            setViewMode(v);
            setMobileShowList(false);
          }}
          onSearchChange={setSearchQuery}
          onOpenNewChannel={() => setShowNewChannel(true)}
          onOpenMembers={() => setShowMembers(true)}
          onOpenProfile={() => setShowEditProfile(true)}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onSignOut={() => void handleSignOut()}
          onSeedStarter={() => void handleSeedStarterChannels()}
          seeding={seeding}
        />
      </div>

      {/* Main Content Stage */}
      <main
        className={`${
          mobileShowList ? 'hidden' : 'flex'
        } lg:flex flex-col flex-1 min-w-0 h-full pb-14 lg:pb-0`}
      >
        {viewMode === 'photos' ? (
          <PhotoFeedView
            photos={photoFeed}
            channels={channels}
            loading={loadingPhotoFeed}
            bookmarkedMessageIds={bookmarkedMessageIds}
            userReactions={userReactions}
            onReact={(m, emoji) => void handleReact(m, emoji)}
            onOpenComments={(m) => setCommentsMessage(m)}
            onToggleBookmark={(m) => void handleToggleBookmark(m)}
            onOpenChannel={handleSelectChannel}
            onOpenLightbox={(m) =>
              m.imageData &&
              setLightbox({
                src: m.imageData,
                title: m.imageTitle || m.text || 'Shared Photo',
                senderName: m.senderName,
              })
            }
          />
        ) : viewMode === 'saved' ? (
          <SavedPhotosView
            bookmarks={bookmarks}
            onRemove={(bm) => void handleRemoveBookmark(bm)}
            onOpenChannel={handleSelectChannel}
            onOpenLightbox={(bm) =>
              setLightbox({
                src: bm.imageData,
                title: bm.imageTitle || 'Saved Photo',
                senderName: bm.senderName,
              })
            }
          />
        ) : !activeChannel ? (
          <div className="flex-1 flex items-center justify-center p-6 chat-canvas-bg">
            <div className="max-w-md w-full rounded-2xl bg-white/95 dark:bg-[#17212B]/95 border border-slate-200 dark:border-[#223244] p-7 text-center space-y-4">
              <span className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </span>
              <h1 className="text-xl font-semibold">Welcome to qxInfo.net</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                ট্রেডিং কমিউনিটির জন্য ডিফল্ট চ্যানেলগুলো চালু করে সবার সাথে একসাথে মার্কেট আলোচনা ও ফটো শেয়ার শুরু করুন।
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
                <button
                  type="button"
                  onClick={() => void handleSeedStarterChannels()}
                  disabled={seeding}
                  className="px-4 py-2.5 rounded-xl bg-[#2B5278] hover:bg-[#35638F] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
                >
                  {seeding ? 'Setting up...' : 'Create Starter Channels'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewChannel(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#242F3D] hover:bg-slate-200 dark:hover:bg-[#2E3C4E] text-sm font-medium cursor-pointer"
                >
                  New Channel
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* Chat Channel Header */}
            <header className="px-3 sm:px-5 h-16 bg-white dark:bg-[#17212B] border-b border-slate-200 dark:border-[#0B121B] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowList(true)}
                  aria-label="Back to channels"
                  className="lg:hidden w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-semibold truncate flex items-center gap-1.5">
                    {activeChannel.channelType === 'announcements' && (
                      <Megaphone className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    {(activeChannel.channelType === 'photos' || activeChannel.channelType === 'videos') && (
                      <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />
                    )}
                    <span className="truncate">{activeChannel.title}</span>
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    <span className="tabular-nums">{members.length}</span> members ·{' '}
                    <span className="tabular-nums">{activeChannel.messageCount}</span> messages
                    {activeChannel.description ? ` · ${activeChannel.description}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPinnedOnly((prev) => !prev)}
                  title={showPinnedOnly ? 'Show all messages' : 'Show pinned only'}
                  aria-label={showPinnedOnly ? 'Show all messages' : 'Show pinned only'}
                  className={`h-9 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    showPinnedOnly
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C]'
                  }`}
                >
                  <Pin className="w-4 h-4" />
                  <span className="hidden sm:inline">Pinned</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('photos')}
                  title="Open photo gallery"
                  className="h-9 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">Photos</span>
                </button>

                {(isAdmin || activeChannel.createdBy === user.uid) &&
                  (confirmDeleteChannel ? (
                    <div className="flex items-center gap-1 pl-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteActiveChannel()}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChannel(false)}
                        className="h-8 px-2 rounded-lg bg-slate-200 dark:bg-[#242F3D] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChannel(true)}
                      title="Delete channel"
                      aria-label="Delete channel"
                      className="w-9 h-9 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ))}
              </div>
            </header>

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto thin-scroll chat-canvas-bg px-3 sm:px-6 py-4">
              <div className="max-w-4xl mx-auto space-y-3">
                {loadingMessages ? (
                  <div className="space-y-3 py-4">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className={`h-16 rounded-2xl bg-white/70 dark:bg-[#17212B]/70 animate-pulse ${
                          i % 2 === 0 ? 'w-3/5' : 'w-2/5 ml-auto'
                        }`}
                      />
                    ))}
                  </div>
                ) : visibleMessages.length === 0 ? (
                  <div className="py-16 flex justify-center">
                    <div className="max-w-sm rounded-2xl bg-white/90 dark:bg-[#17212B]/90 border border-slate-200/80 dark:border-[#223244] px-6 py-5 text-center space-y-1.5">
                      <p className="text-sm font-semibold">
                        {showPinnedOnly ? 'No pinned messages yet' : 'No messages yet'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {showPinnedOnly
                          ? 'Admins or channel creators can pin important messages here.'
                          : 'মার্কেট নিয়ে একটি মেসেজ লিখুন অথবা গ্যালারি থেকে টাইটেলসহ চার্ট / ফটো পোস্ট করুন।'}
                      </p>
                    </div>
                  </div>
                ) : (
                  visibleMessages.map((msg, idx) => {
                    const prev = visibleMessages[idx - 1];
                    const showDivider = !prev || getDateKey(prev.createdAt) !== getDateKey(msg.createdAt);
                    const isOwn = msg.senderId === user.uid;
                    const canPin = isAdmin || activeChannel.createdBy === user.uid;
                    const canDelete = isAdmin || isOwn;

                    return (
                      <div key={msg.id} className="space-y-3">
                        {showDivider && (
                          <div className="flex justify-center py-1">
                            <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-white/85 dark:bg-[#17212B]/85 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/5">
                              {formatDateDivider(msg.createdAt)}
                            </span>
                          </div>
                        )}
                        <MessageBubble
                          message={msg}
                          isOwn={isOwn}
                          canPin={canPin}
                          canDelete={canDelete}
                          isBookmarked={bookmarkedMessageIds.has(msg.id)}
                          userReaction={userReactions[msg.id] ?? null}
                          onReply={(m) => setReplyTo(m)}
                          onReact={(m, emoji) => void handleReact(m, emoji)}
                          onOpenComments={(m) => setCommentsMessage(m)}
                          onToggleBookmark={(m) => void handleToggleBookmark(m)}
                          onTogglePin={(m) => void handleTogglePin(m)}
                          onDelete={(m) => void handleDeleteMessage(m)}
                          onOpenLightbox={(m) =>
                            m.imageData &&
                            setLightbox({
                              src: m.imageData,
                              title: m.imageTitle || m.text || 'Shared Photo',
                              senderName: m.senderName,
                            })
                          }
                        />
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Composer: Gallery Photo Picker + Title + Message */}
            <div className="bg-white dark:bg-[#17212B] border-t border-slate-200 dark:border-[#0B121B] px-3 sm:px-5 py-3 shrink-0">
              <div className="max-w-4xl mx-auto space-y-2">
                {replyTo && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#202B36] text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-sky-600 dark:text-sky-400">
                        Replying to {replyTo.senderName}
                      </span>
                      <p className="truncate text-slate-500 dark:text-slate-300">
                        {replyTo.imageTitle || replyTo.text || 'Shared photo'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      aria-label="Cancel reply"
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {photoError && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs">
                    <span>{photoError}</span>
                    <button
                      type="button"
                      onClick={() => setPhotoError(null)}
                      className="cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {processingPhoto && (
                  <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#202B36] text-xs text-slate-600 dark:text-slate-300">
                    Preparing photo from gallery...
                  </div>
                )}

                {selectedPhoto && canPostInActiveChannel && (
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#202B36] flex items-start gap-3">
                    <img
                      src={selectedPhoto.dataUrl}
                      alt="Selected preview"
                      className="w-16 h-16 rounded-lg object-cover shrink-0 bg-slate-900"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="text"
                        value={photoTitleInput}
                        maxLength={BLUEPRINT_LIMITS.IMAGE_TITLE_MAX}
                        onChange={(e) => setPhotoTitleInput(e.target.value)}
                        placeholder="ফটোর টাইটেল লিখুন (যেমন: EUR/USD Setup)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#17212B] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Ready to post · {formatFileSize(selectedPhoto.approxBytes)} ({selectedPhoto.width}×{selectedPhoto.height})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedPhoto}
                      aria-label="Remove selected photo"
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-[#2B3847] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {canPostInActiveChannel ? (
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={processingPhoto}
                      title="Pick photo from gallery"
                      aria-label="Pick photo from gallery"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                        selectedPhoto
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-[#242F3D] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#2E3C4E]'
                      }`}
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>

                    <input
                      type="text"
                      value={draftText}
                      maxLength={BLUEPRINT_LIMITS.MESSAGE_TEXT_MAX}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder={
                        selectedPhoto
                          ? 'Optional note or caption...'
                          : 'Write a trade note or pick a photo...'
                      }
                      className="flex-1 h-10 px-4 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                    />

                    <button
                      type="submit"
                      disabled={sending || processingPhoto || (!draftText.trim() && !selectedPhoto)}
                      aria-label="Send message"
                      className="h-10 px-4 rounded-xl bg-[#2B5278] hover:bg-[#35638F] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">{selectedPhoto ? 'Post' : 'Send'}</span>
                    </button>
                  </form>
                ) : (
                  <div className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
                    Only admins or the channel creator can post in this announcement channel.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-[#17212B]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#0B121B] grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => {
            setViewMode('chat');
            setMobileShowList(true);
          }}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium gap-0.5 cursor-pointer ${
            viewMode === 'chat' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Chats
        </button>
        <button
          type="button"
          onClick={() => {
            setViewMode('photos');
            setMobileShowList(false);
          }}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium gap-0.5 cursor-pointer ${
            viewMode === 'photos' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          Photos
        </button>
        <button
          type="button"
          onClick={() => {
            setViewMode('saved');
            setMobileShowList(false);
          }}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium gap-0.5 cursor-pointer ${
            viewMode === 'saved' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          Saved
        </button>
        <button
          type="button"
          onClick={() => setShowMembers(true)}
          className="flex flex-col items-center justify-center h-full text-[11px] font-medium gap-0.5 text-slate-500 dark:text-slate-400 cursor-pointer"
        >
          <Users className="w-4 h-4" />
          Members
        </button>
      </nav>

      {/* Lightweight toast */}
      {noticeText && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#102A43] dark:bg-sky-600 text-white text-xs font-medium shadow-lg">
          {noticeText}
        </div>
      )}

      {/* Drawers & Modals */}
      <CommentsDrawer
        message={commentsMessage}
        profile={profile}
        isAdmin={isAdmin}
        onClose={() => setCommentsMessage(null)}
      />

      <PhotoLightbox
        src={lightbox?.src ?? null}
        title={lightbox?.title}
        senderName={lightbox?.senderName}
        onClose={() => setLightbox(null)}
      />

      {showNewChannel && (
        <CreateChannelModal
          onClose={() => setShowNewChannel(false)}
          onCreate={handleCreateChannel}
        />
      )}

      {showEditProfile && profile && (
        <EditProfileModal
          profile={profile}
          onClose={() => setShowEditProfile(false)}
          onSave={handleSaveProfile}
        />
      )}

      {showMembers && (
        <MembersModal
          members={members}
          currentUserId={user.uid}
          onClose={() => setShowMembers(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QxInfoApp />
    </ErrorBoundary>
  );
}
