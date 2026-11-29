// Browser helpers: awaaz bolna, mic record -> WAV, camera frame, alarm beep, notification
export function speak(text, onEnd) {
  if (!('speechSynthesis' in window)) return onEnd?.()
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'hi-IN'
  const hi = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('hi'))
  if (hi) u.voice = hi
  u.rate = 0.9; u.onend = onEnd; u.onerror = onEnd
  window.speechSynthesis.speak(u)
}
export const stopSpeaking = () => window.speechSynthesis?.cancel()

const toB64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s) }

// webm/mp4 recording -> 16kHz mono WAV (Gemini WAV ko pakka support karta hai)
export async function blobToWavBase64(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)()
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close()
  const rate = 16000
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate)
  const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start()
  const pcm = (await off.startRendering()).getChannelData(0)
  const wav = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(wav)
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true)
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) { const s = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true) }
  return toB64(wav)
}
export async function startRecording(onDone) {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
  const chunks = [], rec = new MediaRecorder(mic)
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.onstop = () => { mic.getTracks().forEach((t) => t.stop()); onDone(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })) }
  rec.start(); return rec
}
export function frameToJpeg(el, w, h) {
  const k = Math.min(1, 1024 / Math.max(w, h)), c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  c.getContext('2d').drawImage(el, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.7).split(',')[1]
}
let actx
export function beep(times = 3) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)()
    for (let i = 0; i < times; i++) {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.45
      o.frequency.value = 880; o.connect(g); g.connect(actx.destination)
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
      o.start(t); o.stop(t + 0.4)
    }
  } catch {}
}
export const notify = (title, body) => { try { if (Notification.permission === 'granted') new Notification(title, { body, requireInteraction: true }) } catch {} }
