# SIDRA BOLT AI

**Your everyday AI guide.** SIDRA BOLT turns everyday questions into practical, personalised, step-by-step guidance.

## MVP features
- Responsive web experience with adaptive light/dark themes.
- Guided task interface with progress, materials, safety notes, and tips.
- Categories for cooking, DIY & repairs, home & cleaning, and beauty & care.
- Image attachment for multimodal prompts (up to 4 MB).
- Saved guides and history in browser local storage.
- Server-side AI endpoint; provider keys never need to be exposed in client code.
- Helpful error states when the AI provider is not configured or unavailable.

## Stack
- Next.js App Router, React, TypeScript
- CSS design system with responsive layouts
- OpenAI Chat Completions API through a server-side route

## Run locally
1. Install Node.js 20.9+ (Node 22 LTS recommended).
2. Install packages: `npm install`
3. Copy `.env.example` to `.env.local`.
4. Add your API key to `OPENAI_API_KEY` and optionally set `OPENAI_MODEL`.
5. Start development: `npm run dev`
6. Open http://localhost:3000

Without an API key, the interface still loads, but live guide generation reports that AI is not configured.

## Deploy to Vercel
Import this repository in Vercel, use the Next.js framework preset, and add `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`) to the project's Environment Variables for Preview and Production. Redeploy after adding variables.

## Safety and privacy notes
- API keys are read only on the server.
- Images are validated by MIME type and size before being submitted to the server.
- Saved task history is local to the current browser and is not synced between devices.
- Do not submit sensitive personal information or private images.
- AI guidance can be wrong. Follow product labels, professional guidance, and local safety requirements. For emergencies, contact local emergency services.
- Before public launch, add authentication, server-side rate limiting/quotas, privacy and terms pages, production monitoring, and a persistent database if cross-device sync is required.

## Current scope
This is an initial deployable web MVP foundation, not a finished medical or safety-critical product. Voice input, accounts, cloud-synced history, and admin management are planned follow-up features.
