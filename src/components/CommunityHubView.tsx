import { useEffect, useState, type FormEvent } from 'react';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  Bell,
  BellOff,
  ChevronRight,
  FileBadge2,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  START_TRADING_URL,
  TRADING_COMMUNITY_URL,
  type ChannelConfig,
  type MemberProfile,
} from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface CommunityHubViewProps {
  user: User;
  profile: MemberProfile | null;
  isAdmin: boolean;
  channelConfig?: ChannelConfig;
  onOpenCommunity: () => void;
  onOpenOwnerChat: () => void;
  onOpenCertificates?: () => void;
  onViewCertificate: () => void;
  onSignOut: () => Promise<void>;
  onProfileUpdated?: (displayName: string, bio: string) => void;
}

const CHANNEL_MUTE_KEY = 'qxinfo_channel_muted';

export function CommunityHubView({
  user,
  profile,
  isAdmin,
  channelConfig,
  onOpenCommunity,
  onOpenOwnerChat,
  onOpenCertificates,
  onViewCertificate,
  onSignOut,
  onProfileUpdated,
}: CommunityHubViewProps) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user.displayName || 'Member',
  );
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHANNEL_MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const startTradingHref = channelConfig?.startTradingUrl || START_TRADING_URL;
  const communityFooterHref = channelConfig?.tradingCommunityUrl || TRADING_COMMUNITY_URL;
  const brandTitle = channelConfig?.title || 'qxInfo.net';
  const chatEnabled = isAdmin || (channelConfig?.ownerChatEnabled ?? true);

  useEffect(() => {
    setDisplayName(profile?.displayName || user.displayName || 'Member');
    setBio(profile?.bio || '');
  }, [profile?.displayName, profile?.bio, user.displayName]);

  // Single lightweight read on mount to show unread reply badge for members
  useEffect(() => {
    if (isAdmin) return;
    let active = true;
    const loadUnread = async () => {
      try {
        const snap = await getDoc(doc(db, 'ownerChats', user.uid));
        if (active && snap.exists()) {
          const data = snap.data() as { unreadForUser?: number };
          setUnreadCount(typeof data.unreadForUser === 'number' ? data.unreadForUser : 0);
        }
      } catch {
        // Ignore if thread does not exist yet or rules pending
      }
    };
    void loadUnread();
    return () => {
      active = false;
    };
  }, [user.uid, isAdmin]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    try {
      localStorage.setItem(CHANNEL_MUTE_KEY, next ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const nextName = clampText(displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    const nextBio = clampText(bio, BLUEPRINT_LIMITS.BIO_MAX);
    if (!nextName) return;

    setSaving(true);
    setSettingsMsg(null);
    try {
      await updateDoc(doc(db, 'members', user.uid), {
        displayName: nextName,
        bio: nextBio,
        updatedAt: serverTimestamp(),
      });
      onProfileUpdated?.(nextName, nextBio);
      setSettingsMsg('Account updated');
      window.setTimeout(() => setSettingsMsg(null), 2200);
    } catch {
      setSettingsMsg('Could not save changes');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#0C0E12] text-[#F1F3F5] flex flex-col">
      {/* Top Centered Header: Settings (left) — qxInfo.net (center) — Sign out (right) */}
      <header className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-3 shrink-0">
        <div className="grid grid-cols-[44px_1fr_auto] items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSettingsMsg(null);
              setShowSettingsModal(true);
            }}
            aria-label="Account settings"
            title="Account Settings"
            className="w-10 h-10 rounded-full bg-[#161A22] hover:bg-[#1E232E] border border-white/[0.08] flex items-center justify-center text-[#C9D1DC] hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>

          <h1 className="text-center text-2xl sm:text-[28px] font-bold tracking-tight text-white truncate px-2">
            {brandTitle}
          </h1>

          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label="Sign out"
            title="Sign out"
            className="h-10 px-3 rounded-full bg-[#161A22] hover:bg-[#2A1A1D] border border-white/[0.08] inline-flex items-center gap-1.5 text-xs font-medium text-[#C9D1DC] hover:text-rose-300 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Main Section — 3 distinct list-by-list buttons pushed comfortably below the header */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-8">
        <nav aria-label="Primary actions" className="flex flex-col gap-3">
          {/* 1. qxInfo.net Community */}
          <button
            type="button"
            onClick={onOpenCommunity}
            className="w-full min-h-[64px] px-4 py-3 rounded-2xl bg-[#14171E] hover:bg-[#1B1F28] active:bg-[#212632] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#0A84FF]/15 text-[#4DA3FF] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#F1F3F5] truncate">
                {brandTitle} Community
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
          </button>

          {/* 2. Chat Owner */}
          <button
            type="button"
            disabled={!chatEnabled}
            onClick={onOpenOwnerChat}
            className={`w-full min-h-[64px] px-4 py-3 rounded-2xl bg-[#14171E] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors ${
              chatEnabled
                ? 'hover:bg-[#1B1F28] active:bg-[#212632] cursor-pointer'
                : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#34C759]/15 text-[#4CD96E] flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#F1F3F5] truncate">
                Chat Owner
              </span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && chatEnabled && (
                <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold inline-flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-[#6B7280]" />
            </span>
          </button>

          {/* 3. Start Trading */}
          <a
            href={startTradingHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[64px] px-4 py-3 rounded-2xl bg-[#14171E] hover:bg-[#1B1F28] active:bg-[#212632] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors"
          >
            <span className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FF9F0A]/15 text-[#FFB340] flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </span>
              <span className="text-[15px] font-semibold text-[#F1F3F5] truncate">
                Start Trading
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
          </a>

          {/* 4. Admin-Only Verified Certificates List */}
          {isAdmin && onOpenCertificates && (
            <button
              type="button"
              onClick={onOpenCertificates}
              className="w-full min-h-[64px] px-4 py-3 rounded-2xl bg-[#14171E] hover:bg-[#1B1F28] active:bg-[#212632] border border-white/[0.08] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#5E5CE6]/15 text-[#8E8CFF] flex items-center justify-center shrink-0">
                  <FileBadge2 className="w-5 h-5" />
                </span>
                <span className="text-[15px] font-semibold text-[#F1F3F5] truncate">
                  Verified Certificates
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
            </button>
          )}
        </nav>
      </main>

      {/* Exact same footer links from the login page */}
      <footer className="w-full max-w-6xl mx-auto px-5 sm:px-8 lg:px-14 flex items-center justify-between text-xs pb-8 pt-2 shrink-0">
        <a
          href={startTradingHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-blue-400 hover:text-blue-300 underline-offset-4 hover:underline transition-colors"
        >
          {brandTitle}
        </a>
        <a
          href={communityFooterHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-blue-400 hover:text-blue-300 underline-offset-4 hover:underline transition-colors"
        >
          Trading Community
        </a>
      </footer>

      {/* Account Settings Modal (opened from top-left gear button) */}
      {showSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Account Settings"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#151820] border border-white/10 p-5 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Account Settings</h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                aria-label="Close settings"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#8E98A8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* User summary */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-black/35 border border-white/[0.07]">
              <Avatar
                name={profile?.displayName || user.displayName || 'Member'}
                photoURL={profile?.photoURL || user.photoURL || ''}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold text-white truncate">
                    {profile?.displayName || user.displayName || 'Member'}
                  </p>
                  {isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-[#34C759] shrink-0" />}
                </div>
                <p className="text-xs text-[#8E98A8] truncate">{user.email}</p>
                <p className="text-[11px] text-[#0A84FF]">
                  {isAdmin ? 'Administrator' : 'Member'}
                </p>
              </div>
            </div>

            {/* Edit profile info */}
            <form onSubmit={(e) => void handleSaveAccount(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-[#9AA4B2]">Display Name</label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-black/45 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[#9AA4B2]">Bio</label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.BIO_MAX}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Optional short bio"
                  className="w-full h-10 px-3 rounded-xl bg-black/45 border border-white/10 text-sm text-white placeholder:text-[#5B6472] focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-xs text-[#8E98A8]">{settingsMsg ?? ''}</span>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>

            {/* Quick Account Actions */}
            <div className="rounded-xl bg-black/35 border border-white/[0.07] overflow-hidden divide-y divide-white/[0.07]">
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-white hover:bg-white/5 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  {isMuted ? (
                    <BellOff className="w-4 h-4 text-[#9AA4B2]" />
                  ) : (
                    <Bell className="w-4 h-4 text-[#9AA4B2]" />
                  )}
                  Channel Notifications
                </span>
                <span className={isMuted ? 'text-amber-300' : 'text-[#34C759]'}>
                  {isMuted ? 'Muted' : 'On'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  onViewCertificate();
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-white hover:bg-white/5 cursor-pointer"
              >
                <FileBadge2 className="w-4 h-4 text-[#0A84FF]" />
                View Verified Certificate
              </button>

              <PWAInstallButton />

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-rose-400 hover:bg-white/5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
