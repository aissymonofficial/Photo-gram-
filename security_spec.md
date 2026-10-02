# Security Specification: AiS SYMON Photo Social Platform

## 1. Data Invariants
1. A post cannot be created or modified by a user other than its author.
2. Normal users cannot elevate `isVerified`, `hasGoldCrown`, `role`, or `accountStatus` in their user profile.
3. Mandatory Admin Follows (`isMandatoryAdminFollow: true`) cannot be deleted/unfollowed by standard users.
4. Call signaling records are ephemeral and only accessible by caller and receiver. No media or recordings are stored.
5. PII and private chat messages are accessible only to authorized participants.

## 2. The Dirty Dozen Payloads (Simulated Attack Scenarios)
1. **Self-Verification Attack**: Standard user attempts `update` setting `isVerified: true` -> **REJECTED**.
2. **Gold Crown Injection**: Standard user sets `hasGoldCrown: true` -> **REJECTED**.
3. **Role Escalation**: Standard user updates `role: "admin"` -> **REJECTED**.
4. **Mandatory Follow Break**: Standard user deletes a `follows` document with `isMandatoryAdminFollow: true` -> **REJECTED**.
5. **Impersonated Post**: User A sends a post create with `authorId: User B` -> **REJECTED**.
6. **Ghost Like Injection**: User A adds a like under User B's `userId` -> **REJECTED**.
7. **Comment Deletion Spoof**: User A deletes a comment created by User B without admin permissions -> **REJECTED**.
8. **Private Message Snoop**: User C lists messages in a conversation where they are not in `participants` -> **REJECTED**.
9. **Admin Settings Tampering**: Non-admin user writes to `/platformSettings/config` -> **REJECTED**.
10. **Report Tampering**: Regular user attempts to delete or resolve a report in `/reports` -> **REJECTED**.
11. **Verification Auto-Approve**: User directly creates an approved verification in `/verificationRequests` -> **REJECTED**.
12. **Call Interception**: User C queries active WebRTC signaling document `/calls/{callId}` for User A & User B -> **REJECTED**.
