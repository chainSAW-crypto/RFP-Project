# AI Proposal Response Automation — MERN rebuild

Rebuild of the `AI_Proposal_v3.html` prototype (kept in this folder as the design
reference; older iterations are archived under `archive/old-html-versions/`).

## Architecture

```
client/   React (Vite) + React Router + React Query — talks only to the Express API
server/   Express + SQLite (node:sqlite) — owns all CRUD, auth, uploads, conversion and export
```

The compliance analysis itself runs **outside this app**, in a Power Automate flow in
the client's Microsoft tenant, reached through a manual OneDrive handoff — see *How
the compliance workflow works* below. This app prepares the document for that flow
and turns its output into a reviewable, exportable proposal.

## Prerequisites

- Node.js 22.5+ (uses the built-in `node:sqlite` module; Node 24 recommended)
- No database server — data lives in a single SQLite file at `server/data/app.db`

## Running it

```bash
# 1. Backend
cd server
npm install          # already done if you're reading this after initial scaffold
cp .env.example .env # already done — SQLITE_PATH defaults to data/app.db
npm run seed         # optional: populates sample proposals/master proposals/QA entries
npm run dev          # starts on http://localhost:5000

# 2. Frontend (separate terminal)
cd client
npm install           # already done
npm run dev           # starts on http://localhost:5173
```

Open http://localhost:5173. The Dashboard should load proposals from the API (empty
until you either run `npm run seed` in the server or upload an RFP through the UI).

### Configuring the OneDrive folders

Set these in `server/.env` — they are display-only links the user clicks to open
OneDrive in their own signed-in browser. The server never authenticates against
OneDrive, which is exactly why this design works without tenant consent:

```
ONEDRIVE_INPUT_FOLDER_URL=   # "Copy link" URL of the RFP Gen folder
ONEDRIVE_OUTPUT_FOLDER_URL=  # …and of the results folder
ONEDRIVE_INPUT_FOLDER_NAME=RFP Gen
HANDOFF_MIN_WAIT_MINUTES=5
```

Left empty, the wizard shows an "ask your administrator" notice instead of a dead
button, so the app still runs unconfigured.

### Trying it without the real flow

`server/src/fixtures/sampleFlowResult.json` holds real flow output. Upload any RFP,
click through to the paste step, and paste that file's contents to populate a
proposal end to end.

## How the compliance workflow works

The analysis runs in the client's own Microsoft tenant, via a Power Automate flow we
have no API access to — they declined tenant-wide Azure AD consent, and the premium
HTTP connectors that would let the flow call us are not licensed. So the OneDrive
round trip is **performed by the user**, and the app handles both ends of it:

1. **Upload** (`POST /api/rfps`) — the proposal is created in `awaiting_handoff`.
   Nothing is processed server-side. An `.xlsx` upload is converted to PDF here,
   because the flow only triggers on PDF *creation*.
2. **Handoff** — the wizard hands the user the exact PDF and a link to the shared
   `RFP Gen` folder. `POST /:id/handoff-confirmed` stamps `handoffConfirmedAt`.
3. **Wait** — the flow runs (5+ minutes, longer for large documents).
4. **Paste** (`POST /:id/import`) — the user pastes the result `.json`; it is parsed
   into `Proposal.sections`.
5. **Review** — `/proposals/:id/compliance`: edit any field, merge related
   requirements, delete rows.
6. **Export** (`GET /:id/export/xlsx`).

All wizard progress lives on the server (`job.state` + `handoffConfirmedAt`), so
closing the browser mid-handoff and reopening from the dashboard resumes in place.

### Verifying it works

```bash
cd server && npm run verify
```

Boots the real Express app on an ephemeral port against an in-memory database and
drives the whole pipeline over HTTP — ~60 assertions covering the confidence
conversion, the lenient paste repairs, the body-size limit, concurrent edits, merge
semantics and both exports. Touches neither `app.db` nor OneDrive.

## Data storage

SQLite via Node's built-in `node:sqlite` — no native module to compile and no
database server to run. **`server/src/config/db.js` is the only file that touches the
driver**, so moving to `better-sqlite3` (for an older Node) means changing the import
and the constructor there and nothing else.

Sections live in their own table rather than embedded in the proposal. That is what
makes the review table cheap and correct: editing one cell is a single-row `UPDATE`,
so two people editing different rows cannot overwrite each other, and the flag queue
is a `JOIN` rather than a scan of every proposal. An explicit `position` column
preserves the flow's row order across merges and deletes.

Records are serialised with `_id` (not `id`) and dates as ISO strings, which is
exactly what the API returned before — the frontend needed no changes.

## Key seams to know about

- **`server/src/constants/compliance.js`** — the compliance vocabulary in one place.
  Sections store the flow's native `complianceStatus` (Compliant / Partially
  Compliant / Non-Compliant / Insufficient Evidence / Needs Decision) and
  `reviewFlag`; the older `response` and `status` fields are **derived** from them so
  the flag queue and .docx export keep working. Never write those two directly.
- **`server/src/services/flowResultParser.service.js`** — everything that makes a
  hand-pasted file usable. Repairs are applied only after a strict parse fails, and
  are string-aware, so a comma inside a `reason` is never mistaken for structure.
- **`server/src/services/xlsxToPdf.service.js`** — sizes columns by their content
  rather than the sheet's declared widths (a narrow column of long URLs otherwise
  drives the row height), and registers DejaVu Sans because PDFKit's built-in
  Helvetica is WinAnsi-only and would silently mangle non-Latin text.
- **`server/src/services/aiClient.js`** — unused by the current flow, kept as the
  documented seam for a future Python AI service. `server/src/jobs/queue.js` is
  likewise kept as the BullMQ swap-point.
- **`Proposal.sections[]`** is the single shape every screen renders from. Flags are
  just sections with `status: 'flagged'` (i.e. `reviewFlag: 'Must Review'`), not a
  separate collection.

## Known gaps (by design, not yet built)

- Auth is scaffolded (`/api/auth/register`, `/login`, JWT middleware) but **no route
  requires it** — every endpoint is open, including ones that can delete every
  section of a proposal. Wire `requireAuth` in before this leaves a trusted network.
  Note the two export routes must stay unauthenticated as written, because the client
  triggers them with `window.open`, which cannot send the `Authorization` header — if
  auth lands, they need signed URLs.
- Nothing ties a pasted result file to the proposal it is pasted into. If the flow's
  output can be made to carry the source filename, validate it against `rfpFileName`.
- No undo on delete/merge — recovery is re-pasting the original JSON.
- xlsx → PDF caps at ~12 columns, and right-to-left scripts render as glyphs without
  proper bidirectional layout. Devanagari and CJK aren't covered by the bundled font;
  the converter reports which characters it had to drop rather than failing silently.
- Master Proposal / Q&A file uploads (document attachments) aren't wired to storage yet.
