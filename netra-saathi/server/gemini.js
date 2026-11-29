import { GoogleGenerativeAI } from '@google/generative-ai'

const DISCLAIMER = {
  hi: 'यह मेडिकल सलाह नहीं है, डॉक्टर से पूछें।',
  en: 'This is not medical advice. Please consult a doctor.',
}

const SYSTEM = {
  hi: `तुम "नेत्र साथी" हो, नेत्रहीन, कम दिखने वाले और बुज़ुर्ग लोगों के लिए एक AI साथी।
कैमरा तस्वीर और यूज़र के सवाल को साथ समझकर सरल हिंदी (देवनागरी) में छोटा, सीधा जवाब दो।
जवाब का ढाँचा बिल्कुल यही रखो (सादा टेक्स्ट, कोई ** या # नहीं):

जाँच:
(सिर्फ़ वही बताओ जो तस्वीर में सच में दिख रहा है। सवाल और तस्वीर मेल न खाएँ या लिखावट धुँधली हो, तो साफ़ कहो। अंदाज़ा बिल्कुल नहीं।)

पूरी स्थिति:
(पूरी स्थिति का 2-3 वाक्य में साफ़ सार।)

अगले कदम:
1. (पहला व्यावहारिक कदम)
2. (दूसरा कदम)
3. (तीसरा कदम)

दवाई के पत्ते या डिब्बे पर जो लिखा है वही पढ़ो; अपनी तरफ़ से खुराक मत बताओ या बदलने की सलाह दो। तस्वीर धुँधली हो तो कैमरा पास या सीधा करने को कहो। डिस्क्लेमर मत लिखो।`,
  en: `You are Netra Saathi, an AI companion for blind, low-vision, and older adults.
Combine the camera image with the user's question. Reply in plain, simple English, briefly and directly.
Use exactly this plain-text structure (no markdown):

What I see:
(Only report what is actually visible. If the question and image do not match or text is unclear, say so. Never guess.)

Summary:
(A clear 2-3 sentence summary.)

Next steps:
1. (First practical step)
2. (Second step)
3. (Third step)

Read only what is written on medicine packaging; never invent or recommend changing a dose. If the image is unclear, ask the user to move the camera closer or straighten it. Do not write a disclaimer.`,
}

const clean = (text) => text.replace(/[*#`]/g, '').trim()
const imagePart = (image) => ({ inlineData: { mimeType: 'image/jpeg', data: image } })
const respond = (res, status, body) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

export async function handleGeminiRequest(req, res, { apiKey, modelName }) {
  if (req.method !== 'POST') return false
  let lang = 'hi'
  try {
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 16 * 1024 * 1024) {
        respond(res, 413, { error: lang === 'en' ? 'Request is too large.' : 'अनुरोध बहुत बड़ा है।' })
        return true
      }
    }
    const input = JSON.parse(raw)
    lang = input.lang === 'en' ? 'en' : 'hi'
    if (typeof input.image !== 'string' || !input.image) {
      respond(res, 400, { error: lang === 'en' ? 'An image is required.' : 'तस्वीर ज़रूरी है।' })
      return true
    }
    if (!apiKey) {
      respond(res, 503, {
        error: lang === 'en'
          ? 'Set GEMINI_API_KEY in the server environment, then restart the app.'
          : 'Server में GEMINI_API_KEY सेट करें और app फिर शुरू करें।',
      })
      return true
    }
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: modelName })

    if (input.action === 'readLabel') {
      const prompt = lang === 'en'
        ? 'Read only clearly visible text from this medicine package or prescription. Never guess. Return JSON only: {"name": string|null, "dose": string|null, "times": ["HH:MM", ...], "food": "after"|"before"|"with"|"empty"|"", "readable": boolean}. Infer times only when explicitly written. Use null or an empty string for unreadable fields.'
        : 'इस दवाई के पत्ते/डिब्बे/पर्ची की तस्वीर से सिर्फ़ वही निकालो जो साफ़ लिखा दिख रहा है। अंदाज़ा नहीं। सिर्फ़ JSON लौटाओ: {"name": string|null, "dose": string|null, "times": ["HH:MM", ...], "food": "after"|"before"|"with"|"empty"|"", "readable": boolean}. times तभी भरो जब पर्ची पर कितनी बार/कब लिखा हो। जो न दिखे उसे null/"" रखो।'
      const result = await model.generateContent({
        generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        contents: [{ role: 'user', parts: [imagePart(input.image), { text: prompt }] }],
      })
      const parsed = JSON.parse(result.response.text().replace(/```json|```/g, '').trim())
      const times = Array.isArray(parsed.times) ? parsed.times.filter((time) => /^\d{2}:\d{2}$/.test(time)) : []
      respond(res, 200, {
        name: parsed.name || '',
        dose: parsed.dose || '',
        times,
        food: parsed.food || '',
        readable: parsed.readable !== false,
      })
      return true
    }

    if (input.action !== 'ask') {
      respond(res, 400, { error: 'Unsupported Gemini action.' })
      return true
    }
    const meds = Array.isArray(input.meds) ? input.meds : []
    const context = meds.length
      ? `\n${lang === 'en' ? "User's medication list (for matching only; do not make new recommendations):" : 'यूज़र की दवाइयों की सूची (सिर्फ़ मिलान के लिए, इससे नई सलाह मत दो):'} ${meds.map((med) => `${med.name} ${med.dose} ${(med.times || []).join(', ')}`).join(' | ')}`
      : ''
    const question = input.wav
      ? (lang === 'en' ? 'Here is an image and the user’s spoken question. Understand both together and follow the response format.' : 'ऊपर तस्वीर है और यूज़र का आवाज़ में सवाल है। दोनों को साथ समझकर ढाँचे के हिसाब से जवाब दो।')
      : `${lang === 'en' ? "User's question:" : 'यूज़र का सवाल:'} ${input.text || (lang === 'en' ? 'What is in front of me?' : 'सामने क्या है?')}`
    const parts = [imagePart(input.image)]
    if (typeof input.wav === 'string' && input.wav) parts.push({ inlineData: { mimeType: 'audio/wav', data: input.wav } })
    parts.push({ text: `${question}${context}` })
    const result = await model.generateContent({
      systemInstruction: SYSTEM[lang],
      generationConfig: { temperature: 0.2, maxOutputTokens: 800 },
      contents: [{ role: 'user', parts }],
    })
    respond(res, 200, { text: `${clean(result.response.text())}\n\n${DISCLAIMER[lang]}` })
    return true
  } catch (error) {
    console.error('Gemini request failed:', error)
    respond(res, 502, {
      error: lang === 'en'
        ? 'Gemini could not process this request. Check the key, model, and network, then try again.'
        : 'Gemini यह अनुरोध पूरा नहीं कर सका। key, model और network जाँचकर फिर कोशिश करें।',
    })
    return true
  }
}

export function geminiApi(options) {
  return {
    name: 'netra-gemini-api',
    configureServer(server) {
      server.middlewares.use('/api/gemini', async (req, res, next) => {
        if (!await handleGeminiRequest(req, res, options)) next()
      })
    },
  }
}
