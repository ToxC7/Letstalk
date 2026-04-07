<p align="center">
  <img src="public/favicon.svg" width="72" alt="LetsTalk logo" />
</p>

<h1 align="center">LetsTalk</h1>
<p align="center"><strong>Real-time messaging · Voice & Video Calls · Groups · Highlights</strong></p>

<p align="center">
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" /></a>
  <a href="https://vitejs.dev"><img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" /></a>
  <a href="https://supabase.com"><img src="https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white" /></a>
  <a href="https://webrtc.org"><img src="https://img.shields.io/badge/WebRTC-P2P_Calls-333333" /></a>
  <img src="https://img.shields.io/badge/License-MIT-yellow" />
  <img src="https://img.shields.io/badge/Version-1.0.0-blue" />
</p>

---

## ✨ Features

| Category | What's included |
|---|---|
| **Messaging** | Text, images, video, audio, documents (up to 100 MB), voice notes |
| **Rich UX** | Emoji reactions, message editing & deletion (15-min window), reply threads, read receipts, typing indicators |
| **Calls** | 1-on-1 and group voice + video via WebRTC (STUN + TURN) |
| **Groups** | Create/manage groups, admin roles, group avatar, member list |
| **Highlights** | 24-hour ephemeral story-style highlights per user |
| **Presence** | Real-time online status + last-seen timestamps |
| **Auth** | Email/password sign-up with avatar upload and editable profile |
| **Security** | Row-Level Security on all Supabase tables, `.env`-based secrets |

---

## 🏗️ Tech Stack

```
Frontend   React 19 (with React Compiler)  +  Vite 8
Backend    Supabase  (PostgreSQL · Auth · Realtime · Storage)
Calls      WebRTC  (RTCPeerConnection, getUserMedia)
Signaling  Supabase Postgres Changes (real-time row inserts)
Styling    Vanilla CSS (custom design system, mobile-first)
```

---

## 📂 Project Structure

```
letstalk/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── ui/               # Reusable atoms (Avatar, Modal, Icons)
│   │   ├── CallModal.jsx     # WebRTC call UI (voice + video)
│   │   ├── EmojiPicker.jsx
│   │   ├── FileUploadButton.jsx
│   │   ├── HighlightsBar.jsx # 24-hour stories / highlights
│   │   ├── ImageLightbox.jsx
│   │   ├── MessageBubble.jsx # Chat bubble with reactions + replies
│   │   └── VoiceRecorder.jsx
│   ├── hooks/
│   │   ├── useAuth.jsx       # Supabase auth session
│   │   ├── useCalls.js       # WebRTC peer connection + signaling
│   │   ├── useChat.js        # Messages, reads, reactions, uploads
│   │   ├── useHighlights.js  # Highlights / buddy system
│   │   ├── usePresence.js    # Online status heartbeat
│   │   └── useTyping.js      # Typing indicators via Realtime
│   ├── lib/
│   │   ├── constants.js      # ICE servers, file limits, windows
│   │   ├── helpers.js        # File upload / signed-URL helpers
│   │   ├── ringtone.js       # In-browser ringtone generator
│   │   └── supabase.js       # Supabase client (reads from .env)
│   ├── pages/
│   │   ├── AuthPage.jsx
│   │   ├── CallLogsPage.jsx
│   │   ├── ChatListPage.jsx
│   │   ├── ChatWindow.jsx
│   │   ├── GroupManagementPage.jsx
│   │   └── ProfilePage.jsx
│   ├── App.jsx
│   └── main.jsx
├── supabase/
│   ├── schema.sql            # ← Full DB schema (tables, RLS, functions, storage)
│   └── email-templates/      # Custom Supabase Auth email HTML
├── git/                      # GitHub community files
│   ├── .github/
│   │   └── pull_request_template.md
│   ├── CHANGELOG.md
│   ├── CONTRIBUTING.md
│   ├── LICENSE
│   ├── README.md
│   └── SECURITY.md
├── .env.example              # ← copy to .env and fill in your keys
├── .gitignore
├── package.json
└── vite.config.js
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js ≥ 18
- A free [Supabase](https://supabase.com) project
- (Optional) A TURN server for calls behind strict NAT

### 1 — Clone & install

```bash
git clone https://github.com/ToxC7/letstalk.git
cd letstalk
npm install
```

### 2 — Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in your values:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

VITE_STUN_URL_1=stun:stun.l.google.com:19302
VITE_STUN_URL_2=stun:stun1.l.google.com:19302

VITE_TURN_URL=turn:your-turn-server:3478
VITE_TURN_USERNAME=your-username
VITE_TURN_CREDENTIAL=your-credential
```

