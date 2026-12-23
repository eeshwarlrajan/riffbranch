# RiffBranch Firestore Security Specification

## 1. Data Invariants
- A user's private email (`users/{userId}/private/account`) can only be read or written by that verified account owner.
- A band workspace (`bands/{bandId}`) can only be read by its owner or active members listed in `bands/{bandId}/members/{uid}`.
- No user can list all bands or enumerate invite codes (`bandInvites`).
- A user can only join a band as `'member'` if they supply the exact active `inviteCode` matching both `bandInvites/{inviteCode}` and `bands/{bandId}`.
- A user can only list a band in `users/{userId}/memberships/{bandId}` atomically alongside a valid `bands/{bandId}/members/{userId}` document.
- Only active band members can read, create, update, or delete songs (`bands/{bandId}/songs/{songId}`) and read presence (`bands/{bandId}/presence`).
- A user can only write or delete their own presence entry (`bands/{bandId}/presence/{uid}`).
- Membership revocation immediately blocks all reads and writes to the band's songs, members list, and presence.
- All timestamps (`createdAt`, `updatedAt`, `joinedAt`, `lastSeenAt`) must equal `request.time`.
- All IDs must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars) and invite codes must match `^[A-Z0-9]+$` (6..20 chars).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unverified email write**: Signed-in user with `email_verified: false` attempts to create `users/{uid}` -> DENIED.
2. **Cross-user PII read**: User B attempts `get` on `users/{userA}/private/account` -> DENIED.
3. **Shadow field on user profile**: User A creates `users/{userA}` with extra `isAdmin: true` -> DENIED.
4. **Cross-band song read**: Non-member User C attempts `get` or `list` on `bands/{bandA}/songs` -> DENIED.
5. **Invite code spoofing**: User C attempts to create `bands/{bandA}/members/{userC}` with `inviteCode: "FAKE99"` -> DENIED.
6. **Self-promoted owner**: User C attempts to join `bands/{bandA}/members/{userC}` with `role: "owner"` -> DENIED.
7. **Orphaned membership index**: User C creates `users/{userC}/memberships/{bandA}` without matching member doc -> DENIED.
8. **Invite enumeration**: User C runs `list` on `bandInvites` -> DENIED.
9. **Spoofed editor UID**: Member B updates `bands/{bandA}/songs/{song1}` with `lastEditedBy: userA` -> DENIED.
10. **Immutable field overwrite**: Member B updates song `createdAt` or `bandId` -> DENIED.
11. **Oversized versions array / invalid BPM**: Member B updates song with `bpm: 999` or empty `versions: []` -> DENIED.
12. **Client-forged timestamp**: Member B writes `updatedAt` in the past instead of `serverTimestamp()` -> DENIED.
