/**
 * POST /api/login   { password }   → sets the session cookie
 * POST /api/logout                 → clears it
 */
const { issue, clear, same, secret } = require("../lib/auth");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ ok: false, error: "POST only" }) };
  }

  if ((event.path || "").endsWith("logout")) {
    return {
      statusCode: 200,
      headers: { "content-type": "application/json", "set-cookie": clear() },
      body: JSON.stringify({ ok: true }),
    };
  }

  try {
    const { password } = JSON.parse(event.body || "{}");
    if (!password || !same(password, secret())) {
      // Slow failures down a little so the password can't be guessed quickly.
      await new Promise((r) => setTimeout(r, 700));
      return {
        statusCode: 401,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ok: false, error: "Wrong password" }),
      };
    }
    return {
      statusCode: 200,
      headers: { "content-type": "application/json", "set-cookie": issue() },
      body: JSON.stringify({ ok: true }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
