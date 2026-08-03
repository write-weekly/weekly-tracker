/**
 * Scheduled — runs each weekday morning (see netlify.toml).
 * Pulls the same data as the dashboard, works out what is urgent, posts to Slack.
 *
 * Only the "do this now" and "this week" bands are posted. Everything else lives
 * on the dashboard; a Slack message with twenty items gets ignored.
 */

const DOCS = ["Google Photos", "Mission Map", "Mission Call", "Farewell Talk", "Homecoming Talk"];
const DAY = 86400000;
const STALL = 14;      // days after asking before we chase again
const TRIAL_WEEKS = 6; // emails needed before a sample can be built

const INLINE = {
  "Google Photos": "Google Photos",
  "Mission Map": "mission map",
  "Mission Call": "mission call",
  "Farewell Talk": "farewell talk",
  "Homecoming Talk": "homecoming talk",
};
const firstName = (n) => (n || "").split(" ")[0];

/** Mirror of the dashboard's logic. If you change one, change the other. */
function derive(r) {
  const d = { ...r };
  const now = Date.now();
  d.total = r.title === "Elder" ? 104 : 78;

  if (r.dep) {
    const dep = new Date(r.dep + "T00:00:00").getTime();
    d.days = Math.floor((now - dep) / DAY);
    d.week = Math.floor(d.days / 7) + 1;
    const ret = r.retOverride
      ? new Date(r.retOverride + "T00:00:00").getTime()
      : dep + (r.title === "Elder" ? 728 : 546) * DAY;
    d.retDays = Math.floor((ret - now) / DAY);
    d.returned = d.retDays < 0;
    d.pre = d.days < 0;
    d.recapWeek = Math.floor(d.week / 6) * 6;
    d.recapDue = !d.returned && !d.pre && d.recapWeek >= 6 && d.week - d.recapWeek <= 1;
  }

  d.stalled = Object.entries(r.since || {})
    .filter(([k, n]) => r.docs[k] === "Contacted" && n >= STALL)
    .map(([k, n]) => ({ k, n }));
  d.notAsked = DOCS.filter((k) => (r.docs[k] || "Missing") === "Missing");
  d.overdue = d.returned && r.cover !== "Finalized";
  return d;
}

function buildLines(orders) {
  const now = [];
  const week = [];

  orders.map(derive).forEach((r) => {
    if (r.plan === "trial") {
      if ((r.emails || 0) >= TRIAL_WEEKS && !r.sampleSent)
        now.push(`*Build ${firstName(r.name)}'s free sample* — all ${TRIAL_WEEKS} emails are in`);
      return;
    }
    if (r.overdue)
      now.push(`*Finish ${firstName(r.name)}'s book* — home ${-r.retDays} days, cover is ${String(r.cover).toLowerCase()}`);
    if (r.returned)
      r.notAsked.forEach((k) =>
        now.push(`*Ask ${r.fName || "the family"} for ${firstName(r.name)}'s ${INLINE[k]}* — book can't be finished without it`)
      );
    r.stalled.forEach((s) =>
      week.push(`Follow up on ${firstName(r.name)}'s ${INLINE[s.k]} — asked ${s.n} days ago`)
    );
    if (r.recapDue) week.push(`Send ${firstName(r.name)}'s week ${r.recapWeek} transfer recap`);
  });

  return { now, week };
}

exports.handler = async () => {
  try {
    const hook = process.env.SLACK_WEBHOOK_URL;
    if (!hook) throw new Error("SLACK_WEBHOOK_URL is not set");

    const base = process.env.URL || "";
    // The scheduled run has no session cookie, so it calls the function
    // directly rather than through the password-gated /api/orders route.
    const { fetchOrders } = require("../lib/klaviyo");
    const orders = await fetchOrders();
    const data = { ok: true, count: orders.length, orders };

    const { now, week } = buildLines(data.orders);

    if (!now.length && !week.length) {
      return { statusCode: 200, body: "nothing to report" };
    }

    const blocks = [
      { type: "header", text: { type: "plain_text", text: "Weekly — what needs doing" } },
    ];
    if (now.length) {
      blocks.push({ type: "section", text: { type: "mrkdwn", text: "*Do this now*\n" + now.map((l) => "• " + l).join("\n") } });
    }
    if (week.length) {
      blocks.push({ type: "section", text: { type: "mrkdwn", text: "*This week*\n" + week.map((l) => "• " + l).join("\n") } });
    }
    blocks.push({
      type: "context",
      elements: [{ type: "mrkdwn", text: `<${base}|Open the tracker> · ${data.count} orders` }],
    });

    const post = await fetch(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: `${now.length} urgent, ${week.length} this week`, blocks }),
    });
    if (!post.ok) throw new Error(`Slack ${post.status}: ${await post.text()}`);

    return { statusCode: 200, body: `posted ${now.length + week.length} items` };
  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: err.message };
  }
};
