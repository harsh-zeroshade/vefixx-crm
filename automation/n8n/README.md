# VeFixx n8n workflows

These workflows call VeFixx HRMS automation endpoints on a schedule. The endpoint builds the report and (with `send=1`) emails each company admin using the existing Resend setup.

## Setup

1. In Vercel, add `AUTOMATION_SECRET` (any random text, 16+ characters). Redeploy.
2. In n8n (self-hosted is free), add the environment variable `VEFIXX_AUTOMATION_SECRET` with the same value. Restart n8n.
3. In n8n: **Workflows → Import from File** and pick the JSON files in this folder.
4. Open each workflow and click **Active**.
5. Test once with **Execute Workflow**.

## Endpoints

All need the header `X-Automation-Secret: <AUTOMATION_SECRET>`.

| Endpoint | Query | What it does |
|---|---|---|
| `GET /api/automation/daily-summary` | `date=YYYY-MM-DD`, `send=1` | Attendance totals per company (punched in, late, overtime, alerts, pending leave, absent list). |
| `GET /api/automation/missing-punches` | `type=in` or `type=out`, `send=1` | `in`: active employees with no punch-in today. `out`: employees still punched in. |
| `GET /api/automation/trial-expiry` | `days=3`, `send=1` | Companies whose trial or plan ends soon (or ended in the last 7 days). |
| `GET /api/automation/pending-leaves` | `hours=24`, `send=1` | Leave requests waiting for approval longer than N hours. |

Without `send=1`, the endpoint returns JSON only. You can add an n8n node after the HTTP Request (Slack, WhatsApp, Google Sheets, Telegram) to push the same data anywhere.

## Files

| File | Schedule (IST) |
|---|---|
| `daily-attendance-summary.json` | Every day 19:00 |
| `missing-punch-reminders.json` | Mon–Sat 10:30 and 19:30 |
| `trial-expiry-reminders.json` | Every day 09:00 |
| `pending-leave-reminders.json` | Every day 10:00 |

## Security

- The secret is checked in `lib/api/automation.js`. Each endpoint returns 401 for a wrong or missing secret and 503 when `AUTOMATION_SECRET` is not set.
- Do not commit real secrets. Put them in Vercel and in the n8n environment only.
- Emails go out only to the company admin email stored on the company account.
