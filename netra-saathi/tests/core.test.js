import test from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/lib/core.js'
const meds = [{ id: 'a', name: 'BP', dose: '1 गोली', times: ['08:00', '20:00'] }]
const at = (d, h, m = 0) => new Date(2026, 10, d, h, m)
test('dosesForDay sorted', () => { const d = c.dosesForDay(meds, at(29, 12)); assert.equal(d.length, 2); assert.equal(d[0].time, '08:00') })
test('status', () => {
  const [m, e] = c.dosesForDay(meds, at(29, 12))
  assert.equal(c.doseStatus(m, {}, at(29, 8, 5)), 'due'); assert.equal(c.doseStatus(m, {}, at(29, 9, 30)), 'missed')
  assert.equal(c.doseStatus(e, {}, at(29, 12)), 'upcoming'); assert.equal(c.doseStatus(m, c.mark({}, m.key, 'taken'), at(29, 12)), 'taken')
})
test('alarm due / snooze / taken', () => {
  const ds = c.dosesForDay(meds, at(29, 12)), now = at(29, 8, 1)
  assert.equal(c.dueForAlarm(ds, {}, {}, now).length, 1)
  assert.equal(c.dueForAlarm(ds, {}, { [ds[0].key]: now.getTime() + 600000 }, now).length, 0)
  assert.equal(c.dueForAlarm(ds, c.mark({}, ds[0].key, 'taken'), {}, now).length, 0)
  assert.equal(c.dueForAlarm(ds, {}, {}, at(29, 11)).length, 0) // 2 ghante baad alarm band
})
test('adherence & streak', () => {
  let log = {}
  for (const d of [27, 28]) for (const x of c.dosesForDay(meds, at(d, 12))) log = c.mark(log, x.key, 'taken')
  assert.equal(c.streak(meds, log, at(29, 7)), 2)
  assert.equal(c.adherence(meds, log, 3, at(29, 9)), Math.round(4 / 5 * 100)) // aaj 08:00 chhooti
})
test('goals + saved profile', () => {
  let s = { ...c.initialState(), meds }
  s = c.addGoalProgress(s, 'water', 8, at(29, 10)); assert.ok(c.goalDone(s, s.goals[0], at(29, 10)))
  const st = { getItem: () => JSON.stringify({ profile: { name: 'राम' } }) }; assert.equal(c.loadState(st).profile.theme, 'light'); assert.equal(c.loadState(st).profile.name, 'राम')
})
test('parseAnswer', () => {
  const r = c.parseAnswer('जाँच:\nयह 100 का नोट है।\n\nपूरी स्थिति:\nनोट साफ़ दिख रहा है।\n\nअगले कदम:\n1. सीधा पकड़ें\n2. दोबारा दिखाएँ\n\nडॉक्टर से पूछें।')
  assert.equal(r.sections.length, 3); assert.deepEqual(r.sections[2].lines, ['सीधा पकड़ें', 'दोबारा दिखाएँ']); assert.equal(r.disclaimer, 'डॉक्टर से पूछें।')
  assert.equal(c.parseAnswer('सादा जवाब\n\nनोट').sections[0].lines[0], 'सादा जवाब')
})
test('parseAnswer supports English headings and next steps', () => {
  const r = c.parseAnswer('What I see:\nA note is visible.\n\nSummary:\nThe text is clear.\n\nNext steps:\n1. Hold it steady.\n\nThis is not medical advice.')
  assert.equal(r.sections.length, 3)
  assert.deepEqual(r.sections[2].lines, ['Hold it steady.'])
  assert.equal(r.sections[2].steps, true)
  assert.equal(r.disclaimer, 'This is not medical advice.')
})
