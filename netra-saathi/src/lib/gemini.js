async function request(payload) {
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const result = await response.json().catch(() => ({}))
  if (response.status === 404) {
    throw new Error(payload.lang === 'en'
      ? 'Gemini is unavailable on this static deployment. A server deployment is required.'
      : 'इस static deployment पर Gemini उपलब्ध नहीं है। इसके लिए server deployment चाहिए।')
  }
  if (!response.ok) throw new Error(result.error || 'Gemini request failed.')
  return result
}

export async function askNetra({ image, wav, text, meds = [], lang = 'hi' }) {
  const { text: answer } = await request({ action: 'ask', image, wav, text, meds, lang })
  return answer
}

export async function readMedicineLabel({ image, lang = 'hi' }) {
  return request({ action: 'readLabel', image, lang })
}
