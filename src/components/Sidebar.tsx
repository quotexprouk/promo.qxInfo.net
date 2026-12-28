import {
  Search,
  Plus,
  Users,
  Sun,
  Moon,
  LogOut,
  MessageSquare,
  Image as ImageIcon,
  Bookmark,
  Megaphone,
  Music,
  Gamepad2,
  Cpu,
  Newspaper,
  Settings,
} from 'lucide-react';
import type { Channel, ChannelIconKey, MemberProfile, ViewMode } from '../types';
import { formatListTime } from '../utils/formatters';
import { Avatar } from './Avatar';

interface SidebarProps {
  profile: MemberProfile | null;
  channels: Channel[];
  activeChannelId: string | null;
  viewMode: ViewMode;
  searchQuery: string;
  savedCount: number;
  memberCount: number;
  isDark: boolean;
  onSelectChannel: (channelId: string) => void;
  onChangeView: (view: ViewMode) => void;
  onSearchChange: (q: string) => void;
  onOpenNewChannel: () => void;
  onOpenMembers: () => void;
  onOpenProfile: () => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onSeedStarter: () => void;
  seeding: boolean;
}

function ChannelIcon({ iconKey }: { iconKey: ChannelIconKey }) {
  if (iconKey === 'general') {
    return (
      <img
        src="/src/assets/images/channel_general_1798471816566.jpg"
        alt="General chat"
        referrerPolicy="no-referrer"
        className="w-11 h-11 rounded-full object-cover shrink-0 bg-slate-800"
      />
    );
  }
  if (iconKey === 'videos') {
    return (
      <img
        src="/src/assets/images/channel_videos_1798471815679.jpg"
        alt="Video reels"
        referrerPolicy="no-referrer"
        className="w-11 h-11 rounded-full object-cover shrink-0 bg-slate-800"
      />
    );
  }
  const map: Record<Exclude<ChannelIconKey, 'general' | 'videos'>, { icon: typeof MessageSquare; bg: string }> = {
    music: { icon: Music, bg: 'bg-indigo-600' },
    gaming: { icon: Gamepad2, bg: 'bg-teal-600' },
    tech: { icon: Cpu, bg: 'bg-sky-600' },
    news: { icon: Newspaper, bg: 'bg-amber-600' },
  };
  const entry = map[iconKey] ?? map.tech;
  const IconComp = entry.icon;
  return (
    <div className={`w-11 h-11 rounded-full ${entry.bg} text-white flex items-center justify-center shrink-0`}>
      <IconComp className="w-5 h-5" />
    </div>
  );
}

export function Sidebar({
  profile,
  channels,
  activeChannelId,
  viewMode,
  searchQuery,
  savedCount,
  memberCount,
  isDark,
  onSelectChannel,
  onChangeView,
  onSearchChange,
  onOpenNewChannel,
  onOpenMembers,
  onOpenProfile,
  onToggleTheme,
  onSignOut,
  onSeedStarter,
  seeding,
}: SidebarProps) {
  const filtered = channels.filter((ch) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      ch.title.toLowerCase().includes(q) ||
      ch.description.toLowerCase().includes(q) ||
      ch.lastMessageText.toLowerCase().includes(q)
    );
  });

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#17212B] border-r border-slate-200 dark:border-[#0B121B]">
      {/* Brand & Quick Actions */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <span className="text-lg font-bold tracking-tight text-[#102A43] dark:text-white whitespace-nowrap shrink-0">
          qxInfo.net
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenMembers}
            title="Community members"
            aria-label="Community members"
            className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span className="tabular-nums">{memberCount}</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewChannel}
            title="Create channel"
            aria-label="Create channel"
            className="w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pb-3 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search trading channels..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm text-[#102A43] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
          />
        </div>
      </div>

      {/* Mode segmented switcher */}
      <div className="px-3 pb-3 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E1621]">
          <button
            type="button"
            onClick={() => onChangeView('chat')}
            className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'chat'
                ? 'bg-white dark:bg-[#2B5278] text-[#102A43] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#102A43] dark:hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Chats
          </button>
          <button
            type="button"
            onClick={() => onChangeView('photos')}
            className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'photos'
                ? 'bg-white dark:bg-[#2B5278] text-[#102A43] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#102A43] dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Photos
          </button>
          <button
            type="button"
            onClick={() => onChangeView('saved')}
            className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'saved'
                ? 'bg-white dark:bg-[#2B5278] text-[#102A43] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#102A43] dark:hover:text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Saved
            {savedCount > 0 && <span className="tabular-nums opacity-80">{savedCount}</span>}
          </button>
        </div>
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto thin-scroll px-2 pb-3 space-y-0.5">
        {channels.length === 0 ? (
          <div className="p-4 text-center space-y-3 mt-4">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No channels yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              ট্রেডিং কমিউনিটির ডিফল্ট চ্যানেলগুলো (Trading Adda, Chart Gallery, Market Updates) এক ক্লিকে চালু করুন।
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onSeedStarter}
                disabled={seeding}
                className="w-full py-2.5 px-3 rounded-xl bg-[#2B5278] hover:bg-[#35638F] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Setting up...' : 'Create Starter Channels'}
              </button>
              <button
                type="button"
                onClick={onOpenNewChannel}
                className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] hover:bg-slate-200 dark:hover:bg-[#2D3B4D] text-xs font-medium transition-colors cursor-pointer"
              >
                Create Custom Channel
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <p className="p-4 text-xs text-center text-slate-500 dark:text-slate-400">
            No channels match &ldquo;{searchQuery}&rdquo;
          </p>
        ) : (
          filtered.map((ch) => {
            const isActive = viewMode === 'chat' && ch.id === activeChannelId;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectChannel(ch.id)}
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer min-h-[64px] ${
                  isActive
                    ? 'bg-[#2B5278] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-[#202B36] text-[#102A43] dark:text-slate-100'
                }`}
              >
                <ChannelIcon iconKey={ch.iconKey} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate flex items-center gap-1.5">
                      {ch.channelType === 'announcements' && (
                        <Megaphone className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      )}
                      {(ch.channelType === 'photos' || ch.channelType === 'videos') && (
                        <ImageIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      )}
                      <span className="truncate">{ch.title}</span>
                    </span>
                    <span
                      className={`text-[11px] tabular-nums whitespace-nowrap shrink-0 ${
                        isActive ? 'text-sky-100/90' : 'text-slate-400'
                      }`}
                    >
                      {formatListTime(ch.lastMessageAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        isActive ? 'text-sky-100/85' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {ch.lastMessageText
                        ? `${ch.lastMessageSender ? `${ch.lastMessageSender}: ` : ''}${ch.lastMessageText}`
                        : ch.description || 'Start the conversation'}
                    </p>
                    {ch.messageCount > 0 && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          isActive ? 'text-sky-100' : 'text-slate-400'
                        }`}
                      >
                        {ch.messageCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Profile Strip */}
      <div className="px-3 py-3 border-t border-slate-200 dark:border-[#0B121B] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-lg p-1 -m-1 hover:bg-slate-100 dark:hover:bg-[#202B36] transition-colors cursor-pointer"
        >
          <Avatar
            name={profile?.displayName || 'Member'}
            photoURL={profile?.photoURL}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{profile?.displayName || 'Loading...'}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              @{profile?.handle || 'member'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit profile"
            aria-label="Edit profile"
            className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
