# 💬 Letstalk — Full Build Progress Report
> Generated: Session 8 (highlights, buddy system, reply, viewers fix)
> Supabase Project: `blepgihgzuolvxqcdyqc` · ap-south-1
> Frontend: React 19 + Vite 8 · `C:\Users\dell\Desktop\letstalk`

---

## 🐛 BUGS FIXED

### Bug 1 — "Stuck at Loading / Can't Send Message" (Session 4)
**Root Cause:** `setLoading(false)` never called on error; race condition on new DMs; `sendMessage` silently swallowed errors.
**Fix:** Always call `setLoading(false)`; 80ms mount delay; proper throw from `sendMessage`; send-error banner with click-to-retry.
**Files:** `useChat.js`, `ChatWindow.jsx`, `index.css`

---

### Bug 2 — `42P17: infinite recursion detected in policy for relation "conversation_members"` (Session 5)

**Root Cause:**
All four RLS policies on `conversation_members` (`cm_select`, `cm_insert`, `cm_update`, `cm_delete`) contained subqueries that queried `conversation_members` itself:
```sql
-- Example (the old cm_select):
EXISTS (SELECT 1 FROM conversation_members cm2
         WHERE cm2.conversation_id = conversation_members.conversation_id
           AND cm2.user_id = auth.uid())
```
Postgres evaluates RLS on every table access. When the policy for `conversation_members` reads from `conversation_members`, it must apply the policy again — which reads from `conversation_members` again → **infinite loop**.

This triggered on any operation that joined `conversation_members` (sending messages, loading the chat, joining a group, etc.).

**Fix Applied (migration `fix_conversation_members_rls_recursion`):**

Created two `SECURITY DEFINER` helper functions that query `conversation_members` **bypassing RLS** (they run as the DB owner, not the calling user, so no policy is applied to their internal query):

```sql
-- Runs as DB owner, no RLS applied → no recursion
CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id AND user_id = auth.uid()
  );
$;

CREATE OR REPLACE FUNCTION public.is_conversation_admin(p_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id
      AND user_id = auth.uid() AND role IN ('owner', 'admin')
  );
$;
```

All four `conversation_members` policies were dropped and recreated calling these functions:
```sql
CREATE POLICY cm_select ON conversation_members
  FOR SELECT USING (public.is_conversation_member(conversation_id));
-- (same pattern for INSERT / UPDATE / DELETE)
```

`conversations` and `messages` policies were also updated to use the helpers for consistency.

**Verification:**
- All 4 `conversation_members` policies: ✅ no self-referential subquery
- Both functions: ✅ `SECURITY DEFINER = true`, `STABLE`

### Bug 3 — Can't create groups + calls completely broken (Session 6)

