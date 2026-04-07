# Changelog

All notable changes to LetsTalk are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Planned
- Push notifications (Web Push API)
- Message search
- End-to-end encryption

---

## [1.0.0] — 2025-04-07

### Added
- Real-time 1-on-1 and group text messaging via Supabase Realtime
- Voice and video calling with WebRTC (STUN + TURN support) (kinda buggy)
- Group chat creation, management, and admin roles
- 24-hour ephemeral Highlights (story-style posts)
- Emoji reactions on messages
- Message editing and deletion (15-minute window)
- Reply threads with quoted message preview
- Per-message read receipts
- Real-time typing indicators
- File sharing: images, video, audio, documents (up to 100 MB)
- In-chat voice note recording and playback
- Online presence and last-seen timestamps
- User profile with avatar upload and bio
- Call history log
- Buddy / close-friends system
- Mobile-responsive layout with collapsible sidebar
- Environment variable-based configuration (`.env`)
- `.env.example` template for safe credential sharing
