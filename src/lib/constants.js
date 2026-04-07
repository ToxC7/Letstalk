export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

export const ICE_SERVERS = [
  { urls: import.meta.env.VITE_STUN_URL_1 },
  { urls: import.meta.env.VITE_STUN_URL_2 },
  {
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  },
]

export const MSG_EDIT_WINDOW = 15 * 60 * 1000  // 15 minutes in ms
export const MSG_DELETE_WINDOW = 15 * 60 * 1000

export const HIGHLIGHT_DURATION = 24 * 60 * 60 * 1000 // 24h

export const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100MB
export const MAX_AVATAR_SIZE = 5 * 1024 * 1024  // 5MB

export const FILE_ACCEPT = {
  image: 'image/jpeg,image/png,image/webp,image/gif',
  video: 'video/mp4,video/webm,video/quicktime',
  audio: 'audio/mpeg,audio/ogg,audio/wav,audio/webm',
  document: 'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,application/zip',
}
