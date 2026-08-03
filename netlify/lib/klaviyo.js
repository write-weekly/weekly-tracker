/**
 * Klaviyo reader. Used by the /api/orders endpoint and by the scheduled
 * Slack job, so the two can never drift apart.
 */

const KLAVIYO = "https://a.klaviyo.com/api";

// Klaviyo versions its API by date. Bump KLAVIYO_REVISION in Netlify if they
// release a newer one; check https://developers.klaviyo.com/en/reference/api_overview
const REVISION = process.env.KLAVIYO_REVISION || "2025-01-15";

// Our own custom properties, written back by update.js.
const DOCS = ["Google Photos", "Mission Map", "Mission Call", "Farewell Talk", "Homecoming Talk"];
const propKey = (doc) => "wk_doc_" + doc.toLowerCase().replace(/ /g, "_");

function headers() {
  const key = process.env.KLAVIYO_API_KEY;
  if (!key) throw new Error("KLAVIYO_API_KEY is not set in Netlify environment variables");
  return {
    Authorization: `Klaviyo-API-Key ${key}`,
    accept: "application/vnd.api+json",
    revision: REVISION,
  };
}

/** Fetch every profile on a list, following Klaviyo's pagination cursor. */
async function fetchList(listId) {
  if (!listId) return [];
  const out = [];
  let url = `${KLAVIYO}/lists/${listId}/profiles?page[size]=100`;

  for (let page = 0; url && page < 25; page++) {
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Klaviyo ${res.status} on list ${listId}: ${body.slice(0, 300)}`);
    }
    const json = await res.json();
    out.push(...(json.data || []));
    url = json.links && json.links.next ? json.links.next : null;
  }
  return out;
}

/** Days between an ISO date string and today. Null if the date is missing or unparseable. */
function daysSince(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

/** Map one Klaviyo profile onto the record the dashboard renders. */
function toOrder(profile, plan) {
  const a = profile.attributes || {};
  const p = a.properties || {};

  const docs = {};
  const since = {};
  DOCS.forEach((doc) => {
    const status = p[propKey(doc)] || "Missing";
    docs[doc] = ["Missing", "Contacted", "Received"].includes(status) ? status : "Missing";
    if (docs[doc] === "Contacted") {
      const n = daysSince(p[propKey(doc) + "_at"]);
      if (n !== null) since[doc] = n;
    }
  });

  return {
    id: profile.id,
    plan,
    // Mission facts — these come from the order form and are read-only here.
    name: [p.missionary_first_name, p.missionary_last_name].filter(Boolean).join(" ").trim(),
    title: p.missionary_title || "",
    status: p.missionary_status || "",
    mEmail: p.missionary_email || "",
    fName: [a.first_name, a.last_name].filter(Boolean).join(" ").trim(),
    fEmail: a.email || "",
    relationship: p.relationship || "",
    mission: p.mission_assignment || "",
    dep: p.missionary_departure ? String(p.missionary_departure).slice(0, 10) : "",
    // Overridable — set from the dashboard when the derived date turns out wrong.
    retOverride: p.wk_return_override ? String(p.wk_return_override).slice(0, 10) : "",
    // Our workflow state.
    docs,
    since,
    cover: p.wk_cover || "Not Started",
    notes: p.wk_notes || "",
    signup: a.created ? String(a.created).slice(0, 10) : "",
    // Trial progress. Emails arrive from the Supabase pipeline; until that is
    // wired up these stay at zero and the trial shows as "collecting".
    emails: Number(p.wk_trial_emails || 0),
    sampleSent: p.wk_sample_sent ? String(p.wk_sample_sent).slice(0, 10) : null,
    converted: p.wk_converted === "true" || p.wk_converted === true,
    lastEmail: daysSince(p.wk_last_email_at),
  };
}


/** Read both lists and return one array of order records. */
async function fetchOrders() {
  const paidId = process.env.KLAVIYO_PAID_LIST_ID;
  const trialId = process.env.KLAVIYO_TRIAL_LIST_ID;

  const [paid, trial] = await Promise.all([fetchList(paidId), fetchList(trialId)]);

  // A profile on both lists has converted — treat it as paid.
  const paidIds = new Set(paid.map((p) => p.id));
  return [
    ...paid.map((p) => toOrder(p, "paid")),
    ...trial.filter((p) => !paidIds.has(p.id)).map((p) => toOrder(p, "trial")),
  ];
}

module.exports = { fetchOrders, DOCS, propKey };
