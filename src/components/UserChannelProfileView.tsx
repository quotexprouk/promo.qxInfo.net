import { useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileBadge2,
  LogOut,
  MoreHorizontal,
  QrCode,
  Search,
  Users,
} from 'lucide-react';
import { DEFAULT_CHANNEL_LOGO_SRC, type ChannelConfig, type ChannelStory } from '../types';

interface UserChannelProfileViewProps {
  channelConfig: ChannelConfig;
  stories: ChannelStory[];
  subscriberCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onSearchChannel: () => void;
  onOpenStories: () => void;
  onViewCertificate: () => void;
  onSignOut: () => Promise<void>;
}

export function UserChannelProfileView({
  channelConfig,
  stories,
  subscriberCount,
  isMuted,
  onToggleMute,
  onBack,
  onSearchChannel,
  onOpenStories,
  onViewCertificate,
  onSignOut,
}: UserChannelProfileViewProps) {
  const [showShareModal, setShowShareModal] = useState(false);
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const channelTitle = channelConfig.title || 'qxInfo.net';
  const shareUrl = channelConfig.shareLink || 'https://t.me/qxinfo_net';
  const hasStories = channelConfig.storiesEnabled && stories.length > 0;
  const subscriberLabel = `${subscriberCount} ${
    subscriberCount === 1 ? 'subscriber' : 'subscribers'
  }`;

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      flashToast('Link copied');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      flashToast('Copy failed');
    }
  };

  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-black text-white flex flex-col overflow-hidden">
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-1.5 rounded-full bg-[#2C2C2E] border border-white/10 text-xs font-medium text-white shadow-xl pointer-events-none">
          {toast}
        </div>
      )}

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-[460px] mx-auto px-4 pt-4 pb-10 space-y-5">
          {/* Top Bar — Back button on left */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to channel"
              className="w-10 h-10 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          {/* Channel Avatar + Name + Subscriber Count */}
          <div className="flex flex-col items-center text-center pt-1 pb-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (hasStories) onOpenStories();
              }}
              aria-label={hasStories ? 'View channel story' : channelTitle}
              className={`rounded-full p-[3px] transition-transform ${
                hasStories
                  ? 'bg-gradient-to-tr from-[#0A84FF] via-[#5AC8FA] to-[#30D158] cursor-pointer active:scale-95'
                  : 'bg-transparent cursor-default'
              }`}
            >
              <img
                src={channelConfig.photoData || DEFAULT_CHANNEL_LOGO_SRC}
                alt={channelTitle}
                className="w-[92px] h-[92px] rounded-full object-cover border-2 border-black"
              />
            </button>

            <div className="space-y-0.5">
              <h1 className="text-[24px] font-bold tracking-tight text-white leading-tight">
                {channelTitle}
              </h1>
              <p className="text-[14px] text-[#8E8E93] tabular-nums">{subscriberLabel}</p>
            </div>
          </div>

          {/* 3 Action Buttons Row — Exact match to uploaded user screenshot */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleMute();
                flashToast(isMuted ? 'Notifications unmuted' : 'Notifications muted');
              }}
              className="h-[64px] rounded-2xl bg-[#1C1C1E] hover:bg-[#2C2C2E] active:scale-[0.98] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer"
            >
              {isMuted ? (
                <BellOff className="w-5 h-5 text-[#0A84FF]" />
              ) : (
                <Bell className="w-5 h-5 text-[#0A84FF]" />
              )}
              <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                {isMuted ? 'unmute' : 'mute'}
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
              onClick={() => setShowMoreModal(true)}
              className="h-[64px] rounded-2xl bg-[#1C1C1E] hover:bg-[#2C2C2E] active:scale-[0.98] flex flex-col items-center justify-center gap-1 transition-all cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5 text-[#0A84FF]" />
              <span className="text-[11px] font-medium text-[#0A84FF] whitespace-nowrap">
                more
              </span>
            </button>
          </div>

          {/* Share Link Card — Exact match to uploaded user screenshot */}
          <div className="rounded-2xl bg-[#1C1C1E] px-4 py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <p className="text-[12px] text-[#8E8E93] leading-tight">share link</p>
              <p className="text-[16px] text-[#0A84FF] truncate mt-0.5">{shareUrl}</p>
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
        </div>
      </div>

      {/* Share Link Modal */}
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
            <h3 className="text-base font-semibold">Share {channelTitle}</h3>
            <p className="text-sm text-[#0A84FF] break-all">{shareUrl}</p>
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

      {/* More Options Sheet */}
      {showMoreModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Channel options"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowMoreModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#1C1C1E] border border-white/10 p-5 space-y-4"
          >
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#8E8E93] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                About {channelTitle}
              </p>
              <p className="text-xs text-white/80 leading-relaxed">
                {channelConfig.description}
              </p>
            </div>

            <div className="rounded-xl bg-black/40 overflow-hidden divide-y divide-white/[0.08]">
              <a
                href={channelConfig.startTradingUrl || 'https://market-qxinfo-trade.onrender.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full px-4 py-3 flex items-center justify-between text-sm text-white hover:bg-white/5"
              >
                <span>Start Trading</span>
                <ExternalLink className="w-4 h-4 text-[#0A84FF]" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setShowMoreModal(false);
                  onViewCertificate();
                }}
                className="w-full px-4 py-3 flex items-center gap-2.5 text-sm text-white hover:bg-white/5 cursor-pointer"
              >
                <FileBadge2 className="w-4 h-4 text-[#0A84FF]" />
                <span>View Verified Certificate</span>
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full px-4 py-3 flex items-center gap-2.5 text-sm text-rose-400 hover:bg-white/5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowMoreModal(false)}
              className="w-full h-9 rounded-xl text-xs font-medium text-[#8E8E93] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
