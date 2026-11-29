import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellRing, Camera, Check, Clock, Eye, Home, Loader2, Mic, Pill, Plus, Siren, Square, Target, Trash2, Upload, Volume2, Settings as Cog, X, Phone, MessageCircle, ScanLine, Minus } from 'lucide-react'
import * as C from './lib/core.js'
import * as M from './lib/media.js'
import { enableTouchSpeak } from './lib/touchspeak.js'
import { askNetra, readMedicineLabel } from './lib/gemini.js'
import { foodLabel, t } from './lib/i18n.js'

const TABS = [['aaj', 'today', Home], ['dawai', 'meds', Pill], ['pehchano', 'identify', Eye], ['lakshya', 'goals', Target], ['setting', 'settings', Cog]]
const STATUS_TONE = { taken: 'ok', skipped: 'muted', missed: 'bad', due: 'warn', upcoming: 'muted' }
const hhmm = (time, lang) => {
  const [h, m] = time.split(':').map(Number)
  if (lang === 'en') return `${h % 12 || 12}:${C.pad(m)} ${h < 12 ? 'AM' : 'PM'}`
  return `${h % 12 || 12}:${C.pad(m)} ${h < 12 ? 'सुबह' : h < 17 ? 'दोपहर' : h < 20 ? 'शाम' : 'रात'}`
}
const doseLine = (d, lang) => `${d.name}${d.dose ? `, ${d.dose}` : ''}${d.food ? `, ${foodLabel(lang, d.food)}` : ''}`

export default function App() {
  const [s, setS] = useState(C.loadState)
  const [tab, setTab] = useState('aaj')
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('netra-language') === 'en' ? 'en' : 'hi' } catch { return 'hi' }
  })
  const [now, setNow] = useState(new Date())
  const [alarm, setAlarm] = useState(null)
  const [sos, setSos] = useState(false)
  const [draft, setDraft] = useState(null) // label scan se aayi dawai
  const snooze = useRef({})
  const update = useCallback((fn) => setS((p) => fn(p)), [])

  useEffect(() => C.saveState(s), [s])
  useEffect(() => { try { localStorage.setItem('netra-language', lang) } catch {} }, [lang])
  const mode = s.profile.mode, theme = s.profile.theme || 'light'
  useEffect(() => { const r = document.documentElement; r.dataset.mode = mode || 'normal'; r.dataset.theme = theme }, [mode, theme])
  useEffect(() => (mode === 'voice' ? enableTouchSpeak() : undefined), [mode])
  useEffect(() => { if (mode === 'voice' && tab) M.speak(t(lang, TABS.find(([id]) => id === tab)?.[1] || 'today')) }, [tab, mode, lang])
  const readScreen = () => M.speak((document.querySelector('main.page')?.innerText || '').replace(/\s+/g, ' ').slice(0, 700))
  const setMode = (m, say) => { update((p) => ({ ...p, profile: { ...p.profile, mode: m } })); if (say) setTimeout(() => M.speak(say), 150) }
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t) }, [])
  useEffect(() => { M.stopSpeaking(); window.speechSynthesis?.getVoices() }, [])

  const doses = useMemo(() => C.dosesForDay(s.meds, now), [s.meds, now])
  // alarm engine: tab khula ho tab har 15 sec par check
  useEffect(() => {
    if (alarm) return
    const due = C.dueForAlarm(doses, s.log, snooze.current, now)
    if (due.length) { setAlarm(due[0]); M.notify(t(lang, 'alarmTitle'), doseLine(due[0], lang)) }
  }, [now, doses, s.log, alarm, lang])

  const act = (d, status) => { update((p) => ({ ...p, log: C.mark(p.log, d.key, status) })); setAlarm(null); M.stopSpeaking() }
  const later = (d) => { snooze.current[d.key] = Date.now() + 10 * 60000; setAlarm(null); M.stopSpeaking() }
  const hour = now.getHours()
  const greet = t(lang, hour < 12 ? 'morning' : hour < 17 ? 'hello' : hour < 20 ? 'evening' : 'night')
  if (!mode) return <Welcome pick={setMode} lang={lang} setLang={setLang} />
  const ctx = { s, update, doses, now, act, setTab, draft, setDraft, lang }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Eye size={18} /></span>{t(lang, 'brand')}</div>
        <div className="topbar-actions">
          {mode === 'voice' && <button className="button button-secondary button-small" data-direct onClick={readScreen} aria-label={t(lang, 'read')}><Volume2 size={18} /> {t(lang, 'read')}</button>}
          <button className="button button-secondary button-small" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')} aria-label={lang === 'hi' ? 'Switch language to English' : 'भाषा हिंदी में बदलें'}>{lang === 'hi' ? 'EN' : 'हिंदी'}</button>
          <button className="sos" data-direct onClick={() => setSos(true)} aria-label={t(lang, 'sos')}><Siren size={18} /> SOS</button>
        </div>
      </header>
      <main className="page">
        <div className="greet"><h1>{tab === 'aaj' ? `${greet}${s.profile.name ? `, ${s.profile.name}` : ''}` : t(lang, TABS.find(([id]) => id === tab)?.[1] || 'today')}</h1>{tab === 'aaj' && <p>{now.toLocaleDateString(t(lang, 'dateLocale'), { weekday: 'long', day: 'numeric', month: 'long' })}</p>}</div>
        {tab === 'aaj' && <Today {...ctx} />}
        {tab === 'dawai' && <Meds {...ctx} />}
        {tab === 'pehchano' && <Identify {...ctx} />}
        {tab === 'lakshya' && <Goals {...ctx} />}
        {tab === 'setting' && <Settings {...ctx} setLang={setLang} testAlarm={() => setAlarm(doses[0] || { key: 'test', name: t(lang, 'medicineLabel'), dose: t(lang, 'tablet'), food: '', time: '08:00' })} />}
      </main>
      <nav className="tabs" aria-label={lang === 'en' ? 'Main menu' : 'मुख्य मेनू'}>
        {TABS.map(([id, label, Icon]) => (
          <button key={id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}><Icon size={22} />{t(lang, label)}</button>
        ))}
      </nav>
      {alarm && <AlarmScreen d={alarm} voice={s.profile.voice} lang={lang} onTake={() => act(alarm, 'taken')} onLater={() => later(alarm)} onSkip={() => act(alarm, 'skipped')} />}
      {sos && <SosSheet p={s.profile} onClose={() => setSos(false)} lang={lang} />}
    </div>
  )
}

