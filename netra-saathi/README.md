# Netra Saathi

A medicine reminder and accessibility companion with camera-based identification, voice interaction, goals, and emergency contact shortcuts. The interface supports Hindi and English; change languages from the header or Settings.

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `GEMINI_API_KEY` in `.env` to a newly generated key from Google AI Studio. Do not use a `VITE_` prefix: Vite would expose that key in browser code.
3. Run `npm install`, then `npm run dev`.
4. Open the local URL printed by Vite. Camera and microphone access require HTTPS except on localhost.

Gemini requests are sent through a server-side route; the key is never sent to browser code.

## Production server

Run `npm run build`, then `npm start`. The server binds to `0.0.0.0` and reads its listening port from `PORT`. Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` in the server environment. Do not upload `.env` or paste a key into client-side `VITE_` variables.

The current Embarko app is static. Gemini needs a server deployment and a server-side `GEMINI_API_KEY`; static deployments cannot provide this API route.

## Checks

- `npm test`
- `npm run build`

Alarms work only while the app tab is open and the phone screen is on. Medicine identification is not medical advice; verify medicine information with a clinician.
