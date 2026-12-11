/**
 * KAFI MAIL — Cloudflare Worker
 * Endpoint: POST /api/send
 *
 * Required Worker secret:
 *   BREVO_API_KEY
 *
 * Optional Worker variables:
 *   ALLOWED_ORIGIN   = https://your-mail-dashboard.pages.dev
 *   ALLOWED_SENDERS = send@kafi.dev.bd,reply@kafi.dev.bd
 *
 * Never put BREVO_API_KEY in frontend code or commit it to GitHub.
 */

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowedOrigin = (env.ALLOWED_ORIGIN || "").trim();

  const allow = allowedOrigin
    ? (origin === allowedOrigin ? allowedOrigin : "")
    : origin;

  return {
    "access-control-allow-origin": allow,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...cors },
  });
}

function validEmail(value) {
  return typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function cleanText(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = getCorsHeaders(request, env);

    if (request.method === "OPTIONS") {
      if (env.ALLOWED_ORIGIN &&
          request.headers.get("Origin") !== env.ALLOWED_ORIGIN) {
        return json({ success: false, error: "Origin not allowed." }, 403, cors);
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/") {
      return json({
        service: "KAFI MAIL API",
        status: "online",
        endpoint: "POST /api/send",
      }, 200, cors);
    }

    if (url.pathname !== "/api/send") {
      return json({ success: false, error: "Not found." }, 404, cors);
    }

    if (request.method !== "POST") {
      return json({ success: false, error: "Method not allowed. Use POST." }, 405, {
        ...cors, allow: "POST, OPTIONS",
      });
    }

    if (env.ALLOWED_ORIGIN &&
        request.headers.get("Origin") !== env.ALLOWED_ORIGIN) {
      return json({ success: false, error: "Origin not allowed." }, 403, cors);
    }

    if (!env.BREVO_API_KEY) {
      return json({ success: false, error: "Worker secret BREVO_API_KEY is missing." }, 500, cors);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ success: false, error: "Request body must be valid JSON." }, 400, cors);
    }

    const from = cleanText(payload.from, 254).toLowerCase();
    const to = cleanText(payload.to, 254).toLowerCase();
    const subject = cleanText(payload.subject, 200);
    const body = typeof payload.body === "string" ? payload.body.trim() : "";

    if (!validEmail(from) || !validEmail(to) || !subject || !body) {
      return json({
        success: false,
        error: "Valid from, to, subject and body fields are required.",
      }, 400, cors);
    }

    if (body.length > 50000) {
      return json({ success: false, error: "Message body is too long (50,000 characters maximum)." }, 413, cors);
    }

    const allowedSenders = (env.ALLOWED_SENDERS || "")
      .split(",")
      .map(value => value.trim().toLowerCase())
      .filter(Boolean);

    if (allowedSenders.length && !allowedSenders.includes(from)) {
      return json({ success: false, error: "This sender address is not allowed by the Worker." }, 403, cors);
    }

    const brevoPayload = {
      sender: { name: "KAFI MAIL", email: from },
      to: [{ email: to }],
      subject,
      textContent: body,
    };

    let providerResponse;
    try {
      providerResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "accept": "application/json",
          "content-type": "application/json",
          "api-key": env.BREVO_API_KEY,
        },
        body: JSON.stringify(brevoPayload),
      });
    } catch {
      return json({ success: false, error: "Could not connect to the email provider. Try again." }, 502, cors);
    }

    const responseText = await providerResponse.text();
    let providerData = {};
    try {
      providerData = responseText ? JSON.parse(responseText) : {};
    } catch {
      providerData = {};
    }

    if (!providerResponse.ok) {
      const providerMessage = cleanText(
        providerData.message || providerData.code || "Email provider rejected the request.",
        300
      );
      return json({
        success: false,
        error: providerMessage,
        providerStatus: providerResponse.status,
      }, 502, cors);
    }

    return json({
      success: true,
      message: "Email accepted by Brevo.",
      messageId: providerData.messageId || null,
    }, 200, cors);
  },
};