/* ---------- Aaj ---------- */
function Today({ s, doses, now, act, setTab, lang }) {
  const pending = doses.find((d) => ['due', 'missed'].includes(C.doseStatus(d, s.log, now)))
  const next = pending || C.nextDose(doses, s.log, now)
  const family = (d) => {
    const name = s.profile.name || t(lang, 'unnamedUser')
    const message = lang === 'en'
      ? t(lang, 'missedMessage').replace('{name}', name).replace('{medicine}', d.name).replace('{time}', hhmm(d.time, lang))
      : `${name}${t(lang, 'missedMessage').replace('{medicine}', d.name).replace('{time}', hhmm(d.time, lang))}`
    return `https://wa.me/${s.profile.familyPhone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
  }
  const allDone = doses.length > 0 && !next
  return (<>
    {!doses.length ? (
      <section className="focus"><h2>{t(lang, 'noMedicine')}</h2><p>{t(lang, 'addMedicineReminder')}</p>
        <button className="button button-primary big" onClick={() => setTab('dawai')}><Plus size={20} /> {t(lang, 'addMedicine')}</button></section>
    ) : allDone ? (
      <section className="focus ok"><Check size={28} /><h2>{t(lang, 'allDone')}</h2><p>{t(lang, 'tomorrow')}</p></section>
    ) : (
      <section className={pending ? 'focus due' : 'focus'} aria-live="polite">
        <span className="focus-label">{pending ? t(lang, 'now') : t(lang, 'nextMedicine')}</span>
        <strong className="focus-time">{hhmm(next.time, lang)}</strong>
        <h2>{next.name}</h2>
        <p>{[next.dose, next.food && foodLabel(lang, next.food)].filter(Boolean).join(', ')}</p>
        {pending && <button className="button button-primary big" onClick={() => act(next, 'taken')}><Check size={22} /> {t(lang, 'takeMedicine')}</button>}
        {pending && C.doseStatus(next, s.log, now) === 'missed' && s.profile.familyPhone && <a className="text-button" href={family(next)} target="_blank" rel="noreferrer"><MessageCircle size={16} /> {t(lang, 'tellFamily')}</a>}
      </section>
    )}
    {doses.length > 0 && <>
      <h2 className="sec">{t(lang, 'todaySchedule')}</h2>
      <ol className="timeline">
        {doses.map((d) => { const st = C.doseStatus(d, s.log, now), tone = STATUS_TONE[st]; return (
          <li key={d.key} className={`t-item ${tone}`}>
            <span className="t-time">{hhmm(d.time, lang)}</span>
            <div className="t-body"><strong>{d.name}</strong><span>{[d.dose, d.food && foodLabel(lang, d.food)].filter(Boolean).join(', ')}</span></div>
            <span className="t-status">{t(lang, st)}</span>
          </li>) })}
      </ol></>}
    <section className="panel summary">
      <p>{t(lang, 'islandRemovedSummary')} <b>{C.adherence(s.meds, s.log, 7, now)}%</b> {t(lang, 'medicinesOnTime')}</p>
      {C.streak(s.meds, s.log, now) > 0 && <p>{C.streak(s.meds, s.log, now)} {t(lang, 'streak')}</p>}
    </section>
  </>)
}

/* ---------- Dawai ---------- */
function Meds({ s, update, draft, setDraft, lang }) {
  const blank = { name: '', dose: t(lang, 'tablet'), food: 'after', times: ['08:00'] }
  const [f, setF] = useState(draft || blank)
  useEffect(() => { if (draft) { setF({ ...blank, ...draft, times: draft.times?.length ? draft.times : ['08:00'] }); setDraft(null) } }, [draft])
  const save = () => {
    if (!f.name.trim()) return
    update((p) => ({ ...p, meds: [...p.meds, { ...f, name: f.name.trim(), id: crypto.randomUUID(), times: [...new Set(f.times)].sort() }] })); setF(blank)
  }
  return (<>
        <ul className="list">
      {s.meds.map((m) => (
        <li key={m.id} className="panel row"><div className="grow"><strong>{m.name}</strong><p>{m.dose} {m.food && `· ${foodLabel(lang, m.food)}`}</p><p className="muted-text">{m.times.map((time) => hhmm(time, lang)).join(' · ')}</p></div>
        <button className="icon-button" aria-label={`${m.name} ${t(lang, 'deleteLabel')}`} onClick={() => confirm(`${m.name} ${t(lang, 'deleteMedicine')}`) && update((p) => ({ ...p, meds: p.meds.filter((x) => x.id !== m.id) }))}><Trash2 size={20} /></button></li>))}
      {!s.meds.length && <li className="panel empty"><p>{t(lang, 'addFromPhoto')}</p></li>}
    </ul>
    <div className="panel form">
      <h3>{t(lang, 'newMedicine')}</h3>
      <label>{t(lang, 'name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t(lang, 'medicinePlaceholder')} /></label>
      <label>{t(lang, 'dose')}<input value={f.dose} onChange={(e) => setF({ ...f, dose: e.target.value })} /></label>
      <label>{t(lang, 'when')}<select value={f.food} onChange={(e) => setF({ ...f, food: e.target.value })}>{Object.keys(C.FOOD_HI).map((key) => <option key={key} value={key}>{foodLabel(lang, key) || t(lang, 'noCondition')}</option>)}</select></label>
      <div className="times">{f.times.map((t, i) => (
        <span key={i} className="time-chip"><input type="time" value={t} aria-label={`${lang === 'en' ? 'Time' : 'समय'} ${i + 1}`} onChange={(e) => setF({ ...f, times: f.times.map((x, j) => (j === i ? e.target.value : x)) })} />
          {f.times.length > 1 && <button className="icon-button" aria-label={lang === 'en' ? 'Remove time' : 'समय हटाएँ'} onClick={() => setF({ ...f, times: f.times.filter((_, j) => j !== i) })}><X size={16} /></button>}</span>))}
        <button className="button button-secondary button-small" onClick={() => setF({ ...f, times: [...f.times, '20:00'] })}><Plus size={16} /> {t(lang, 'addTime')}</button></div>
      <button className="button button-primary full-width" onClick={save}><Check size={18} /> {t(lang, 'saveMedicine')}</button>
    </div>
  </>)
}

/* ---------- Pehchano (camera + awaaz + Gemini) ---------- */
function Identify({ s, setDraft, setTab, lang }) {
  const video = useRef(null), stream = useRef(null), rec = useRef(null), file = useRef(null)
  const [src, setSrc] = useState('camera'), [up, setUp] = useState(null), [st, setSt] = useState('idle')
  const [ans, setAns] = useState(''), [err, setErr] = useState(''), [typed, setTyped] = useState('')

  useEffect(() => {
    if (src !== 'camera') return
    let dead = false
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } }).then((m) => {
      if (dead) return m.getTracks().forEach((t) => t.stop())
      stream.current = m; if (video.current) video.current.srcObject = m
    }).catch(() => setErr(t(lang, 'cameraError')))
    return () => { dead = true; stream.current?.getTracks().forEach((t) => t.stop()) }
  }, [src])
  useEffect(() => () => M.stopSpeaking(), [])

  const frame = () => {
    if (src === 'upload') { if (!up) throw new Error(t(lang, 'photoRequired')); return M.frameToJpeg(up.el, up.el.naturalWidth, up.el.naturalHeight) }
    const v = video.current; if (!v?.videoWidth) throw new Error(t(lang, 'cameraReadyError'))
    return M.frameToJpeg(v, v.videoWidth, v.videoHeight)
  }
  const done = (full) => { setAns(full); if (!s.profile.voice) return setSt('idle'); setSt('speaking'); M.speak(full, () => setSt('idle')) }
  const run = async (job) => { setErr(''); setSt('thinking'); try { await job() } catch (e) { console.error(e); setErr(e.message || t(lang, 'genericError')); setSt('idle') } }
  const ask = (o) => run(async () => done(await askNetra({ image: frame(), meds: s.meds, lang, ...o })))

  const bolo = async () => {
    if (st === 'thinking') return
    if (st === 'speaking') { M.stopSpeaking(); return setSt('idle') }
    if (st === 'listening') return rec.current?.stop()
    try {
      M.stopSpeaking()
      rec.current = await M.startRecording((blob) => run(async () => done(await askNetra({ image: frame(), wav: await M.blobToWavBase64(blob), meds: s.meds, lang }))))
      setSt('listening'); setErr('')
    } catch { setErr(t(lang, 'micPermission')) }
  }
  const scan = () => run(async () => {
    const r = await readMedicineLabel({ image: frame(), lang })
    if (!r.readable || !r.name) throw new Error(t(lang, 'blurryLabel'))
    setDraft({ name: r.name, dose: r.dose || t(lang, 'tablet'), food: r.food, times: r.times }); setSt('idle'); setTab('dawai')
  })
  const pick = (e) => { const f = e.target.files?.[0]; if (!f) return; const url = URL.createObjectURL(f), el = new Image(); el.onload = () => setUp({ url, el }); el.src = url; setSrc('upload') }
  const label = { idle: t(lang, 'askByVoice'), listening: t(lang, 'listening'), thinking: t(lang, 'thinking'), speaking: t(lang, 'speaking') }[st]

  return (<>
    <div className="panel view">
      {src === 'camera' ? <video ref={video} autoPlay playsInline muted /> : up ? <img src={up.url} alt={t(lang, 'selectPhoto')} /> : <div className="empty"><p>{t(lang, 'selectPhoto')}</p></div>}
      {st === 'listening' && <span className="rec"><i /> रिकॉर्डिंग</span>}
    </div>
    <div className="row2">
      <button className={`button ${src === 'camera' ? 'button-primary' : 'button-secondary'}`} onClick={() => setSrc('camera')}><Camera size={18} /> {t(lang, 'camera')}</button>
      <button className={`button ${src === 'upload' ? 'button-primary' : 'button-secondary'}`} onClick={() => file.current?.click()}><Upload size={18} /> {t(lang, 'photo')}</button>
      <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
    </div>
    <div className="mic-wrap">
      <button className={`mic ${st}`} data-direct onClick={bolo} disabled={st === 'thinking'} aria-label={label}>
        {st === 'listening' ? <Square size={36} /> : st === 'thinking' ? <Loader2 size={36} className="spin" /> : <Mic size={40} />}
      </button>
      <span className="mic-label" aria-hidden="true">{label}</span>
    </div>
    <div className="chips">{[t(lang, 'askHere'), t(lang, 'noteValue'), t(lang, 'whichMedicine')].map((q) => <button key={q} className="chip" onClick={() => ask({ text: q })}>{q}</button>)}</div>
    <button className="button button-secondary full-width" onClick={scan}><ScanLine size={18} /> {t(lang, 'scanLabel')}</button>
    <form className="row2" onSubmit={(e) => { e.preventDefault(); typed.trim() && ask({ text: typed }) }}>
      <input className="grow" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t(lang, 'typeIfMicFails')} /><button className="button button-primary" aria-label={t(lang, 'send')}>{t(lang, 'send')}</button>
    </form>
    <section className="answer" aria-live="polite">
      {ans ? <AnswerView text={ans} lang={lang} onReplay={() => { setSt('speaking'); M.speak(ans, () => setSt('idle')) }} /> : <p className="hint">{t(lang, 'hint')}</p>}
      {err && <p role="alert" className="err">{err}</p>}
    </section>
  </>)
}

/* ---------- Lakshya ---------- */
function Goals({ s, update, now, lang }) {
  const [g, setG] = useState({ title: '', unit: '', target: 5 })
  return (<>
        <p className="muted-text">{t(lang, 'goalsIntro')}</p>
    <ul className="list">
      {s.goals.map((x) => {
        const n = C.goalCount(s, x.id, now), pct = Math.min(100, Math.round((n / x.target) * 100))
        const title = x.id === 'water' ? t(lang, 'waterGoal') : x.id === 'walk' ? t(lang, 'walkGoal') : x.title
        const unit = x.id === 'water' ? t(lang, 'glasses') : x.id === 'walk' ? t(lang, 'minutes') : x.unit
        return (
        <li key={x.id} className="panel row">
          <div className="grow"><strong>{title}</strong><p>{n} / {x.target} {unit}{n >= x.target && <span className="done"><Check size={14} /> {t(lang, 'completed')}</span>}</p><div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${pct}%` }} /></div></div>
          <div className="stack"><button className="button button-primary" onClick={() => update((p) => C.addGoalProgress(p, x.id, x.step, now))} aria-label={lang === 'en' ? `Increase ${title}` : `${title} बढ़ाएँ`}><Plus size={18} />{x.step}</button>
            <button className="button button-secondary button-small" onClick={() => update((p) => C.addGoalProgress(p, x.id, -x.step, now))} aria-label={lang === 'en' ? 'Decrease' : 'घटाएँ'}><Minus size={16} /></button></div>
        </li>) })}
    </ul>
    <div className="panel form"><h3>{t(lang, 'newGoal')}</h3>
      <label>{t(lang, 'goals')}<input value={g.title} onChange={(e) => setG({ ...g, title: e.target.value })} placeholder={t(lang, 'goalPlaceholder')} /></label>
      <label>{lang === 'en' ? 'Unit' : 'इकाई'}<input value={g.unit} onChange={(e) => setG({ ...g, unit: e.target.value })} placeholder={t(lang, 'unitPlaceholder')} /></label>
      <label>{t(lang, 'dailyTarget')}<input type="number" min="1" value={g.target} onChange={(e) => setG({ ...g, target: +e.target.value || 1 })} /></label>
      <button className="button button-primary full-width" onClick={() => { if (!g.title.trim()) return; update((p) => ({ ...p, goals: [...p.goals, { id: crypto.randomUUID(), title: g.title.trim(), unit: g.unit.trim(), target: g.target, step: 1 }] })); setG({ title: '', unit: '', target: 5 }) }}><Plus size={18} /> {t(lang, 'addGoal')}</button></div>
  </>)
}

