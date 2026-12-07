# Social City — Manual Audit & Engineering Summary

## Fixed Issues & UX Improvements
1. **AuthModal Runtime Crash Fixed (`src/components/auth/AuthModal.tsx`)**:
   - Moved `deviceAccounts` `useState` and `useEffect` above the early `if (!isOpen) return null;` guard so React executes hooks in a consistent order across renders.
2. **Instagram Bottom Navigation & Authentic Reels Icon (`BottomNav.tsx`, `ReelsIcon.tsx`, `Header.tsx`, `ProfileScreen.tsx`)**:
   - Aligned bottom navigation to Instagram's exact 5-tab layout: `Home` → `Search / Explore` → `Create (+)` → `Reels` → `Profile`.
   - Built an authentic SVG Reels clapperboard icon (`ReelsIcon.tsx`) with outline and solid active states, applied in both `BottomNav.tsx` and `ProfileScreen.tsx`.
   - Added a compact Admin Control Crown button (with pending badge) into `Header.tsx` for authorized admins so 1-tap access stays intact without crowding the bottom bar, and added a Back arrow button to `ActivityScreen.tsx`.
3. **Broken Interactive Flows Resolved**:
   - **Caption `@mentions` (`PostCard.tsx`)**: `@username` mentions now resolve to the user's profile via `onViewProfile` (or hashtag/search view if unmatched).
   - **Direct Message Notes (`InboxScreen.tsx`)**: Fixed fallback so tapping a note from an unloaded user opens a conversation with that note's author rather than `otherUsers[0]`.
   - **Explore Category Filter (`ExploreGrid.tsx`)**: Selecting a category with zero matching posts now renders an accurate category empty state with a "Show All (For You)" reset button.
   - **Post Deletion Sync (`PostOptionsMenu.tsx`, `App.tsx`)**: Deleting a post now removes it immediately from state and dismisses `PostDetailModal` if currently open on that post.
   - **Profile Menu & Account Center (`ProfileThreeLineSheet.tsx`, `AccountCenterModal.tsx`, `ProfileScreen.tsx`)**: Wired `onOpenTwoFactor`, interactive Account Center rows, and `DiscoverPeopleModal` profile selection navigation.

---

# Security Summary

- **Media Deletion Access Control (`server.ts`)**: Hardened `POST /api/media/delete` so calls lacking a local `mediaRegistry` entry can no longer delete arbitrary Telegram channel messages by `telegramMessageId`. Requests must match `ownerUid` in `mediaRegistry`, belong to a verified Firestore admin (`adminUsers/{uid}` or `users/{uid}`), or reference media fields owned by the authenticated caller across `users/{uid}`, `posts`, `stories`, or `shopProducts`.
- **Password Reset Flow (`src/context/AuthContext.tsx`)**: Replaced unauthenticated credential overwrite and automatic session switch in `resetPassword` with verified Firebase `sendPasswordResetEmail`.
- **External URL Validation (`src/utils/urlUtils.ts`)**: Added `sanitizeExternalUrl` enforcing `http:` / `https:` protocols and blocking `javascript:`, `data:`, `vbscript:`, and `file:` URIs across user profile websites and community links in `ProfileScreen.tsx`, `ProfileThreeLineSheet.tsx`, and `SettingsScreen.tsx`.
- **Dependency Advisories**: A package audit (`bun audit`) reported upstream transitive advisories in `vite`, `express`, `firebase`, `@google/genai`, and `vite-plugin-pwa`; bot tokens remain strictly server-side in `process.env.TELEGRAM_BOT_TOKEN` and are redacted in all error responses.

## PoC Verification
- **Media Deletion Authorization (`POST /api/media/delete`)**:
  - Unauthenticated requests (`POST /api/media/delete` without `Authorization: Bearer <token>`) return `401`.
  - Authenticated requests targeting a `telegramMessageId` not present in the caller's `mediaRegistry` or Firestore-owned documents (and not admin) return `403`.
- **External URL Sanitization (`sanitizeExternalUrl`)**:
  - `sanitizeExternalUrl('javascript:alert(1)')` → `null`
  - `sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')` → `null`
  - `sanitizeExternalUrl('example.com')` → `'https://example.com/'`
- **Build & Runtime Checks**:
  - Verified TypeScript compilation (`npm run build` / `compile_applet`) and lint (`npm run lint` / `lint_applet`) with zero errors, and tested live HTTP endpoints on `http://localhost:3000`.
