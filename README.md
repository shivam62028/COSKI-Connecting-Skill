# COSKI — Connecting Skills

COSKI is a learning network prototype with skill shorts, tutor profiles, courses, and skill checks. Learners can use email OTP or Google sign-in, and profile and course data is stored in Azure Cosmos DB.

## Deploy on Vercel

The `main` branch is connected to the Vercel project. `vercel.json` serves `app/` and routes `/api/*` to the Node.js function in `api/vercel.js`.

Set these **Production** environment variables in Vercel before deploying:

| Variable | Purpose |
| --- | --- |
| `APP_ORIGIN` | Exact public origin, such as `https://coski-azure.vercel.app` |
| `AUTH_SECRET` | Secret used to hash OTP codes |
| `COSMOS_CONNECTION_STRING` | Azure Cosmos DB connection string |
| `GOOGLE_CLIENT_ID` | Google OAuth Web client ID |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | SMTP delivery settings |
| `SMTP_READY` | `true` to enable email OTP |

Add the Vercel origin under **Authorized JavaScript origins** for the same Google OAuth Web client. If SMTP IP restrictions are enabled, allow the sending server's IP in the email provider; Vercel outbound IPs can change, so a fixed egress or an email API designed for serverless hosting is preferable for reliable production OTP.

## Local development

The frontend is static HTML, CSS, and JavaScript in `app/`. The backend source is shared by Azure Functions (`api/src/`) and Vercel (`api/vercel.js`). Never commit `.env` files or service keys.
