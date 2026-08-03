/**
 * POST /api/update
 * Body: { id, changes: { "wk_doc_mission_map": "Contacted", ... } }
 *
 * Writes workflow state back onto the Klaviyo profile, so it shows up on the
 * profile page and MJ can see it without opening the dashboard.
 *
 * Only keys beginning wk_ can be written. Mission facts (departure date, names,
 * mission) come from the order form and must not be overwritten from here.
 */

const { authed, denied } = require("../lib/auth");

const KLAVIYO = "https://a.klaviyo.com/api";
const REVISION = process.env.KLAVIYO_REVISION || "2025-01-15";

exports.handler = async (event) => {
  if (!authed(event)) return denied;

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ ok: false, error: "POST only" }) };
  }

  try {
    const key = process.env.KLAVIYO_API_KEY;
    if (!key) throw new Error("KLAVIYO_API_KEY is not set");

    const { id, changes } = JSON.parse(event.body || "{}");
    if (!id) throw new Error("Missing profile id");
    if (!changes || typeof changes !== "object") throw new Error("Missing changes");

    // Guard rail: never let the dashboard edit mission facts.
    const safe = {};
    for (const [k, v] of Object.entries(changes)) {
      if (!k.startsWith("wk_")) {
        return {
          statusCode: 400,
          body: JSON.stringify({ ok: false, error: `Refusing to write "${k}" — only wk_ properties are editable here.` }),
        };
      }
      safe[k] = v;
    }

    const res = await fetch(`${KLAVIYO}/profiles/${id}`, {
      method: "PATCH",
      headers: {
        Authorization: `Klaviyo-API-Key ${key}`,
        accept: "application/vnd.api+json",
        "content-type": "application/vnd.api+json",
        revision: REVISION,
      },
      body: JSON.stringify({
        data: { type: "profile", id, attributes: { properties: safe } },
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Klaviyo ${res.status}: ${body.slice(0, 300)}`);
    }

    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true, id, written: Object.keys(safe) }),
    };
  } catch (err) {
    console.error(err);
    return {
      statusCode: 500,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: false, error: err.message }),
    };
  }
};
