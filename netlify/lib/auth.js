/**
 * Shared password gate.
 *
 * The check happens here, on the server, before any customer data is returned.
 * A password checked in the browser would be worthless — the data would already
 * have been sent.
 */
const crypto = require("crypto");

const COOKIE = "wk_session";
const DAYS = 30;

function secret() {
  const s = process.env.DASH_PASSWORD;
  if (!s) throw new Error("DASH_PASSWORD is not set in Netlify environment variables");
  return s;
}

function sign(expiry) {
  return crypto.createHmac("sha256", secret()).update(String(expiry)).digest("hex");
}

/** Constant-time compare so an attacker can't learn the password a character at a time. */
function same(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  if (A.length !== B.length) return false;
  return crypto.timingSafeEqual(A, B);
}

function issue() {
  const exp = Date.now() + DAYS * 86400000;
  const token = `${exp}.${sign(exp)}`;
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DAYS * 86400}`;
}

function clear() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

/** True if the request carries a cookie we issued and it hasn't expired. */
function authed(event) {
  const raw = (event.headers && (event.headers.cookie || event.headers.Cookie)) || "";
  const hit = raw.split(";").map((c) => c.trim()).find((c) => c.startsWith(COOKIE + "="));
  if (!hit) return false;

  const [exp, sig] = hit.slice(COOKIE.length + 1).split(".");
  if (!exp || !sig) return false;
  if (Number(exp) < Date.now()) return false;

  try {
    return same(sig, sign(exp));
  } catch {
    return false;
  }
}

const denied = {
  statusCode: 401,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ ok: false, error: "Not signed in", needsLogin: true }),
};

module.exports = { authed, issue, clear, same, secret, denied };
