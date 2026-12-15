# Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **Workspace Ownership**: A `/workspaces/{workspaceId}` document belongs strictly to a single verified authenticated user (`ownerId == request.auth.uid`), and `workspaceId` must match `^[a-zA-Z0-9_\-]+$` (at most 128 chars).
2. **Master Gate Sync**: A `/workspaces/{workspaceId}/reports/{reportId}` document cannot exist or be read/written unless its parent workspace `/workspaces/{workspaceId}` exists and has `ownerId == request.auth.uid`.
3. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` can never change after document creation.
4. **Server-Enforced Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Bounded Types & Arrays**: All strings have strict `.size()` limits, `highlights.size() <= 5`, `sparklineViewership.size() <= 14`, `sparklineShare.size() <= 14`, `rows.size() <= 12`, and `channels` has exact allowed keys `['own', 'channelB', 'channelC', 'channelD', 'channelE']`.
6. **Verified Auth Mandate**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: `PERMISSION_DENIED`)

1. **Unauthenticated Read**: Read `/workspaces/user1/reports/14_Dec` without `request.auth`.
2. **Unverified Email Write**: Create `/workspaces/user1` with `email_verified: false`.
3. **Identity Spoofing**: Create `/workspaces/user1` with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **Cross-Tenant List Scraping**: List `/workspaces` or `/workspaces/victim_uid/reports` as `"attacker_uid"`.
5. **Path ID Poisoning**: Create `/workspaces/a...200chars` or `/workspaces/bad$id/reports/doc1`.
6. **Shadow Field Injection**: Create `/workspaces/user1` with extra ghost field `isAdmin: true`.
7. **Shadow Update Injection**: Update `/workspaces/user1` trying to mutate `ownerId` or `createdAt`.
8. **Client Timestamp Forgery**: Create `/workspaces/user1/reports/14_Dec` with client-forged `createdAt` instead of `request.time`.
9. **Orphaned Subcollection Write**: Create `/workspaces/missing_ws/reports/14_Dec` where parent workspace does not exist.
10. **Array Exhaustion (Denial of Wallet)**: Write `highlights` array with 50 items or `rows` array with 100 items.
11. **Oversized String Exhaustion**: Write `filename` with a 5,000-character string.
12. **Type Poisoning**: Update `channels` with a string instead of a map, or `viewershipMillions` with a string.
