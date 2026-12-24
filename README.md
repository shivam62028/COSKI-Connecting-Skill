# COSKI — Connecting Skills

COSKI is a learning network where members post skill videos, tutors publish profiles and course listings, and learners connect. Learners can use email OTP or Google sign-in. Profiles and courses are stored in Neon Postgres through Vercel, and videos are stored in Vercel Blob. The feed contains approved member uploads only; no sample lessons, tutors, or courses are seeded.

Tutors can attach an optional long MP4 lesson while publishing a course and use **Add long video** on an existing course to add more. Each upload is tied to that tutor's course and appears in the course after screening or reviewer approval. Lessons are public when approved; paid enrollment and checkout are not available yet, even when a course has a listed price.

On mobile, Videos is a full-screen vertical feed. Signed-in members can like, comment, invite another COSKI member by email, accept connection requests, and share a video to an accepted connection's inbox. The Android app shows the live portal, so changes to `app/` reach it without an update. The portal calls the app through `window.CoskiApp` (see `Bridge` in `android/src/MainActivity.java`). An internet connection is required to watch member videos; the previous bundled sample offline lessons have been removed. `app/downloads/COSKI-Android.apk` is the installable Android build. To release a new one, raise `versionCode` in `android/AndroidManifest.xml`, run `android/build.ps1` on the computer that holds the signing key, and copy `android/build/COSKI.apk` over it. The same script creates the Play Store bundle. `app/.well-known/assetlinks.json` lets shared links open in the app; if Google Play re-signs the app, add Play's certificate fingerprint there too.

## Brand assets

- Use `app/coski-mark.svg` for the site icon and favicon, and `app/coski-wordmark.svg` for the COSKI name.
- Use `app/coski-logo.svg` or the transparent `app/coski-logo.png` on light backgrounds.
- The Instagram avatar (`app/coski-instagram.png`, 1080 × 1080) and home screen icon (`app/coski-touch.png`) use `app/coski-social.svg`.
- Use `app/coski-share.png` for landscape link previews.

The COSKI wordmark has a coral play button in its O to represent short video lessons. The square mark uses the same play symbol for app icons and the Instagram profile. The logo uses navy `#14263e`, coral `#ff8058`, and pale blue `#def3ff`.

## Launch capacity

Account and profile records are stored in Neon Postgres; video files are stored in Vercel Blob, with metadata in Postgres. The video feed loads 20 records at a time and supports additional pages. The code currently permits 30 MB per short, so 1,000 maximum-size shorts require about 30 GB of Blob storage. Check the current [Vercel Blob limits](https://vercel.com/docs/vercel-blob/usage-and-pricing), [Neon plan limits](https://neon.com/pricing), and [Brevo email quota](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) before a public launch. A 1,000-person campaign needs capacity planning for video storage, viewing bandwidth, and one-time code delivery; successful operation at that load has not been load tested.

## Deploy on Vercel

The `main` branch is connected to the Vercel project. `vercel.json` serves `app/` and routes `/api/*` to the Node.js function in `api/vercel.js`.

Set these **Production** environment variables in Vercel before deploying:

| Variable | Purpose |
| --- | --- |
| `APP_ORIGIN` | Exact public origin, such as `https://coski-azure.vercel.app` |
| `AUTH_SECRET` | Secret used to hash OTP codes |
| `DATABASE_URL` | Neon Postgres connection string |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob private store token |
| `GOOGLE_CLIENT_ID` | Google OAuth Web client ID |
| `SMTP_FROM` | Sender address verified in Brevo |
| `BREVO_API_KEY` | Brevo API key with Transactional email Send permission; preferred for Vercel OTP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_READY` | Optional SMTP fallback; `SMTP_READY=true` enables it when no API key is set |

Add the Vercel origin under **Authorized JavaScript origins** for the same Google OAuth Web client. For email OTP on Vercel, use Brevo's transactional email API and keep the API key server-side. SMTP IP restrictions can block Vercel's changing outbound IPs.

## Local development

The frontend is static HTML, CSS, and JavaScript in `app/`. The backend runs on Vercel through `api/vercel.js`. Create the `coski_documents` table with `kind TEXT NOT NULL`, `id TEXT NOT NULL`, `doc JSONB NOT NULL`, and `PRIMARY KEY(kind,id)` before first use. Never commit `.env` files or service keys.