**Group creation root cause:**
`createGroup()` does one batch `INSERT` into `conversation_members` with all rows (owner + members) at once. The `cm_insert` policy allows `user_id = auth.uid() OR is_conversation_admin(conversation_id)`. For member rows (`user_id ≠ auth.uid()`), it calls `is_conversation_admin()` — but the table is **empty at that instant** (the insert hasn't finished yet), so the function returns false and the **entire batch is rejected**.

**Calls root cause (2 issues):**
1. `callpart_select` had the **same `call_participants` self-reference recursion** as `conversation_members` had — `EXISTS (SELECT 1 FROM call_participants cp2 ...)` inside the policy for `call_participants` → infinite loop on any call operation.
2. `callpart_insert` only allowed `user_id = auth.uid()`. But `ChatWindow.startCall()` inserts **two rows**: one for the caller (self ✅) and one for the remote participant (`user_id = otherProfile.id` ❌) → second insert always rejected.
3. Bonus: `calls_update` only allowed the caller to update the call log, but the callee also needs to update it (to set `status=accepted`, `answered_at`, `ended_at`).

**Fixes applied (migration `fix_calls_and_group_creation_rls`):**

| Fix | Change |
|-----|--------|
| Group creation | Updated `cm_insert` to also allow insert when `conversations.owner_id = auth.uid()` (covers the group-creation window before any member rows exist) |
| Calls recursion | New `SECURITY DEFINER` function `is_call_participant(call_id)` — same pattern as before. `callpart_select` now uses it instead of querying itself |
| Calls insert | `callpart_insert` now also allows insert when `call_logs.caller_id = auth.uid()`, so caller can register remote participant row |
| Calls update | `calls_update` and `calls_select` now use `is_call_participant()` so callee can also update/read the call log |

**Verification:** All 12 policies across `conversation_members`, `call_participants`, `call_logs`, `call_signals` confirmed ✅ clean — no self-referential subqueries.

**Files:** DB migration only (no frontend changes needed)

---

### Bug 4 — Can't accept calls + call logs stuck at loading (Session 7)

**Call logs stuck at loading — 2 causes:**
1. `setLoading(false)` never called on error (same pattern as Bug 1)
2. `.or('caller_id.eq.X,call_participants.user_id.eq.X')` — PostgREST does **not** support filtering by a nested relation column inside `.or()`. Query always errored silently, loading never cleared.

**Can't accept calls — 4 causes:**
1. `callType` not included in offer signal payload → receiver always got `callType: 'voice'` (defaulted in `App.jsx`) → video calls never requested camera on the receiving end
2. ICE candidates could arrive via Realtime **before** the callee's `RTCPeerConnection` had its remote description set → `addIceCandidate` called on null/uninitialized PC → connection always failed
3. `handleSignal` for offer called `setCallState('connected')` immediately after sending the answer — but WebRTC wasn't actually connected yet. Then `onconnectionstatechange` might fire `ended` → call appeared to end instantly
4. `handleSignal(data)` not `await`ed inside `handleAccept` → `call_logs.update` ran before WebRTC was ready; also the `accepting` UI state was never managed so the modal still showed Accept/Reject while connecting

**Fixes — frontend only (`useCalls.js`, `CallModal.jsx`):**

| File | Fix |
|------|-----|
| `useCalls.js` — `useCallLogs` | Two-step query: first get participant call IDs, then fetch logs with `.or('caller_id.eq.X,id.in.(…)')`. Wrapped in try/catch with `finally { setLoading(false) }` |
| `useCalls.js` — `useWebRTC.startCall` | Added `callType` and `conversationId` to offer signal payload so receiver gets correct call type |
| `useCalls.js` — `useWebRTC.handleSignal` | Added ICE candidate buffer (`pendingCandidatesRef`). Candidates that arrive before remote description is set are queued and drained once remote desc is ready. Removed premature `setCallState('connected')` — state now set only by `onconnectionstatechange` |
| `CallModal.jsx` — `handleAccept` | Properly `await`s `handleSignal`. Added `accepting` boolean state — hides Accept/Reject buttons and shows spinner while connecting. Updates callee's `call_participants.joined_at`. Fixed `elapsed` capture via `elapsedRef` so ended handler uses latest timer value |

---

### DB Helper Functions (all SECURITY DEFINER)
| Function | Purpose |
|----------|---------|
| `is_conversation_member(uuid)` | Is auth.uid() a member of this conversation? |
| `is_conversation_admin(uuid)` | Is auth.uid() owner/admin of this conversation? |
| `is_call_participant(uuid)` | Is auth.uid() a participant in this call? |
| `is_my_highlight(uuid)` | Does auth.uid() own this highlight? |

### Bug 5 — Highlights: viewers hidden, panels behind viewer, buddy system incomplete (Session 8)
- `hlv_select` only allowed `viewer_id = auth.uid()` — owners could never see who viewed. Fixed with `is_my_highlight()` SECURITY DEFINER helper.
- `Modal` (z-index 1000) rendered behind highlight viewer (z-index 2000). Fixed by moving viewers/likes and replies to **absolute-positioned bottom sheets inside the viewer** — no Modal, no z-index conflict.
- All `.hl-*` CSS classes used in HighlightsBar were missing from `index.css`. Full viewer CSS system added.
- Added visibility selector (Everyone / Buddies only) to highlight creation.
- Added buddy star toggle button in DM chat header.
- Named FKs ensured on `highlight_views` and `highlight_replies` for PostgREST profile joins.

**Files:** `fix_highlight_views_rls_and_helpers` migration + `HighlightsBar.jsx`, `ChatWindow.jsx`, `index.css`

---

## ✅ FULLY COMPLETE — Backend (Supabase)

### Migrations Applied (5 original + 2 fix migrations)
| # | Migration | Status |
|---|-----------|--------|
| 1 | `letstalk_core_schema` | ✅ |
| 2 | `letstalk_rls_policies` | ✅ |
| 3 | `letstalk_functions_triggers` | ✅ |
| 4 | `letstalk_storage_buckets` | ✅ |
| 5 | `fix_rls_policies_v2` | ✅ |
| 6 | `fix_conversation_members_rls_recursion` | ✅ |
| 7 | `fix_calls_and_group_creation_rls` | ✅ |
| 8 | `fix_highlight_views_rls_and_helpers` | ✅ LATEST |

### Tables
`profiles` · `blocks` · `conversations` · `conversation_members` ·
`messages` · `invites` · `call_logs` · `call_participants` · `call_signals` ·
`highlights` · `highlight_views`

### Storage Buckets
| Bucket | Public | Max |
|--------|--------|-----|
| `avatars` | ✅ | 5 MB |
| `chat-media` | ❌ Auth | 100 MB |
| `highlights` | ❌ Auth | 50 MB |

### DB Functions
`handle_new_user` · `update_updated_at` · `update_conversation_last_message` ·
`get_or_create_direct_conversation` · `delete_my_account` · `leave_group` ·
`is_conversation_member` · `is_conversation_admin` — ✅ NEW (SECURITY DEFINER, fixes RLS recursion)

### Realtime Enabled On
`messages` · `conversation_members` · `conversations` · `call_signals` · `call_logs` · `profiles`

---

## ✅ FULLY COMPLETE — Frontend Files

### Core
| File | Description |
|------|-------------|
| `src/main.jsx` | Entry — wraps in `<AuthProvider>` |
| `src/App.jsx` | Root layout — sidebar, main panel, call modal, mobile sidebar toggle, presence hook |
| `src/index.css` | Full dark-theme design system |
| `src/App.css` | `.chat-window-inner` flex helper |

### Lib
| File | Description |
|------|-------------|
| `src/lib/supabase.js` | Supabase client |
| `src/lib/constants.js` | ICE/TURN servers, file limits, edit/delete windows |
| `src/lib/helpers.js` | uploadFile, getPublicUrl, getSignedUrl, formatTime, formatBytes, detectFileType, generateFilePath, getInitials |
| `src/lib/ringtone.js` | ✅ NEW — Web Audio API ringtone (no file needed) |

### Hooks
| File | Description |
|------|-------------|
| `src/hooks/useAuth.jsx` | Auth context — signUp, signIn, signOut, updateProfile, resetPassword, auto-upsert profile |
| `src/hooks/useChat.js` | Conversations (realtime), Messages (realtime + pagination), Members, send/edit/delete/upload, markAsRead |
| `src/hooks/useCalls.js` | WebRTC signaling, call logs, peer connection lifecycle |
| `src/hooks/useHighlights.js` | Fetch grouped, createHighlight (text + file upload), deleteHighlight, markViewed |
| `src/hooks/usePresence.js` | ✅ NEW — is_online heartbeat, visibility/unload offline |
| `src/hooks/useTyping.js` | ✅ NEW — Supabase Presence typing indicators |

### UI Components
| File | Description |
|------|-------------|
| `src/components/ui/Avatar.jsx` | Avatar with initials fallback + online dot |
| `src/components/ui/Button.jsx` | Styled button (primary/ghost/danger, loading) |
| `src/components/ui/Input.jsx` | Labeled input with error state |
| `src/components/ui/Modal.jsx` | Overlay modal (ESC + click-outside) |

### Feature Components
| File | Description |
|------|-------------|
| `src/components/MessageBubble.jsx` | All message types, inline edit, delete, reply, context menu, **image lightbox trigger** |
| `src/components/ImageLightbox.jsx` | ✅ NEW — Full-screen image overlay (ESC to close, scale-in animation) |
| `src/components/FileUploadButton.jsx` | File picker with 100 MB guard |
| `src/components/VoiceRecorder.jsx` | MediaRecorder voice notes with timer, cancel, send |
| `src/components/CallModal.jsx` | Full WebRTC call UI + **ringtone on incoming calls** |
| `src/components/HighlightsBar.jsx` | Story rings, viewer (image+video), **photo/video upload creator** |

### Pages
| File | Description |
|------|-------------|
| `src/pages/AuthPage.jsx` | Login / Register / Forgot password |
| `src/pages/ChatListPage.jsx` | Sidebar: profile mini, highlights, search, DM opener, new group, conv list + **unread dots** |
| `src/pages/ChatWindow.jsx` | Chat header, messages + **pagination**, reply, file, voice, **typing indicator**, **send-error banner**, **retry button** |
| `src/pages/ProfilePage.jsx` | Edit name/bio, avatar upload, stats, delete account |
| `src/pages/CallLogsPage.jsx` | Call history with icons, duration, timestamps |
| `src/pages/GroupManagementPage.jsx` | Edit group info, **group avatar upload**, add/remove members, role management, leave/delete |

### Email Templates
| File | Description |
|------|-------------|
| `supabase/email-templates/confirmation.html` | Account confirmation |
| `supabase/email-templates/reset-password.html` | Password reset |
| `supabase/email-templates/invite.html` | Invite email |
| `supabase/email-templates/change-email.html` | Email change |

---

## ✅ v1 + v2 Feature Summary

| Feature | Status | Session |
|---------|--------|---------|
| Auth (sign up, sign in, forgot password) | ✅ Done | v1 |
| Profile (edit, avatar upload, delete account) | ✅ Done | v1 |
| Direct Messaging (realtime) | ✅ Done | v1 |
| Group Chats (create, manage) | ✅ Done | v1 |
| File/Image/Video sending | ✅ Done | v1 |
| Voice notes | ✅ Done | v1 |
| Message edit + delete (15 min window) | ✅ Done | v1 |
| Message reply | ✅ Done | v1 |
| Block / Unblock users | ✅ Done | v1 |
| WebRTC voice + video calls (1-to-1) | ✅ Done | v1 |
| Call logs | ✅ Done | v1 |
| Highlights (stories) — text | ✅ Done | v1 |
| Invite via email (DB record) | ✅ Done | v1 |
| **Highlight photo/video upload** | ✅ Done | v2 |
| **Online presence heartbeat** | ✅ Done | v2 |
| **Unread message badge dots** | ✅ Done | v2 |
| **Mobile hamburger nav** | ✅ Done | v2 |
| **Message pagination (load more)** | ✅ Done | v2 |
| **Image lightbox (click to enlarge)** | ✅ Done | v2 |
| **Typing indicators** | ✅ Done | v2 |
| **Incoming call ringtone** | ✅ Done | v2 |
| **Group avatar upload** | ✅ Done | v2 |
| **Bug: stuck loading on new DM** | ✅ Fixed | v2 |

---

## ❌ REMAINING — Not Built Yet

### 🔴 High Priority

#### 1. Message Read Receipts ("Seen" indicator)
- No double-tick / "seen" UI on messages
- Need: compare `last_read_at` of other conversation members vs each `message.created_at`
- Show a small "✓✓" or eye icon on the last message the other user has read
- Files to touch: `MessageBubble.jsx`, `useConversationMembers` data passed down from `ChatWindow`

#### 2. Profile View Modal (Other Users)
- Clicking another user's name/avatar in chat shows nothing
- Need: `UserProfileModal.jsx` — avatar, display name, username, bio, mutual groups, DM button
- Files to create: `src/components/UserProfileModal.jsx`
- Files to touch: `MessageBubble.jsx` (click on sender avatar/name)

---

### 🟡 Medium Priority

#### 3. Invite Email Sending (Edge Function)
- Invite records saved to DB but no actual email is sent
- Need: Supabase Edge Function `send-invite` calling Resend or SendGrid
- Files to create: `supabase/functions/send-invite/index.ts`
- Environment variable needed: `RESEND_API_KEY` (or SendGrid)

#### 4. Emoji Picker
- No emoji support in message input
- Recommended: `emoji-mart` (lightweight) or a custom grid
- Files to touch: `ChatWindow.jsx` (add picker button to input bar)

#### 5. Message Search
- No search within a conversation
- Need: full-text search on `messages.content` using PostgreSQL `to_tsvector`
- Files to touch: `ChatWindow.jsx` (search toggle button + results overlay)

#### 6. Notification Settings (Mute per conversation)
- `is_muted` column exists on `conversation_members` — no UI to toggle it
- Files to touch: `ChatWindow.jsx` header (mute button) or `GroupManagementPage`

#### 7. Push Notifications (Web)
- No browser notifications for new messages when tab is in background
- Need: Service Worker + Web Push API + Supabase Edge Function trigger
- Files to create: `public/sw.js`, `supabase/functions/send-push/index.ts`

#### 8. Group Call (Multi-party)
- 1-to-1 calls work; group calls need mesh WebRTC or an SFU
- Current call flow only supports 2 participants
- Recommended: LiveKit or mediasoup for SFU; large scope change

---

### 🟢 Low Priority / Polish

#### 9. Pinned Messages
- No pin feature in group or DM chats
- Need: new `is_pinned` column on `messages` + pin bar in `ChatWindow`

#### 10. Message Reactions (Emoji)
- No reaction system
- Need: new table `message_reactions (message_id, user_id, emoji)`
- Files to create: migration, `MessageBubble.jsx` reaction picker + display

#### 11. Dark/Light Theme Toggle
- App is dark-only
- Need: CSS variable swap + toggle button in sidebar header
- Files to touch: `index.css` (`:root.light` overrides), `ChatListPage.jsx`

#### 12. Export Chat / Data (GDPR)
- No data export
- Could be a simple "Download JSON" of messages, or a PDF export

#### 13. Android Client
- Backend is ready; no Android/React Native code exists

---

## 🔑 Key Reference Info

| Key | Value |
|-----|-------|
| Supabase Project ID | `blepgihgzuolvxqcdyqc` |
| Supabase URL | `https://blepgihgzuolvxqcdyqc.supabase.co` |
| Anon Key | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJsZXBnaWhnenVvbHZ4cWNkeXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3NzI1MjMsImV4cCI6MjA4NTM0ODUyM30.DxLTdt60ij5HcyJerJxzzfSmjWfUfqw_SNNoM6BX93g` |
| TURN Server | `turn:free.expressturn.com:3478` · user: `000000002078630025` · cred: `nPJhmvPRH+eg2sAyjtAWgn/ICUU=` |
| Local path | `C:\Users\dell\Desktop\letstalk` |
| Run dev | `npm run dev` |

---

## 🧰 HOW TO CONTINUE (paste into new session)

```
Project: Letstalk — real-time chat app
Stack: React 19 + Vite 8 + Supabase
Supabase project ID: blepgihgzuolvxqcdyqc (region: ap-south-1)
Frontend path: C:\Users\dell\Desktop\letstalk

Backend schema, RLS, functions, storage, realtime: COMPLETE.
All frontend pages + components for v1 + v2 complete and wired up.
Bug fixed: new DM "stuck at loading" (setLoading race condition + 80ms delay).

See PROGRESS.md for full details on what's done and what's remaining.

REMAINING (priority order):
1. Message read receipts ("seen" / double-tick)
2. User profile modal (click sender avatar → view profile)
3. Invite email Edge Function (Resend/SendGrid)
4. Emoji picker in message input
5. In-conversation message search
6. Mute conversation toggle UI
7. Push notifications (Service Worker)
8. Message reactions
9. Pinned messages
10. Dark/Light theme toggle

Do NOT recreate files that already exist. Scan first, then build.
Use Filesystem tools to write directly to the project.
Use Supabase MCP for any DB changes.
```
