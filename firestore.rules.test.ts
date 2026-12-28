/**
 * AddaGram Security Spec Test Matrix
 * Executable payload definitions corresponding to security_spec.md "Dirty Dozen".
 * Run against Firebase Local Emulator Suite with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string; email: string; email_verified: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Message Create',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    operation: 'create',
    path: 'channels/general/messages/m1',
    payload: {
      channelId: 'general',
      senderId: 'victim_uid',
      senderName: 'Victim',
      senderHandle: 'victim',
      senderPhoto: '',
      text: 'Spoofed message',
      videoUrl: '',
      videoPlatform: 'none',
      videoTitle: '',
      replyToId: '',
      replyToSender: '',
      replyToPreview: '',
      isPinned: false,
      reactionCount: 0,
      commentCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Ghost Shadow Field on Member Profile Create',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    operation: 'create',
    path: 'members/attacker_uid',
    payload: {
      uid: 'attacker_uid',
      displayName: 'Attacker',
      handle: 'attacker',
      photoURL: '',
      bio: '',
      visibility: 'community',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'PII Cross-Read on userPrivate',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    operation: 'get',
    path: 'userPrivate/victim_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Blanket List on userPrivate',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    operation: 'list',
    path: 'userPrivate',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Admin Email Spoof on Channel Delete',
    actor: { uid: 'spoof_uid', email: 'traderytrifat@gmail.com', email_verified: false },
    operation: 'delete',
    path: 'channels/general',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Invalid Document ID Poisoning',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'create',
    path: 'channels/bad$id!symbols',
    payload: { title: 'Bad Channel' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'XSS Video URL Injection',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'create',
    path: 'channels/general/messages/m_xss',
    payload: {
      channelId: 'general',
      senderId: 'user1',
      senderName: 'User One',
      senderHandle: 'user1',
      senderPhoto: '',
      text: '',
      videoUrl: 'javascript:alert(1)',
      videoPlatform: 'link',
      videoTitle: 'Click',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Empty Message Text and Video URL',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'create',
    path: 'channels/general/messages/m_empty',
    payload: {
      channelId: 'general',
      senderId: 'user1',
      text: '',
      videoUrl: '',
      videoPlatform: 'none',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'create',
    path: 'channels/general/messages/m_past',
    payload: {
      channelId: 'general',
      senderId: 'user1',
      text: 'Forged time',
      createdAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Field Tampering on Message Update',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'update',
    path: 'channels/general/messages/m1',
    payload: {
      senderId: 'someone_else',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning on Member Bio Update',
    actor: { uid: 'user1', email: 'user1@example.com', email_verified: true },
    operation: 'update',
    path: 'members/user1',
    payload: {
      bio: 'x'.repeat(500),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Private Bookmark Cross-Delete',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    operation: 'delete',
    path: 'videoBookmarks/victim_bookmark',
    expected: 'PERMISSION_DENIED',
  },
];
