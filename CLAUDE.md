# Notes for Claude

Internal order tracker for Weekly. Static `index.html` plus Netlify Functions.
Read `README.md` first.

## Hard rules

1. **Never put the Klaviyo API key in `index.html` or any client-side code.**
   It reads and writes every customer record. It lives in Netlify environment
   variables and is only ever read inside `netlify/functions/`.

2. **Only `wk_`-prefixed Klaviyo properties are writable.** Mission facts —
   `missionary_departure`, `missionary_title`, `missionary_status`,
   `mission_assignment`, names and emails — come from the order form. The
   dashboard displays them and must never write them. `update.js` enforces this;
   don't weaken that check.

3. **`daily.js` duplicates the dashboard's urgency logic.** If you change what
   counts as urgent in `index.html`, change it in `daily.js` too, or Slack and
   the dashboard will disagree.

4. **Never move the password check into the browser.** `netlify/lib/auth.js`
   gates `orders.js` and `update.js` server-side. A client-side check is not
   protection — the data would already have been sent. Don't "simplify" it.

5. **Don't add localStorage.** Anything that must survive a refresh belongs in
   Klaviyo via `/api/update`.

6. **Verify before finishing.** `node --check` every function you touch, and
   extract the inline script from `index.html` and check that too. A syntax
   error in the dashboard shows as a blank page, not an error.

## Where things are

- `index.html` — the whole dashboard, one file, inline CSS and JS
- `netlify/lib/auth.js` — password gate, session cookie
- `netlify/lib/klaviyo.js` — Klaviyo reader, shared by the endpoint and the Slack job
- `netlify/functions/orders.js` — gated endpoint returning the order list
- `netlify/functions/login.js` — sign in and out
- `netlify/functions/update.js` — writes one profile's `wk_` properties
- `netlify/functions/daily.js` — scheduled Slack post
- `netlify.toml` — redirects, schedule, headers

## Conventions

- The dashboard falls back to `DEMO` data with a yellow banner when the API
  fails. Keep that — a blank screen tells nobody anything.
- Mission length: Elder 104 weeks, Sister 78. Transfers every 6 weeks.
- Trial samples need 6 emails, however long that takes.
- Dates from Klaviyo are ISO strings; slice to `YYYY-MM-DD` before comparing.
