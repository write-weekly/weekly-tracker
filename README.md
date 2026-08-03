# Weekly — Order Tracker

Internal dashboard. Reads customer and mission data from Klaviyo, tracks what's
been collected for each book, and posts what needs doing to Slack each morning.

Hosted on Netlify. Nothing to install, nothing to run locally.

---

## Setting it up

### 1. Get a Klaviyo private API key

Klaviyo → Settings → API keys → Create private key.

Give it **read and write access to Profiles** and **read access to Lists**. It
does not need anything else.

### 2. Find your two list IDs

Klaviyo → Lists & segments → open a list. The ID is in the URL, six characters.

You need the list of paying customers and the list of free-trial sign-ups.

### 3. Add them to Netlify

Project configuration → Environment variables:

| Variable | What it is |
|---|---|
| `KLAVIYO_API_KEY` | The private key from step 1 |
| `KLAVIYO_PAID_LIST_ID` | Paying customers list |
| `KLAVIYO_TRIAL_LIST_ID` | Free-trial list |
| `SLACK_WEBHOOK_URL` | Slack incoming webhook for the daily post |
| `DASH_PASSWORD` | Shared password for the dashboard |
| `KLAVIYO_REVISION` | Optional. Defaults to `2025-01-15` |

**These never go in the repo.** The API key can read and write every customer
record you have. It lives only in Netlify, and only the functions can see it.

### 4. Deploy

Netlify builds on every push. Open the site — if the key is missing or wrong,
you'll get a yellow banner and sample data rather than a blank screen.

---

## How it fits together

```
Browser  →  /api/orders  →  Klaviyo          (read)
Browser  →  /api/update  →  Klaviyo          (write)
Scheduled →  daily        →  Slack            (each weekday 8am Mountain)
```

The browser never talks to Klaviyo. It talks to our functions, which hold the key.

---

## What lives where

**Klaviyo owns the mission facts.** Missionary name, departure date, Elder or
Sister, mission assignment, family contact. These come from the order form and
the dashboard treats them as read-only.

**The dashboard owns the workflow state**, written back to Klaviyo as custom
properties prefixed `wk_`:

| Property | Meaning |
|---|---|
| `wk_doc_google_photos` etc. | `Missing` / `Contacted` / `Received` |
| `wk_doc_*_at` | Date we asked, so we can tell when a chase has gone quiet |
| `wk_cover` | Book cover stage |
| `wk_return_override` | Real return date, when the derived one is wrong |
| `wk_trial_emails` | Emails received on a free trial |
| `wk_sample_sent` | Date the sample went out |
| `wk_converted` | Trial became a paying order |
| `wk_notes` | Free text |

`update.js` refuses to write anything not starting `wk_`, so the dashboard can
never overwrite a departure date.

---

## Things worth knowing

**Return dates are derived**, not stored: departure + 104 weeks for an Elder,
78 for a Sister. Missionaries come home early, extend, and get reassigned, so
set `wk_return_override` when you know the real date. The override always wins.

**Trials count emails, not weeks.** A missionary who misses two weeks takes
eight weeks to finish a six-week trial. Expiring on elapsed time would kill a
live trial.

**Email counts aren't wired up yet.** `wk_trial_emails` comes from the Supabase
pipeline that turns forwarded emails into books. Until that's connected, trials
show as collecting with zero emails.

---

## Password

One shared password, set as `DASH_PASSWORD`. The check happens **in the
functions, not the browser**: without a valid session cookie, `/api/orders`
returns 401 and no customer data at all. The page itself is public but empty.

A password checked in client-side JavaScript would be worthless — the data
would already have been sent to the browser before the check ran.

Signing in lasts 30 days. "Sign out" is top-right. To lock everyone out, change
`DASH_PASSWORD` in Netlify; every existing session dies immediately, because the
cookie is signed with the password itself.

## To do

- Supabase connection for email counts.
- Snoozes and personal to-dos are held in the page and vanish on refresh.