### 3 — Set up Supabase

Run `supabase/schema.sql` in your [Supabase SQL Editor](https://supabase.com/dashboard). It creates all tables, indexes, RLS policies, functions, triggers, and storage buckets in one shot.

Then enable **Realtime** in your Supabase dashboard for these tables:

```
messages  ·  message_reads  ·  message_reactions
conversation_members  ·  conversations
call_signals  ·  call_logs  ·  profiles
```

### 4 — Run locally

```bash
npm run dev
```

App runs at `http://localhost:5173`.

### 5 — Build for production

```bash
npm run build
```

Deploy the `dist/` folder to **Vercel**, **Netlify**, or any static host.

---

## 🗄️ Database Schema

The complete schema lives in [`supabase/schema.sql`](supabase/schema.sql).

| Table | Purpose |
|---|---|
| `profiles` | User profile data (username, avatar, online status) |
| `conversations` | Direct and group conversation metadata |
| `conversation_members` | Membership, role, mute, last_read_at |
| `messages` | All chat messages with file/media support |
| `message_reads` | Per-message read receipts |
| `message_reactions` | Emoji reactions |
| `call_logs` | Call history |
| `call_participants` | Who joined each call |
| `call_signals` | WebRTC signaling rows |
| `highlights` | 24-hour user highlight posts |
| `highlight_views` | Who viewed a highlight |
| `highlight_likes` | Likes on highlights |
| `highlight_replies` | Replies to highlights |
| `buddies` | Buddy/close-friends list |
| `blocks` | Blocked users |
| `invites` | Email invite tokens |

---

## 📦 Storage Buckets

| Bucket | Public | Max Size | Allowed Types |
|---|---|---|---|
| `avatars` | ✅ Yes | 5 MB | JPEG, PNG, WebP, GIF |
| `chat-media` | ❌ No (signed URLs) | 100 MB | Images, Video, Audio, Docs, ZIP |
| `highlights` | ✅ Yes | 50 MB | JPEG, PNG, WebP, MP4, WebM |

---

## 🔒 Environment Variables

> **Never commit `.env` to version control.** It is listed in `.gitignore`.

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Public anon key (safe in frontend) |
| `VITE_STUN_URL_1` | ✅ | Primary STUN server |
| `VITE_STUN_URL_2` | ✅ | Fallback STUN server |
| `VITE_TURN_URL` | ⚠️ | TURN server URL (needed for strict NAT) |
| `VITE_TURN_USERNAME` | ⚠️ | TURN credentials username |
| `VITE_TURN_CREDENTIAL` | ⚠️ | TURN credentials password |

---

## 📡 How Calls Work

```
Caller                        Supabase (signaling)              Receiver
  │                                    │                            │
  │── INSERT offer signal ────────────►│                            │
  │                                    │── Realtime push ──────────►│
  │                                    │◄── INSERT answer ──────────│
  │◄── Realtime push ─────────────────│                            │
  │                                    │                            │
  │◄══════════ Direct WebRTC P2P connection (ICE/STUN/TURN) ══════►│
```

1. Caller creates an `RTCPeerConnection` with ICE servers from `.env`
2. Offer SDP is inserted into `call_signals` → Supabase Realtime delivers it instantly
3. Receiver answers → P2P audio/video stream established directly between browsers
4. ICE candidates are buffered until remote description is ready (race-condition safe)

---

## 🧩 Key Design Decisions

- **React Compiler** — enabled via `babel-plugin-react-compiler` for automatic memoization
- **Pagination** — messages load in pages of 50, oldest-first with infinite scroll upward
- **Optimistic reads** — read receipts are updated locally immediately after marking
- **ICE buffering** — `pendingCandidatesRef` prevents dropped candidates during signaling race
- **Signed URLs** — all media served via time-limited signed URLs (7-day expiry), not public URLs

---

## 🤝 Contributing

See [`git/CONTRIBUTING.md`](git/CONTRIBUTING.md) for full guidelines. The short version:

1. Fork the repo
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Commit your changes using [Conventional Commits](https://www.conventionalcommits.org/)
4. Push and open a PR using the [PR template](git/.github/pull_request_template.md)

---

## 🔐 Security

See [`git/SECURITY.md`](git/SECURITY.md) for the vulnerability reporting policy.

---

## 📄 License

[MIT](git/LICENSE) — see `git/LICENSE` for full text.

---

## 📝 Changelog

See [`git/CHANGELOG.md`](git/CHANGELOG.md) for release history.

---

<p align="center">Made with ❤️ using React + Supabase</p>
<p align="center"><em>Vibe coded — may contain bugs or instabilities. PRs welcome!</em></p>
