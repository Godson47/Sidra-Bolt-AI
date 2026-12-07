# SIDRA BOLT AI
A warm, premium everyday AI guide for cooking, home tasks, repairs, and learning practical skills.

## Included
- Golden-brown / ivory light theme and espresso / gold dark theme.
- Animated rotating editorial hero with photography, story indicators, and previous/next controls.
- Responsive mobile navigation and task experience.
- Guest mode for trying the product without an account; guest tasks are not persisted.
- MongoDB Atlas-backed email/password accounts with secure, HTTP-only session cookies.
- Password hashing with bcrypt; single-use, expiring password-reset tokens stored as hashes.
- Authenticated saved-guide history stored in MongoDB, scoped to the signed-in user.
- Browser speech recognition for voice input and speech synthesis for reading guide steps aloud.
- Image attachment and server-side OpenAI guide endpoint.

## Configure environment variables
Set these in Vercel Project Settings → Environment Variables (Production and Preview as appropriate):
- `OPENAI_API_KEY`: server-only OpenAI API key.
- `OPENAI_MODEL`: optional; defaults to `gpt-4o-mini`.
- `MONGODB_URI`: MongoDB Atlas connection string. Keep this server-only; never use a NEXT_PUBLIC_ prefix.
- `MONGODB_DB_NAME`: optional database name; defaults to `sidra_bolt`.
- `AUTH_SECRET`: a cryptographically random secret of at least 32 characters used to sign sessions.
- `APP_URL`: the deployed site origin, e.g. `https://your-project.vercel.app`; used for password reset links.
- `RESEND_API_KEY` and `RESET_EMAIL_FROM`: required for password reset email delivery through Resend. The sender must be verified with Resend.

Generate a suitable auth secret locally with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## MongoDB Atlas setup
1. Create or select a MongoDB Atlas cluster and create a dedicated database user with read/write access only to the SIDRA database.
2. In Atlas Network Access, allow the Vercel deployment to connect. A broad 0.0.0.0/0 rule is sometimes used for quick MVP testing but is less restrictive; prefer a tighter policy when your deployment setup supports it.
3. Copy the application's connection string into MONGODB_URI. Replace the username/password placeholders and URL-encode special characters in the password.
4. Set MONGODB_DB_NAME to sidra_bolt (or your chosen database name). Collections users and saved_tasks are created automatically as records are inserted.
5. Add all required environment variables to Vercel and redeploy.

## Local development
1. Use Node.js 20.9+ (Node 22 LTS recommended).
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill in the variables.
4. `npm run dev`
5. Run `npm run build` before deployment.

## Notes and production checklist
- Password reset email delivery needs Resend configuration. Reset tokens expire after 30 minutes and are single-use.
- Hero storytelling uses photographic slides and CSS transitions. Short AI-generated video clips are not generated or hosted by this repository.
- Voice input/output uses browser Web Speech APIs; unsupported browsers fall back to text.
- Before public launch, add rate limiting and abuse protection to sign-up, reset, and AI routes; monitor AI spend; test account creation, session expiry, password reset, data isolation, and mobile/voice behavior. Publish privacy, terms, and contact pages.
- Do not commit .env.local, MongoDB credentials, OpenAI keys, Resend keys, or AUTH_SECRET to source control.
