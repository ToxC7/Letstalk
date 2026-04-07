/**
 * ringtone.js — Web Audio API ringtone for incoming calls.
 * No external assets needed; generates tones programmatically.
 */

let _ctx = null
let _intervalId = null

function ctx() {
  if (!_ctx || _ctx.state === 'closed') {
    _ctx = new (window.AudioContext || window.webkitAudioContext)()
  }
  return _ctx
}

function bleep(frequency, startTime, duration, volume = 0.25) {
  const c = ctx()
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.connect(gain)
  gain.connect(c.destination)
  osc.type = 'sine'
  osc.frequency.setValueAtTime(frequency, startTime)
  gain.gain.setValueAtTime(volume, startTime)
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)
  osc.start(startTime)
  osc.stop(startTime + duration + 0.01)
}

function playRingPattern() {
  const c = ctx()
  // Resume context if suspended (browser autoplay policy)
  if (c.state === 'suspended') c.resume()
  const now = c.currentTime
  // Two-tone "dring-dring" pattern
  bleep(880, now,        0.12)
  bleep(1109, now + 0.15, 0.12)
  bleep(880, now + 0.30, 0.12)
  bleep(1109, now + 0.45, 0.12)
}

export function startRingtone() {
  stopRingtone()
  playRingPattern()
  _intervalId = setInterval(playRingPattern, 1800)
}

export function stopRingtone() {
  if (_intervalId) {
    clearInterval(_intervalId)
    _intervalId = null
  }
}
