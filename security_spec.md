# AddaGram Firestore Security Spec

## 1. Data Invariants

1. **Identity Integrity**: Every document carrying an owner/author/sender UID (`uid`, `createdBy`, `senderId`, `userId`, `authorId`, `ownerId`) must equal `request.auth.uid` on create and remain immutable on update.
2. **Verified Users Only**: All client writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: User email addresses are stored exclusively in `/userPrivate/{userId}`, readable and writable only by the matching owner (`request.auth.uid == userId`). Public profiles in `/members/{userId}` contain zero PII.
4. **Master Gate & Existence**: Messages cannot exist without an existing parent `/channels/{channelId}`. Reactions and comments cannot exist without an existing parent message.
5. **Bounded Payloads & Safe URLs**: Every string has strict length bounds, IDs match `^[a-zA-Z0-9_\-]+$`, and non-empty `videoUrl` values must start with `http://` or `https://`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update. `createdAt` is immutable.
7. **Scoped Queries**: Every `allow list` validates `resource.data` directly (e.g., `visibility == 'community'`, `channelId == channelId`, or `ownerId == request.auth.uid`).
8. **Atomicity Guarantee**: Creating a reaction or comment checks atomic counter alignment on the parent message via `getAfter(...)`, and deleting reverses the counter.
9. **Admin RBAC**: Admin access checks `request.auth.token.email_verified == true && (request.auth.token.email == 'traderytrifat@gmail.com' || exists(/databases/$(database)/documents/admins/$(request.auth.uid)))`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing (Message)**: Create `/channels/general/messages/m1` with `senderId: "victim_uid"` while authenticated as `"attacker_uid"`. Expected: `PERMISSION_DENIED`.
2. **Ghost / Shadow Field (Member Profile)**: Create `/members/attacker` with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **PII Cross-Read**: Get `/userPrivate/victim_uid` while authenticated as `"attacker_uid"`. Expected: `PERMISSION_DENIED`.
4. **PII Blanket List**: List `/userPrivate` while authenticated as any user. Expected: `PERMISSION_DENIED`.
5. **Unverified Admin Email Spoof**: Delete `/channels/general` with `email: "traderytrifat@gmail.com"` and `email_verified: false`. Expected: `PERMISSION_DENIED`.
6. **Invalid Document ID Poisoning**: Create `/channels/bad$id!with*symbols` or >128-char ID. Expected: `PERMISSION_DENIED`.
7. **XSS Video URL Injection**: Create message with `videoUrl: "javascript:alert(1)"`. Expected: `PERMISSION_DENIED`.
8. **Empty Message Payload**: Create message with `text: ""` and `videoUrl: ""`. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create message with `createdAt` set to a past client timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Update `/channels/general/messages/m1` changing `senderId` or `createdAt`. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update `/members/u1` setting `bio` to a 500-char string (exceeds 160). Expected: `PERMISSION_DENIED`.
12. **Private Bookmark Cross-Delete / Cross-List**: List or delete `/videoBookmarks/b1` where `ownerId != request.auth.uid`. Expected: `PERMISSION_DENIED`.