/* ---------- Settings ---------- */
function Settings({ s, update, testAlarm, lang, setLang }) {
  const set = (k, v) => update((p) => ({ ...p, profile: { ...p.profile, [k]: v } }))
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'na' : Notification.permission)
  return (<div className="panel form">
    <fieldset className="seg"><legend>{t(lang, 'language')}</legend>
      {[['hi', 'हिंदी'], ['en', 'English']].map(([key, label]) => <button key={key} className={lang === key ? 'on' : ''} aria-pressed={lang === key} onClick={() => setLang(key)}>{label}</button>)}</fieldset>
    <label>{t(lang, 'yourName')}<input value={s.profile.name} onChange={(e) => set('name', e.target.value)} /></label>
    <label>{t(lang, 'familyName')}<input value={s.profile.familyName} onChange={(e) => set('familyName', e.target.value)} /></label>
    <label>{t(lang, 'familyPhone')}<input inputMode="tel" value={s.profile.familyPhone} onChange={(e) => set('familyPhone', e.target.value)} /></label>
    <label className="check"><input type="checkbox" checked={s.profile.voice} onChange={(e) => set('voice', e.target.checked)} /> {t(lang, 'speakAnswers')}</label>
    <fieldset className="seg"><legend>{t(lang, 'appearance')}</legend>
      {[['normal', t(lang, 'normal')], ['large', t(lang, 'largeText')], ['voice', t(lang, 'voiceMode')]].map(([key, label]) => <button key={key} className={s.profile.mode === key ? 'on' : ''} aria-pressed={s.profile.mode === key} onClick={() => set('mode', key)}>{label}</button>)}</fieldset>
    <fieldset className="seg"><legend>{t(lang, 'theme')}</legend>
      {[['light', t(lang, 'light')], ['dark', t(lang, 'dark')]].map(([key, label]) => <button key={key} className={(s.profile.theme || 'light') === key ? 'on' : ''} aria-pressed={(s.profile.theme || 'light') === key} onClick={() => set('theme', key)}>{label}</button>)}</fieldset>
    <button className="button button-secondary" onClick={testAlarm}><BellRing size={18} /> {t(lang, 'testAlarm')}</button>
    <button className="button button-secondary" disabled={perm === 'granted' || perm === 'na'} onClick={async () => setPerm(await Notification.requestPermission())}><Bell size={18} /> {perm === 'granted' ? t(lang, 'notificationsOn') : t(lang, 'enableNotifications')}</button>
    <p className="muted-text">{t(lang, 'alarmLimitation')} {t(lang, 'protectedAi')}</p>
  </div>)
}

