// Awaaz mode: ek baar chhuo = naam sunai de, do baar chhuo = chale (TalkBack jaisa). Screen reader ke bina bhi kaam karta hai.
import { speak, stopSpeaking } from './media.js'
const ACT = 'button, a[href], input, select, textarea, label, summary, [role="button"]'
const TEXT = 'h1, h2, h3, p, li, [data-speak]'

export function labelOf(el) {
  if (el.matches('input, select, textarea') || el.matches('label')) {
    const lab = el.matches('label') ? el : el.closest('label')
    const input = el.matches('label') ? el.querySelector('input, select, textarea') : el
    const name = (lab?.childNodes[0]?.textContent || el.getAttribute('aria-label') || '').trim()
    if (!input) return name
    if (input.type === 'checkbox') return `${name}, ${input.checked ? 'चालू है' : 'बंद है'}`
    return `${name}, अभी: ${input.value || 'खाली'}`
  }
  return (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 400)
}
export function enableTouchSpeak() {
  let last = null, at = 0, passUntil = 0
  const onClick = (e) => {
    const now = Date.now()
    if (now < passUntil) return // label ne jo asli click banaya use mat roko
    const act = e.target.closest?.(ACT), el = act || e.target.closest?.(TEXT)
    if (!el || e.target.closest('[data-direct]')) return // alarm, SOS, mic: ek baar mein chalein
    if (act && last === act && now - at < 6000) { last = null; at = 0; passUntil = now + 100; stopSpeaking(); return } // doosri baar: chalne do
    e.preventDefault(); e.stopPropagation()
    last = act; at = now
    const kind = !act ? '' : act.matches('input[type=checkbox], label:has(input[type=checkbox])') ? '। बदलने के लिए दो बार छुएँ' : act.matches('input, select, textarea, label') ? '। बदलने के लिए दो बार छुएँ' : '। बटन। चलाने के लिए दो बार छुएँ'
    speak(labelOf(el) + kind)
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}
