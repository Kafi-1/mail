# KAFI MAIL — Cloudflare Worker

This repository contains the outgoing-email API for KAFI MAIL. The Worker sends email through Brevo. It does **not** receive, read, or store incoming email.

## Files

- `workers.js` — Cloudflare Worker source.
- `wrangler.toml` — optional Wrangler configuration.

## Deploy the Worker

1. Open Cloudflare Dashboard → **Workers & Pages**.
2. Create a Worker named `kafi-mail-api`.
3. Open **Edit code** and replace the starter code with `workers.js`.
4. Save and deploy.

The API endpoint will look like:

`https://kafi-mail-api.<your-subdomain>.workers.dev/api/send`

## Add the Brevo API key securely

In the Worker settings, open **Variables and Secrets** and add a secret named exactly:

`BREVO_API_KEY`

Paste the Brevo API key as the secret value. Never add this key to frontend code, GitHub, or a public variable.

## Configure Worker variables

Add these as plain-text variables:

- `ALLOWED_ORIGIN` — the exact origin hosting the dashboard, for example `https://mail.example.com`. Do not include a trailing slash or page path.
- `ALLOWED_SENDERS` — comma-separated authorized sender addresses, for example `send@kafi.dev.bd,reply@kafi.dev.bd`.

Only allow sender addresses that have been verified in Brevo.

## Brevo sender verification

Authenticate each sending domain in Brevo and verify the sender identities. Publish the SPF/DKIM records Brevo provides at your DNS host. Configure DMARC as appropriate. A sender shown in the dashboard will not necessarily be accepted by Brevo until verification is complete.

## API request

Send a JSON `POST` request to `/api/send`:

```json
{
  "from": "send@kafi.dev.bd",
  "to": "recipient@example.com",
  "subject": "Hello",
  "body": "Message text"
}
```

Header: `Content-Type: application/json`

A successful response means Brevo accepted the message for processing; it does not prove that the recipient's inbox received it.

## Important frontend note

The current dashboard HTML is a separate frontend and its compose submit handler is still a placeholder. It does **not** yet call this Worker. The frontend must be connected to this API before the dashboard can send email.

## Routes

- `GET /` — basic health response.
- `POST /api/send` — send one email through Brevo.
- `OPTIONS /api/send` — CORS preflight.

No inbound email route, inbox storage, or database is included.
