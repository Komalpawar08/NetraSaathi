// Pure logic: medicine schedule, goals, storage. No React / DOM here (testable in node).
export const KEY = 'netra-saathi:v2'
export const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const atTime = (day, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(day); d.setHours(h, m, 0, 0); return d }

export const DEFAULT_GOALS = [
  { id: 'water', title: 'पानी पिएँ', unit: 'गिलास', target: 8, step: 1 },
  { id: 'walk', title: 'थोड़ा टहलें', unit: 'मिनट', target: 20, step: 10 },
]
export const initialState = () => ({
  profile: { name: '', familyName: '', familyPhone: '', voice: true, mode: null, theme: 'light' }, // mode: null (pehli baar) | normal | large | voice
  meds: [], log: {}, goals: DEFAULT_GOALS, goalLog: {},
})
export const loadState = (storage = globalThis.localStorage) => {
  try { const d = initialState(), v = JSON.parse(storage.getItem(KEY) || '{}'); return { ...d, ...v, profile: { ...d.profile, ...v.profile } } } catch { return initialState() }
}
export const saveState = (s, storage = globalThis.localStorage) => { try { storage.setItem(KEY, JSON.stringify(s)) } catch {} }

// every dose of every medicine for one calendar day, sorted by time
export function dosesForDay(meds, day = new Date()) {
  const dk = dayKey(day)
  return meds.flatMap((m) => (m.times || []).map((t) => ({
    key: `${dk}|${m.id}|${t}`, medId: m.id, name: m.name, dose: m.dose || '', food: m.food || '', time: t, at: atTime(day, t),
  }))).sort((a, b) => a.at - b.at)
}
// taken | skipped | due (time aaya, abhi tak nahi li) | missed (60+ min late) | upcoming
export function doseStatus(d, log, now = new Date()) {
  const l = log[d.key]; if (l) return l.status
  const late = (now - d.at) / 60000
  return late < 0 ? 'upcoming' : late > 60 ? 'missed' : 'due'
}
// doses that should ring right now: time reached, not logged, not snoozed, not older than 2 hours
export function dueForAlarm(doses, log, snoozeUntil = {}, now = new Date()) {
  return doses.filter((d) => {
    const late = (now - d.at) / 60000
    return late >= 0 && late <= 120 && !log[d.key] && !(snoozeUntil[d.key] > now.getTime())
  })
}
export const nextDose = (doses, log, now = new Date()) => doses.find((d) => !log[d.key] && d.at >= now) || null
export const mark = (log, key, status, now = Date.now()) => ({ ...log, [key]: { status, at: now } })

export function adherence(meds, log, days = 7, now = new Date()) {
  let total = 0, taken = 0
  for (let i = 0; i < days; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i)
    for (const x of dosesForDay(meds, d)) {
      if (x.at > now) continue
      total++; if (log[x.key]?.status === 'taken') taken++
    }
  }
  return total ? Math.round((taken / total) * 100) : 100
}
// kitne din lagataar saari dawaiyaan li (aaj ke baaki doses ginti mein nahi)
export function streak(meds, log, now = new Date()) {
  let n = 0
  for (let i = 0; i < 365; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i)
    const past = dosesForDay(meds, d).filter((x) => x.at <= now)
    if (!past.length) { if (i === 0) continue; break }
    if (past.every((x) => log[x.key]?.status === 'taken')) n++
    else if (i === 0 && past.some((x) => !log[x.key])) continue
    else break
  }
  return n
}
export const goalCount = (s, id, now = new Date()) => s.goalLog[dayKey(now)]?.[id] || 0
export const goalDone = (s, g, now = new Date()) => goalCount(s, g.id, now) >= g.target
export const addGoalProgress = (s, id, by, now = new Date()) => {
  const k = dayKey(now), cur = s.goalLog[k] || {}
  return { ...s, goalLog: { ...s.goalLog, [k]: { ...cur, [id]: Math.max(0, (cur[id] || 0) + by) } } }
}
export const FOOD_HI = { '': '', after: 'खाने के बाद', before: 'खाने से पहले', with: 'खाने के साथ', empty: 'खाली पेट' }

// Gemini ke jawab ko teen hisson mein todna (जाँच / पूरी स्थिति / अगले कदम); na mile to poora text ek hissa
export function parseAnswer(text) {
  const parts = text.trim().split(/\n\s*\n/), disclaimer = parts.length > 1 ? parts.pop() : ''
  const body = parts.join('\n\n'), re = /^\s*(जाँच|पूरी स्थिति|अगले कदम|What I see|Summary|Next steps)\s*:\s*$/gim, sections = []
  let m, last = null
  while ((m = re.exec(body))) { if (last) last.text = body.slice(last.at, m.index).trim(); last = { title: m[1], at: re.lastIndex, text: '' }; sections.push(last) }
  if (last) last.text = body.slice(last.at).trim()
  const out = sections.map(({ title, text }) => ({
    title,
    lines: text.split('\n').map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean),
    steps: /^(अगले कदम|Next steps)$/i.test(title),
  }))
  return out.length ? { sections: out, disclaimer } : { sections: [{ title: '', lines: [body], steps: false }], disclaimer }
}
