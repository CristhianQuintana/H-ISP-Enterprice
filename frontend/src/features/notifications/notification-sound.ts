import { tx } from '../../shared/i18n/i18n.tsx'
const SOUND_PREFIX = 'hisp.notification-sound.'
const PLAYED_PREFIX = 'hisp.notification-played.'

let audioContext: AudioContext | null = null
let lastPlayedAt = 0

function storageKey(userId: string): string {
  return `${SOUND_PREFIX}${userId}`
}

export function isNotificationSoundEnabled(userId: string): boolean {
  return localStorage.getItem(storageKey(userId)) === 'on'
}

export function setNotificationSoundEnabled(userId: string, enabled: boolean): void {
  localStorage.setItem(storageKey(userId), enabled ? 'on' : 'off')
}

function context(): AudioContext {
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) {
    throw new Error('AUDIO_UNSUPPORTED')
  }
  if (!audioContext) audioContext = new Ctor()
  return audioContext
}

export async function unlockNotificationAudio(): Promise<void> {
  const ctx = context()
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }
  if (ctx.state !== 'running') {
    throw new Error('AUDIO_BLOCKED')
  }
}

export async function playNotificationSound(): Promise<void> {
  await unlockNotificationAudio()
  const ctx = context()
  const now = ctx.currentTime
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(880, now)
  oscillator.frequency.exponentialRampToValueAtTime(660, now + 0.18)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.3)
  lastPlayedAt = Date.now()
}

export function shouldPlayForNotification(userId: string, notificationId: string): boolean {
  if (!isNotificationSoundEnabled(userId))
  return false
  const key = `${PLAYED_PREFIX}${userId}`
  const played = new Set((sessionStorage.getItem(key) ?? '').split(',').filter(Boolean))
  if (played.has(notificationId))
  return false
  if (Date.now() - lastPlayedAt < 1200)
  return false
  played.add(notificationId)
  sessionStorage.setItem(key, [...played].slice(-80).join(','))
  return true
}

export function audioBlockedMessage(): string {
  return tx('El navegador bloqueó la reproducción de audio. Permita el sonido para este sitio en la configuración del navegador y vuelva a pulsar «Activar sonido y probar».')
}