/* ---------- Alarm + SOS ---------- */
function AlarmScreen({ d, voice, lang, onTake, onLater, onSkip }) {
  useEffect(() => {
    const ring = () => { M.beep(3); navigator.vibrate?.([400, 200, 400]); if (voice) setTimeout(() => M.speak(`${t(lang, 'alarmTitle')}. ${doseLine(d, lang)}. ${t(lang, 'takeMedicine')}.`), 1400) }
    ring(); const timer = setInterval(ring, 20000); return () => { clearInterval(timer); M.stopSpeaking() }
  }, [d.key, lang, voice])
  return (
    <div className="alarm" data-direct role="alertdialog" aria-modal="true" aria-label={t(lang, 'doseLabel')}>
      <BellRing size={64} className="ring" />
      <h2>{t(lang, 'alarmTitle')}</h2><strong>{hhmm(d.time, lang)}</strong><p>{doseLine(d, lang)}</p>
      <button className="button button-primary huge" onClick={onTake}><Check size={28} /> {t(lang, 'takeMedicine')}</button>
      <button className="button button-secondary huge" onClick={onLater}><Clock size={24} /> {t(lang, 'later')}</button>
      <button className="text-button" onClick={onSkip}>{t(lang, 'skipToday')}</button>
    </div>
  )
}
function SosSheet({ p, onClose, lang }) {
  const [loc, setLoc] = useState(null)
  useEffect(() => { navigator.geolocation?.getCurrentPosition((x) => setLoc(`https://maps.google.com/?q=${x.coords.latitude},${x.coords.longitude}`), () => {}) }, [])
  const phone = p.familyPhone.replace(/\D/g, ''), msg = encodeURIComponent(lang === 'en'
    ? `I need help! ${p.name || ''} needs you.${loc ? ` My location: ${loc}` : ''}`
    : `मदद चाहिए! ${p.name || ''} को आपकी ज़रूरत है।${loc ? ` मेरी जगह: ${loc}` : ''}`)
  return (
    <div className="alarm sos-sheet" data-direct role="dialog" aria-modal="true" aria-label={t(lang, 'emergencyLabel')}>
      <Siren size={56} /><h2>{t(lang, 'sosTitle')}</h2>
      {phone ? <>
        <a className="button button-primary huge" href={`tel:+${phone}`}><Phone size={26} /> {p.familyName || t(lang, 'familyName')} · {t(lang, 'callFamily')}</a>
        <a className="button button-secondary huge" href={`https://wa.me/${phone}?text=${msg}`} target="_blank" rel="noreferrer"><MessageCircle size={24} /> {t(lang, 'shareLocation')}</a></>
        : <p>{t(lang, 'addFamilyPhone')}</p>}
      <a className="button button-secondary huge" href="tel:112"><Phone size={24} /> {t(lang, 'emergency112')}</a>
      <button className="text-button" onClick={onClose}>{t(lang, 'close')}</button>
    </div>
  )
}

