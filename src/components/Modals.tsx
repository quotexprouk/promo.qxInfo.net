import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  type ChannelIconKey,
  type ChannelType,
  type MemberProfile,
} from '../types';
import { Avatar } from './Avatar';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#17212B] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#232E3C] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

interface CreateChannelModalProps {
  onClose: () => void;
  onCreate: (input: {
    title: string;
    description: string;
    channelType: ChannelType;
    iconKey: ChannelIconKey;
  }) => Promise<void>;
}

export function CreateChannelModal({ onClose, onCreate }: CreateChannelModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [channelType, setChannelType] = useState<ChannelType>('chat');
  const [iconKey, setIconKey] = useState<ChannelIconKey>('general');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreate({ title: title.trim(), description: description.trim(), channelType, iconKey });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="New Channel" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="ch-title">
            Channel Name
          </label>
          <input
            id="ch-title"
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.CHANNEL_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Price Action, Swing Setups"
            className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="ch-desc">
            Description
          </label>
          <textarea
            id="ch-desc"
            rows={2}
            maxLength={BLUEPRINT_LIMITS.CHANNEL_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What trading topics or setups belong here?"
            className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60 resize-none"
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">Channel Type</span>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'chat', label: 'Group Chat' },
              { id: 'photos', label: 'Photo Gallery' },
              { id: 'announcements', label: 'Notice' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setChannelType(opt.id);
                  if (opt.id === 'photos') setIconKey('videos');
                  if (opt.id === 'announcements') setIconKey('news');
                }}
                className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  channelType === opt.id
                    ? 'bg-[#2B5278] text-white border-[#2B5278]'
                    : 'bg-slate-50 dark:bg-[#242F3D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">Icon Theme</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['general', 'videos', 'music', 'gaming', 'tech', 'news'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setIconKey(key)}
                className={`py-1.5 px-2 rounded-lg text-xs capitalize border transition-colors cursor-pointer ${
                  iconKey === key
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 dark:bg-[#242F3D] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="px-4 py-2 rounded-lg bg-[#2B5278] hover:bg-[#35638F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Creating...' : 'Create Channel'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface EditProfileModalProps {
  profile: MemberProfile;
  onClose: () => void;
  onSave: (input: { displayName: string; handle: string; bio: string }) => Promise<void>;
}

export function EditProfileModal({ profile, onClose, onSave }: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await onSave({ displayName: displayName.trim(), handle: handle.trim(), bio: bio.trim() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Edit Profile" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3">
          <Avatar name={displayName || profile.displayName} photoURL={profile.photoURL} size="lg" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{displayName || profile.displayName}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Public community identity (no email shown)</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="prof-name">
            Display Name
          </label>
          <input
            id="prof-name"
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="prof-handle">
            Username (letters, numbers, underscore)
          </label>
          <input
            id="prof-handle"
            type="text"
            required
            minLength={BLUEPRINT_LIMITS.HANDLE_MIN}
            maxLength={BLUEPRINT_LIMITS.HANDLE_MAX}
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/60"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="prof-bio">
            Bio
          </label>
          <textarea
            id="prof-bio"
            rows={2}
            maxLength={BLUEPRINT_LIMITS.BIO_MAX}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your trading style or focus..."
            className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#242F3D] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/60 resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#232E3C] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !displayName.trim()}
            className="px-4 py-2 rounded-lg bg-[#2B5278] hover:bg-[#35638F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface MembersModalProps {
  members: MemberProfile[];
  currentUserId: string;
  onClose: () => void;
}

export function MembersModal({ members, currentUserId, onClose }: MembersModalProps) {
  return (
    <ModalShell title={`Community Members (${members.length})`} onClose={onClose}>
      <div className="max-h-[380px] overflow-y-auto thin-scroll divide-y divide-slate-100 dark:divide-slate-800">
        {members.length === 0 ? (
          <p className="py-8 text-sm text-center text-slate-500">No members found yet.</p>
        ) : (
          members.map((m) => (
            <div key={m.uid} className="py-3 flex items-center gap-3">
              <Avatar name={m.displayName} photoURL={m.photoURL} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">
                  {m.displayName}
                  {m.uid === currentUserId ? ' (You)' : ''}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  @{m.handle}
                  {m.bio ? ` · ${m.bio}` : ''}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </ModalShell>
  );
}
