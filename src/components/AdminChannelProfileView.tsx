import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  AudioLines,
  Bell,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleFadingPlus,
  Copy,
  FileBadge2,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  QrCode,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_EMAILS,
  BLUEPRINT_LIMITS,
  clampText,
  DEFAULT_CHANNEL_LOGO_SRC,
  makeSafeDocId,
  normalizeAdminEmailDocId,
  type AdminEmailRecord,
  type ChannelConfig,
  type ChannelStory,
  type MemberProfile,
} from '../types';
import { compressGalleryImage, type CompressedImageResult } from '../utils/imageCompressor';
import { Avatar } from './Avatar';

interface SubscriberRow extends MemberProfile {
  email?: string;
}

interface AdminChannelProfileViewProps {
  user: User;
  channelConfig: ChannelConfig;
  stories: ChannelStory[];
  subscriberCount: number;
  onBack: () => void;
  onSearchChannel: () => void;
  onOpenStories: () => void;
  onMessageSubscriber: (subscriber: SubscriberRow) => void;
  onViewCertificate: () => void;
  onSignOut: () => Promise<void>;
}

type SubView = 'main' | 'admins' | 'subscribers' | 'settings';

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

function isSafeHttpUrlOrEmpty(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function AdminChannelProfileView({
  user,
  channelConfig,
  stories,
  subscriberCount,
  onBack,
  onSearchChannel,
  onOpenStories,
  onMessageSubscriber,
  onViewCertificate,
  onSignOut,
}: AdminChannelProfileViewProps) {
  const [subView, setSubView] = useState<SubView>('main');
  const [toast, setToast] = useState<string | null>(null);

  // Dynamic admin emails state
  const [dynamicAdmins, setDynamicAdmins] = useState<AdminEmailRecord[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Subscribers state (merged with private emails for admins)
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [loadingSubscribers, setLoadingSubscribers] = useState(false);
  const [subscribersError, setSubscribersError] = useState<string | null>(null);
  const [subscriberSearch, setSubscriberSearch] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Modals: Edit Profile, Add Story, Share Link
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState(channelConfig.title);
  const [editPhoto, setEditPhoto] = useState<string>(channelConfig.photoData);
  const [processingEditPhoto, setProcessingEditPhoto] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const editFileRef = useRef<HTMLInputElement | null>(null);

  const [showStoryModal, setShowStoryModal] = useState(false);
  const [storyPhoto, setStoryPhoto] = useState<CompressedImageResult | null>(null);
  const [storyCaption, setStoryCaption] = useState('');
  const [processingStory, setProcessingStory] = useState(false);
  const [uploadingStory, setUploadingStory] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);
  const storyFileRef = useRef<HTMLInputElement | null>(null);

  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Channel Settings form state
  const [settingsForm, setSettingsForm] = useState<ChannelConfig>(channelConfig);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setEditTitle(channelConfig.title);
    setEditPhoto(channelConfig.photoData);
    setSettingsForm(channelConfig);
  }, [channelConfig]);

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  // Load dynamic admin emails live
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'adminEmails'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminEmailRecord, 'id'>),
        }));
        setDynamicAdmins(list);
      },
      (error) => {
        console.error('Could not load adminEmails', error);
      },
    );
    return unsub;
  }, []);

  // Load subscribers with emails when entering subscribers sub-view
  useEffect(() => {
    if (subView !== 'subscribers') return;
    let active = true;
    setLoadingSubscribers(true);
    setSubscribersError(null);

    const loadAll = async () => {
      try {
        const membersSnap = await getDocs(
          query(
            collection(db, 'members'),
            where('visibility', '==', 'community'),
            limit(150),
          ),
        );

        const emailMap = new Map<string, string>();
        try {
          const privateSnap = await getDocs(query(collection(db, 'userPrivate'), limit(150)));
          privateSnap.docs.forEach((d) => {
            const data = d.data() as { email?: string };
            if (data.email) emailMap.set(d.id, data.email);
          });
        } catch (privateErr) {
          const pCode = (privateErr as { code?: string })?.code;
          if (pCode !== 'permission-denied') {
            console.error('Could not load subscriber emails', privateErr);
          } else if (active) {
            setSubscribersError(
              'Subscriber emails require the latest firestore.rules to be published in Firebase Console.',
            );
          }
        }

        const rows: SubscriberRow[] = membersSnap.docs.map((d) => {
          const m = d.data() as MemberProfile;
          return {
            ...m,
            uid: m.uid || d.id,
            email: emailMap.get(d.id) || '',
          };
        });

        if (active) {
          rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
          setSubscribers(rows);
        }
      } catch (error) {
        if (!active) return;
        const code = (error as { code?: string })?.code;
        if (code === 'permission-denied') {
          setSubscribersError(
            'Could not load subscribers due to Firestore permissions. Please publish the latest firestore.rules in Firebase Console.',
          );
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'members');
      } finally {
        if (active) setLoadingSubscribers(false);
      }
    };

    void loadAll();
    return () => {
      active = false;
    };
  }, [subView]);

  const totalAdminCount = new Set([
    ...ADMIN_EMAILS.map((e) => e.toLowerCase()),
    ...dynamicAdmins.map((a) => a.email.toLowerCase()),
  ]).size;

  const displaySubscriberCount = Math.max(subscriberCount, subscribers.length);
  const subscriberLabel = `${displaySubscriberCount} ${
    displaySubscriberCount === 1 ? 'subscriber' : 'subscribers'
  }`;

  const saveChannelConfig = async (next: ChannelConfig) => {
    const payload = {
      title: clampText(next.title || 'qxInfo.net', BLUEPRINT_LIMITS.CHANNEL_TITLE_MAX),
      description: clampText(next.description, 300),
      photoData: next.photoData || '',
      shareLink: clampText(next.shareLink, 300),
      startTradingUrl: clampText(next.startTradingUrl, 300),
      tradingCommunityUrl: clampText(next.tradingCommunityUrl, 300),
      allowReactions: Boolean(next.allowReactions),
      ownerChatEnabled: Boolean(next.ownerChatEnabled),
      storiesEnabled: Boolean(next.storiesEnabled),
      channelPaused: Boolean(next.channelPaused),
      pauseNotice: clampText(next.pauseNotice, 160),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'channelConfig', 'main'), payload);
  };

  const handleCopyShareLink = async () => {
    const url = channelConfig.shareLink || 'https://t.me/qxinfo_net';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      flashToast('Link copied');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      flashToast('Copy failed');
    }
  };

  // Edit channel name & photo
  const handlePickEditPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingEditPhoto(true);
    try {
      const compressed = await compressGalleryImage(file);
      setEditPhoto(compressed.dataUrl);
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Could not load image');
    } finally {
      setProcessingEditPhoto(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingEdit || processingEditPhoto) return;
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      flashToast('Enter a channel name');
      return;
    }
    setSavingEdit(true);
    try {
      await saveChannelConfig({
        ...channelConfig,
        title: cleanTitle,
        photoData: editPhoto,
      });
      setShowEditModal(false);
      flashToast('Channel updated');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'channelConfig/main');
    } finally {
      setSavingEdit(false);
    }
  };

  // Add Story
  const handlePickStoryPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStoryError(null);
    setProcessingStory(true);
    try {
      const compressed = await compressGalleryImage(file);
      setStoryPhoto(compressed);
    } catch (err) {
      setStoryError(err instanceof Error ? err.message : 'Could not process image.');
      setStoryPhoto(null);
    } finally {
      setProcessingStory(false);
    }
  };

  const handleUploadStory = async (e: FormEvent) => {
    e.preventDefault();
    if (!storyPhoto || uploadingStory) return;
    setUploadingStory(true);
    setStoryError(null);
    const storyId = makeSafeDocId('story');
    try {
      const now = new Date();
      const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      await setDoc(doc(db, 'channelStories', storyId), {
        imageData: storyPhoto.dataUrl,
        caption: clampText(storyCaption, 200),
        createdBy: user.uid,
        createdByName: clampText(channelConfig.title || 'qxInfo.net', 60),
        createdAt: serverTimestamp(),
        expiresAt: expires,
      });
      setStoryPhoto(null);
      setStoryCaption('');
      setShowStoryModal(false);
      flashToast('Story published');
    } catch (error) {
      setStoryError('Could not publish story.');
      handleFirestoreError(error, OperationType.CREATE, `channelStories/${storyId}`);
    } finally {
      setUploadingStory(false);
    }
  };

  // Administrators management
  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeAdminEmailDocId(newAdminEmail);
    if (!EMAIL_RE.test(normalized)) {
      setAdminError('Enter a valid Gmail address.');
      return;
    }
    if ((ADMIN_EMAILS as readonly string[]).includes(normalized)) {
      setAdminError('This email already has core admin access.');
      return;
    }
    setAdminError(null);
    setSavingAdmin(true);
    try {
      await setDoc(doc(db, 'adminEmails', normalized), {
        email: normalized,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setNewAdminEmail('');
      flashToast('Admin access granted');
    } catch (error) {
      setAdminError('Could not add admin.');
      handleFirestoreError(error, OperationType.CREATE, `adminEmails/${normalized}`);
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (record: AdminEmailRecord) => {
    try {
      await deleteDoc(doc(db, 'adminEmails', record.id));
      flashToast('Admin removed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `adminEmails/${record.id}`);
    }
  };

  // Subscribers management
  const handleRemoveSubscriber = async (sub: SubscriberRow) => {
    try {
      await deleteDoc(doc(db, 'members', sub.uid));
      setSubscribers((prev) => prev.filter((item) => item.uid !== sub.uid));
      setConfirmRemoveId(null);
      flashToast('Subscriber removed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `members/${sub.uid}`);
    }
  };

  // Channel settings save
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    if (
      !isSafeHttpUrlOrEmpty(settingsForm.shareLink) ||
      !isSafeHttpUrlOrEmpty(settingsForm.startTradingUrl) ||
      !isSafeHttpUrlOrEmpty(settingsForm.tradingCommunityUrl)
    ) {
      setSettingsError('All links must start with https:// or http://');
      return;
    }
    setSettingsError(null);
    setSavingSettings(true);
    try {
      await saveChannelConfig(settingsForm);
      flashToast('Settings saved');
    } catch (error) {
      setSettingsError('Could not save settings.');
      handleFirestoreError(error, OperationType.WRITE, 'channelConfig/main');
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredSubscribers = subscribers.filter((s) => {
    const q = subscriberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.displayName.toLowerCase().includes(q) ||
      s.handle.toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  });

  const hasStories = channelConfig.storiesEnabled && stories.length > 0;

  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-black text-white flex flex-col overflow-hidden">
      {/* Hidden pickers */}
      <input
        ref={editFileRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePickEditPhoto(e)}
        className="hidden"
      />
      <input
        ref={storyFileRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePickStoryPhoto(e)}
        className="hidden"
      />

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-1.5 rounded-full bg-[#2C2C2E] border border-white/10 text-xs font-medium text-white shadow-xl pointer-events-none">
          {toast}
        </div>
      )}

      {subView === 'main' && (
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-[460px] mx-auto px-4 pt-4 pb-10 space-y-5">
            {/* Top Bar — Exact match to Telegram screenshot */}
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to channel"
                className="w-10 h-10 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStoryError(null);
                    setShowStoryModal(true);
                  }}
                  aria-label="Add story"
                  title="Add Story"
                  className="w-10 h-10 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <CircleFadingPlus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditTitle(channelConfig.title);
                    setEditPhoto(channelConfig.photoData);
                    setShowEditModal(true);
                  }}
                  className="h-10 px-4 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-[15px] font-medium text-white transition-colors cursor-pointer"
                >
                  Edit
                </button>
              </div>
            </div>

            {/* Channel Avatar + Name + Subscriber Count */}
            <div className="flex flex-col items-center text-center pt-1 pb-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (hasStories) {
                    onOpenStories();
                  } else {
                    setEditTitle(channelConfig.title);
                    setEditPhoto(channelConfig.photoData);
                    setShowEditModal(true);
                  }
                }}
                aria-label={hasStories ? 'View channel story' : 'Edit channel photo'}
                className={`rounded-full p-[3px] transition-transform active:scale-95 cursor-pointer ${
                  hasStories
                    ? 'bg-gradient-to-tr from-[#0A84FF] via-[#5AC8FA] to-[#30D158]'
                    : 'bg-transparent'
                }`}
              >
                <img
                  src={channelConfig.photoData || DEFAULT_CHANNEL_LOGO_SRC}
                  alt={channelConfig.title}
                  className="w-[92px] h-[92px] rounded-full object-cover border-2 border-black"
                />
              </button>

              <div className="space-y-0.5">
                <h1 className="text-[24px] font-bold tracking-tight text-white leading-tight">
                  {channelConfig.title}
                </h1>
                <p className="text-[14px] text-[#8E8E93] tabular-nums">{subscriberLabel}</p>
              </div>
            </div>

            {/* 4 Action Buttons Row (live stream, mute, more blocked; search active) */}
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="h-[64px] rounded-2xl bg-[#1C1C1E] flex flex-col items-center justify-center gap-1 opacity-70 cursor-not-allowed"
              >
                <AudioLines className="w-5 h-5 text-[#0A84FF]" />
                <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                  live stream
                </span>
              </button>

              <button
                type="button"
                disabled
                aria-disabled="true"
                className="h-[64px] rounded-2xl bg-[#1C1C1E] flex flex-col items-center justify-center gap-1 opacity-70 cursor-not-allowed"
              >
                <Bell className="w-5 h-5 text-[#0A84FF]" />
                <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                  mute
                </span>
              </button>

              <button
                type="button"
                onClick={onSearchChannel}
                className="h-[64px] rounded-2xl bg-[#1C1C1E] hover:bg-[#2C2C2E] active:scale-[0.98] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer"
              >
                <Search className="w-5 h-5 text-[#0A84FF]" />
                <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                  search
                </span>
              </button>

              <button
                type="button"
                disabled
                aria-disabled="true"
                className="h-[64px] rounded-2xl bg-[#1C1C1E] flex flex-col items-center justify-center gap-1 opacity-70 cursor-not-allowed"
              >
                <MoreHorizontal className="w-5 h-5 text-[#0A84FF]" />
                <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                  more
                </span>
              </button>
            </div>

            {/* Share Link Card */}
            <div className="rounded-2xl bg-[#1C1C1E] px-4 py-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <p className="text-[12px] text-[#8E8E93] leading-tight">share link</p>
                <p className="text-[16px] text-[#0A84FF] truncate mt-0.5">
                  {channelConfig.shareLink || 'https://t.me/qxinfo_net'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                aria-label="Open share link details"
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#0A84FF] shrink-0 cursor-pointer"
              >
                <QrCode className="w-5 h-5" />
              </button>
            </div>

            {/* Grouped Settings Card — Administrators, Subscribers, Channel Settings */}
            <div className="rounded-2xl bg-[#1C1C1E] overflow-hidden divide-y divide-white/[0.08]">
              <button
                type="button"
                onClick={() => setSubView('admins')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#2C2C2E] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#34C759] flex items-center justify-center text-white shrink-0">
                    <Shield className="w-4 h-4 fill-white/25" />
                  </span>
                  <span className="text-[16px] text-white truncate">Administrators</span>
                </span>
                <span className="flex items-center gap-1.5 text-[#8E8E93] shrink-0">
                  <span className="text-[15px] tabular-nums">{totalAdminCount}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubView('subscribers')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#2C2C2E] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#0A84FF] flex items-center justify-center text-white shrink-0">
                    <Users className="w-4 h-4" />
                  </span>
                  <span className="text-[16px] text-white truncate">Subscribers</span>
                </span>
                <span className="flex items-center gap-1.5 text-[#8E8E93] shrink-0">
                  <span className="text-[15px] tabular-nums">{displaySubscriberCount}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubView('settings')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#2C2C2E] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#FF9F0A] flex items-center justify-center text-white shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </span>
                  <span className="text-[16px] text-white truncate">Channel Settings</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#8E8E93] shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-VIEW: ADMINISTRATORS ── */}
      {subView === 'admins' && (
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-[540px] mx-auto px-4 pt-4 pb-10 space-y-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubView('main')}
                aria-label="Back"
                className="w-9 h-9 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-semibold">Administrators</h2>
            </div>

            <form
              onSubmit={(e) => void handleAddAdmin(e)}
              className="rounded-2xl bg-[#1C1C1E] p-4 space-y-3"
            >
              <label className="block text-xs font-medium text-[#8E8E93]">
                Add Admin by Gmail
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white placeholder:text-[#636366] focus:outline-none focus:border-[#0A84FF]"
                />
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="h-10 px-4 rounded-xl bg-[#0A84FF] hover:bg-blue-500 text-sm font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {adminError && (
                <p role="alert" className="text-xs text-rose-400">
                  {adminError}
                </p>
              )}
              <p className="text-[11px] text-[#8E8E93] leading-relaxed">
                Added Gmail accounts receive full admin access: posting broadcasts, stories, editing channel details, managing subscribers, and replying in Chat Owner.
              </p>
            </form>

            <div className="rounded-2xl bg-[#1C1C1E] overflow-hidden divide-y divide-white/[0.08]">
              {ADMIN_EMAILS.map((email) => (
                <div
                  key={email}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{email}</p>
                    <p className="text-[11px] text-[#34C759]">Core Owner</p>
                  </div>
                </div>
              ))}
              {dynamicAdmins.map((rec) => (
                <div
                  key={rec.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{rec.email}</p>
                    <p className="text-[11px] text-[#0A84FF]">Admin</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveAdmin(rec)}
                    aria-label={`Remove admin ${rec.email}`}
                    className="w-8 h-8 rounded-full hover:bg-rose-500/20 text-[#8E8E93] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-VIEW: SUBSCRIBERS ── */}
      {subView === 'subscribers' && (
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-[560px] mx-auto px-4 pt-4 pb-10 space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubView('main')}
                aria-label="Back"
                className="w-9 h-9 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold leading-tight">Subscribers</h2>
                <p className="text-[11px] text-[#8E8E93] tabular-nums">{subscriberLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3.5 h-10 rounded-xl bg-[#1C1C1E]">
              <Search className="w-4 h-4 text-[#8E8E93] shrink-0" />
              <input
                type="text"
                value={subscriberSearch}
                onChange={(e) => setSubscriberSearch(e.target.value)}
                placeholder="Search by name or Gmail..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#636366] focus:outline-none"
              />
            </div>

            {subscribersError && (
              <p
                role="alert"
                className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5 leading-relaxed"
              >
                {subscribersError}
              </p>
            )}

            <div className="rounded-2xl bg-[#1C1C1E] overflow-hidden divide-y divide-white/[0.08]">
              {loadingSubscribers ? (
                <p className="text-xs text-[#8E8E93] text-center py-8">Loading subscribers...</p>
              ) : filteredSubscribers.length === 0 ? (
                <p className="text-xs text-[#8E8E93] text-center py-8">No subscribers found.</p>
              ) : (
                filteredSubscribers.map((sub) => (
                  <div
                    key={sub.uid}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Avatar name={sub.displayName} photoURL={sub.photoURL} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {sub.displayName}
                        </p>
                        <p className="text-xs text-[#8E8E93] truncate">
                          {sub.email || `@${sub.handle}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {sub.uid !== user.uid && (
                        <button
                          type="button"
                          onClick={() => onMessageSubscriber(sub)}
                          aria-label={`Message ${sub.displayName}`}
                          title="Send private message"
                          className="h-8 px-2.5 rounded-lg bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 text-[#0A84FF] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Message</span>
                        </button>
                      )}

                      {sub.uid !== user.uid &&
                        (confirmRemoveId === sub.uid ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleRemoveSubscriber(sub)}
                              className="h-8 px-2.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="h-8 px-2 rounded-lg bg-white/10 text-white/80 text-xs cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(sub.uid)}
                            aria-label={`Remove ${sub.displayName}`}
                            title="Remove subscriber"
                            className="w-8 h-8 rounded-lg hover:bg-rose-500/20 text-[#8E8E93] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-VIEW: CHANNEL SETTINGS ── */}
      {subView === 'settings' && (
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="w-full max-w-[560px] mx-auto px-4 pt-4 pb-10 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSubView('main')}
                  aria-label="Back"
                  className="w-9 h-9 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-semibold">Channel Settings</h2>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="h-9 px-4 rounded-full bg-[#0A84FF] hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {savingSettings ? 'Saving...' : 'Save'}
              </button>
            </div>

            {settingsError && (
              <p role="alert" className="text-xs text-rose-400 px-1">
                {settingsError}
              </p>
            )}

            <div className="rounded-2xl bg-[#1C1C1E] p-4 space-y-3">
              <p className="text-xs font-medium text-[#8E8E93]">Channel Bio &amp; Links</p>
              <div className="space-y-1">
                <label className="text-xs text-[#AEAEB2]">Description</label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={settingsForm.description}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF] resize-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#AEAEB2]">Channel Share Link</label>
                <input
                  type="url"
                  maxLength={300}
                  value={settingsForm.shareLink}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, shareLink: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#AEAEB2]">Start Trading Redirect URL</label>
                <input
                  type="url"
                  maxLength={300}
                  value={settingsForm.startTradingUrl}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, startTradingUrl: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#AEAEB2]">Trading Community Footer Link</label>
                <input
                  type="url"
                  maxLength={300}
                  value={settingsForm.tradingCommunityUrl}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      tradingCommunityUrl: e.target.value,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF]"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#1C1C1E] overflow-hidden divide-y divide-white/[0.08]">
              {(
                [
                  {
                    key: 'allowReactions',
                    label: 'Allow Post Reactions',
                    desc: 'Let subscribers react to broadcasts',
                  },
                  {
                    key: 'storiesEnabled',
                    label: 'Enable Channel Stories',
                    desc: 'Show story ring on channel avatar',
                  },
                  {
                    key: 'ownerChatEnabled',
                    label: 'Enable Chat Owner',
                    desc: 'Allow members to send direct messages',
                  },
                  {
                    key: 'channelPaused',
                    label: 'Maintenance Notice',
                    desc: 'Display pause banner to subscribers',
                  },
                ] as const
              ).map((item) => {
                const enabled = settingsForm[item.key];
                return (
                  <div
                    key={item.key}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">{item.label}</p>
                      <p className="text-[11px] text-[#8E8E93]">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() =>
                        setSettingsForm((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                      }
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        enabled ? 'bg-[#34C759]' : 'bg-[#3A3A3C]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {settingsForm.channelPaused && (
              <div className="rounded-2xl bg-[#1C1C1E] p-4 space-y-1.5">
                <label className="text-xs text-[#AEAEB2]">Maintenance Notice Text</label>
                <input
                  type="text"
                  maxLength={160}
                  value={settingsForm.pauseNotice}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, pauseNotice: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF]"
                />
              </div>
            )}

            <div className="rounded-2xl bg-[#1C1C1E] overflow-hidden divide-y divide-white/[0.08]">
              <button
                type="button"
                onClick={onViewCertificate}
                className="w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-white hover:bg-[#2C2C2E] cursor-pointer"
              >
                <FileBadge2 className="w-4 h-4 text-[#0A84FF]" />
                View Verified Certificate
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full px-4 py-3 flex items-center gap-3 text-sm font-medium text-rose-400 hover:bg-[#2C2C2E] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: EDIT CHANNEL NAME & PHOTO ── */}
      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit channel"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowEditModal(false)}
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#1C1C1E] border border-white/10 p-5 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Edit Channel</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#8E8E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => editFileRef.current?.click()}
                disabled={processingEditPhoto}
                className="relative rounded-full cursor-pointer group"
              >
                <img
                  src={editPhoto || DEFAULT_CHANNEL_LOGO_SRC}
                  alt="Channel photo preview"
                  className="w-24 h-24 rounded-full object-cover border border-white/15"
                />
                <span className="absolute inset-0 rounded-full bg-black/45 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Camera className="w-6 h-6 text-white" />
                </span>
              </button>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => editFileRef.current?.click()}
                  className="text-[#0A84FF] font-medium cursor-pointer"
                >
                  {processingEditPhoto ? 'Processing...' : 'Change Photo'}
                </button>
                {editPhoto && (
                  <button
                    type="button"
                    onClick={() => setEditPhoto('')}
                    className="text-rose-400 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#8E8E93]">Channel Name</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.CHANNEL_TITLE_MAX}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-[#0A84FF]"
              />
            </div>

            <button
              type="submit"
              disabled={savingEdit || processingEditPhoto}
              className="w-full h-11 rounded-xl bg-[#0A84FF] hover:bg-blue-500 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}

      {/* ── MODAL: ADD STORY ── */}
      {showStoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add story"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowStoryModal(false)}
        >
          <form
            onSubmit={(e) => void handleUploadStory(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#1C1C1E] border border-white/10 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add Channel Story</h3>
              <button
                type="button"
                onClick={() => setShowStoryModal(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#8E8E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {storyPhoto ? (
              <div className="relative rounded-xl overflow-hidden bg-black">
                <img
                  src={storyPhoto.dataUrl}
                  alt="Story preview"
                  className="w-full max-h-64 object-contain mx-auto"
                />
                <button
                  type="button"
                  onClick={() => setStoryPhoto(null)}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => storyFileRef.current?.click()}
                disabled={processingStory}
                className="w-full h-40 rounded-xl border border-dashed border-white/20 hover:border-[#0A84FF] bg-black/40 flex flex-col items-center justify-center gap-2 text-[#8E8E93] hover:text-white transition-colors cursor-pointer"
              >
                <CircleFadingPlus className="w-7 h-7 text-[#0A84FF]" />
                <span className="text-sm font-medium">
                  {processingStory ? 'Processing photo...' : 'Choose Story Photo'}
                </span>
              </button>
            )}

            <input
              type="text"
              maxLength={200}
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value)}
              placeholder="Add caption (optional)"
              className="w-full h-10 px-3 rounded-xl bg-black/50 border border-white/10 text-sm text-white placeholder:text-[#636366] focus:outline-none focus:border-[#0A84FF]"
            />

            {storyError && (
              <p role="alert" className="text-xs text-rose-400">
                {storyError}
              </p>
            )}

            <button
              type="submit"
              disabled={!storyPhoto || uploadingStory || processingStory}
              className="w-full h-11 rounded-xl bg-[#0A84FF] hover:bg-blue-500 text-sm font-semibold text-white cursor-pointer disabled:opacity-45"
            >
              {uploadingStory ? 'Publishing...' : 'Publish Story'}
            </button>
          </form>
        </div>
      )}

      {/* ── MODAL: SHARE LINK ── */}
      {showShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share link"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowShareModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#1C1C1E] border border-white/10 p-5 text-center space-y-4"
          >
            <h3 className="text-base font-semibold">Share {channelConfig.title}</h3>
            <p className="text-sm text-[#0A84FF] break-all">
              {channelConfig.shareLink || 'https://t.me/qxinfo_net'}
            </p>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="w-full h-10 rounded-xl bg-[#0A84FF] hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
