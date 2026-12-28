import type { Timestamp } from 'firebase/firestore';

export type ChannelType = 'chat' | 'photos' | 'videos' | 'announcements';
export type ChannelIconKey = 'general' | 'videos' | 'music' | 'gaming' | 'tech' | 'news';
export type VideoPlatform = 'none' | 'youtube' | 'mp4' | 'gdrive' | 'vimeo' | 'tiktok' | 'link';
export type ReactionEmoji = 'heart' | 'fire' | 'laugh' | 'clap';
export type ViewMode = 'chat' | 'photos' | 'saved';

export interface MemberProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoURL: string;
  bio: string;
  visibility: 'community';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Channel {
  id: string;
  title: string;
  description: string;
  channelType: ChannelType;
  visibility: 'community';
  iconKey: ChannelIconKey;
  createdBy: string;
  lastMessageText: string;
  lastMessageSender: string;
  lastMessageAt: Timestamp | null;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Message {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderPhoto: string;
  text: string;
  videoUrl: string;
  videoPlatform: VideoPlatform;
  videoTitle: string;
  imageData?: string;
  imageTitle?: string;
  replyToId: string;
  replyToSender: string;
  replyToPreview: string;
  isPinned: boolean;
  reactionCount: number;
  commentCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Reaction {
  id: string;
  userId: string;
  channelId: string;
  messageId: string;
  emoji: ReactionEmoji;
  createdAt: Timestamp | null;
}

export interface Comment {
  id: string;
  channelId: string;
  messageId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAt: Timestamp | null;
}

export interface VideoBookmark {
  id: string;
  ownerId: string;
  channelId: string;
  messageId: string;
  videoUrl: string;
  videoPlatform: Exclude<VideoPlatform, 'none'>;
  videoTitle: string;
  senderName: string;
  createdAt: Timestamp | null;
}

export interface PhotoBookmark {
  id: string;
  ownerId: string;
  channelId: string;
  messageId: string;
  imageData: string;
  imageTitle: string;
  senderName: string;
  createdAt: Timestamp | null;
}

/** Blueprint-synced validation bounds and regex patterns */
export const BLUEPRINT_LIMITS = {
  DISPLAY_NAME_MAX: 60,
  HANDLE_MIN: 2,
  HANDLE_MAX: 32,
  BIO_MAX: 160,
  PHOTO_URL_MAX: 500,
  EMAIL_MAX: 120,
  FIRST_NAME_MAX: 60,
  LAST_NAME_MAX: 60,
  PHONE_MIN: 6,
  PHONE_MAX: 24,
  TELEGRAM_MIN: 3,
  TELEGRAM_MAX: 33,
  CHANNEL_TITLE_MAX: 60,
  CHANNEL_DESC_MAX: 200,
  LAST_MSG_PREVIEW_MAX: 140,
  MESSAGE_TEXT_MAX: 1500,
  VIDEO_URL_MAX: 1000,
  VIDEO_TITLE_MAX: 120,
  IMAGE_DATA_MAX: 420000,
  SIGNATURE_DATA_MAX: 120000,
  IMAGE_TITLE_MAX: 120,
  REPLY_PREVIEW_MAX: 120,
  COMMENT_TEXT_MAX: 500,
} as const;

export interface OnboardingDetails {
  firstName: string;
  lastName: string;
  telegramUsername: string;
  agreementAccepted: boolean;
}

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_PATTERN = /^[a-zA-Z0-9_]+$/;
export const PHONE_PATTERN = /^[0-9+() -]+$/;
export const TELEGRAM_PATTERN = /^@?[a-zA-Z0-9_]{3,32}$/;
export const SIGNATURE_DATA_PATTERN = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const ADMIN_EMAILS = [
  'cr24.7.support@gmail.com',
  'traderytrifat@gmail.com',
  'nonmtg32@gmail.com',
] as const;

export interface OwnerChatThread {
  id: string;
  userId: string;
  userName: string;
  userHandle: string;
  userPhoto: string;
  lastMessageText: string;
  lastMessageSenderRole: 'user' | 'admin';
  lastMessageAt: Timestamp | null;
  unreadForAdmin: number;
  unreadForUser: number;
  messageCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface OwnerChatMessage {
  id: string;
  chatUserId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  text: string;
  imageData?: string;
  createdAt: Timestamp | null;
}

export interface ChannelConfig {
  title: string;
  description: string;
  photoData: string;
  shareLink: string;
  startTradingUrl: string;
  tradingCommunityUrl: string;
  allowReactions: boolean;
  ownerChatEnabled: boolean;
  storiesEnabled: boolean;
  channelPaused: boolean;
  pauseNotice: string;
  updatedAt: Timestamp | null;
}

export interface ChannelStory {
  id: string;
  imageData: string;
  caption: string;
  createdBy: string;
  createdByName: string;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
}

export interface AdminEmailRecord {
  id: string;
  email: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export const ADMIN_EMAIL = 'traderytrifat@gmail.com';
export const COMMUNITY_CHANNEL_ID = 'qxinfo-community';
export const START_TRADING_URL = 'https://market-qxinfo-trade.onrender.com';
export const TRADING_COMMUNITY_URL = 'https://t.me/traderrifatFx';
export const CHANNEL_MESSAGE_LINK = 'https://t.me/Trader_rifat_132';
export const DEFAULT_SHARE_LINK = 'https://t.me/qxinfo_net';
export const DEFAULT_CHANNEL_LOGO_SRC = '/assets/qxinfo-logo.png';

export const DEFAULT_CHANNEL_CONFIG: ChannelConfig = {
  title: 'qxInfo.net',
  description:
    'সফটওয়্যার আপডেট, সার্ভিস নিউজ ও ট্রেডিং টিউটোরিয়াল সরাসরি আমাদের অ্যাডমিন পোর্টাল থেকে এই চ্যানেলে শেয়ার করা হয়। এখানে শুধু অ্যাডমিনরাই পোস্ট করতে পারবেন।',
  photoData: '',
  shareLink: DEFAULT_SHARE_LINK,
  startTradingUrl: START_TRADING_URL,
  tradingCommunityUrl: TRADING_COMMUNITY_URL,
  allowReactions: true,
  ownerChatEnabled: true,
  storiesEnabled: true,
  channelPaused: false,
  pauseNotice: 'Channel updates are temporarily paused.',
  updatedAt: null,
};

export function normalizeAdminEmailDocId(email: string): string {
  return email.trim().toLowerCase();
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export function clampText(value: string, maxLen: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function sanitizeHandle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, BLUEPRINT_LIMITS.HANDLE_MAX);
  return cleaned.length >= BLUEPRINT_LIMITS.HANDLE_MIN ? cleaned : `member_${Math.floor(100 + Math.random() * 899)}`;
}

export function sanitizePhotoUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.length <= BLUEPRINT_LIMITS.PHOTO_URL_MAX && /^https?:\/\/.+/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const cleaned = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, 64);
}