function AnswerView({ text, onReplay, lang }) {
  const { sections, disclaimer } = C.parseAnswer(text)
  return (<>
    {sections.map((x, i) => (
      <div key={i} className="ans-block">
        {x.title && <h3>{x.title}</h3>}
        {x.steps ? <ol>{x.lines.map((l, j) => <li key={j}>{l}</li>)}</ol> : x.lines.map((l, j) => <p key={j}>{l}</p>)}
      </div>))}
    <div className="ans-foot"><span>{disclaimer}</span><button className="button button-secondary button-small" onClick={onReplay}><Volume2 size={16} /> {t(lang, 'replay')}</button></div>
  </>)
}

/* ---------- Pehli baar: apna tareeka chunein ---------- */
function Welcome({ pick, lang, setLang }) {
  return (
    <main className="welcome">
      <div className="row"><div className="brand"><span className="brand-mark"><Eye size={18} /></span>{t(lang, 'brand')}</div><button className="button button-secondary button-small" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}>{lang === 'hi' ? 'EN' : 'हिंदी'}</button></div>
      <h1>{t(lang, 'chooseHow')}</h1>
      <button className="choice voice" onClick={() => pick('voice', t(lang, 'voiceEnabled'))}>
        <Volume2 size={36} /><b>{t(lang, 'blind')}</b><span>{t(lang, 'voiceDescription')}</span>
      </button>
      <button className="choice" onClick={() => pick('large')}><Eye size={28} /><b>{t(lang, 'lowVision')}</b><span>{t(lang, 'largeDescription')}</span></button>
      <button className="choice" onClick={() => pick('normal')}><Check size={28} /><b>{t(lang, 'normalVision')}</b><span>{t(lang, 'normalDescription')}</span></button>
      <p>{t(lang, 'changeLater')}</p>
    </main>
  )
}
