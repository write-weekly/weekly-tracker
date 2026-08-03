/**
 * GET /api/orders
 *
 * Returns the order list for the dashboard. Password-gated: without a valid
 * session cookie this returns 401 and no customer data at all.
 */
const { authed, denied } = require("../lib/auth");
const { fetchOrders } = require("../lib/klaviyo");

exports.handler = async (event) => {
  if (!authed(event)) return denied;

  try {
    const orders = await fetchOrders();
    return {
      statusCode: 200,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
      body: JSON.stringify({ ok: true, count: orders.length, orders }),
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
