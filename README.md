# SIDRA BOLT AI
A warm, premium everyday AI guide for cooking, home tasks, repairs, and learning practical skills.

## Included in this release
- Golden-brown / ivory light theme and espresso / gold dark theme.
- Animated rotating editorial hero with photography, story indicators, and previous/next controls.
- Responsive mobile navigation and task experience.
- Guest mode for trying the product without an account; guest tasks are not persisted.
- Supabase email/password sign-up, sign-in, sign-out, and forgot-password email flow.
- Authenticated saved-guide history stored in Supabase with row-level security.
- Browser speech recognition for voice input (browser support and microphone permission required).
- Browser speech synthesis for reading guide steps aloud; text reading remains available.
- Image attachment and server-side OpenAI guide endpoint.

## Required environment variables
Set these in Vercel Project Settings → Environment Variables (Production and Preview as appropriate):
- `OPENAI_API_KEY`: server-only OpenAI API key.
- `OPENAI_MODEL`: optional; defaults to `gpt-4o-mini`.
- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key (never use a service-role key in the browser).

## Database setup
1. Open the Supabase project SQL Editor.
2. Run `supabase/schema.sql`.
3. In Supabase Authentication settings, configure the site URL and allowed redirect URLs for the deployed domain and local development.
4. Enable email confirmation if desired and configure a production email SMTP provider for reliable confirmation/reset delivery.

## Local development
1. Use Node.js 20.9+ (Node 22 LTS recommended).
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill in the variables.
4. `npm run dev`
5. `npm run build` before deployment.

## Important scope / production checklist
- Hero storytelling uses photographic slides and CSS transitions. Short AI-generated video clips are not generated or hosted by this repository; add licensed/self-produced video assets when available.
- Voice input/output uses the browser Web Speech APIs, not a guaranteed cross-browser service. Unsupported browsers fall back to text.
- Password reset uses Supabase's hosted email flow; configure the deployed redirect URL and reliable SMTP.
- Before public launch, configure provider-side rate limiting/quotas for the AI endpoint, monitor spend, set usage caps, verify password reset and confirmation emails, test on real mobile devices, and publish privacy/terms/contact pages. Add abuse protection/CAPTCHA if public signups attract spam.
- Do not put server API secrets in `NEXT_PUBLIC_*` variables. Never use Supabase service-role keys in the browser.
