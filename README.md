# AI Proposal Response Automation — MERN rebuild

Rebuild of the `AI_Proposal_v3.html` prototype (kept in this folder as the design
reference; older iterations are archived under `archive/old-html-versions/`).

## Architecture

```
client/   React (Vite) + React Router + React Query — talks only to the Express API
server/   Express + Mongoose — owns all CRUD, auth, uploads, job orchestration
```

The AI logic (requirement extraction, RAG matching, draft generation) is **stubbed**
behind `server/src/services/aiClient.js`. It returns mock data today. Once the real
Python AI service exists, only that one file changes — set `AI_SERVICE_URL` in
`server/.env` and `aiClient.js` will call it instead of the mock functions. Nothing
in the controllers, routes, jobs, or frontend needs to change.

## Prerequisites

- Node.js 18+
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a connection string to Atlas

## Running it

```bash
# 1. Backend
cd server
npm install          # already done if you're reading this after initial scaffold
cp .env.example .env # already done — edit MONGO_URI if not using local Mongo
npm run seed         # optional: populates sample proposals/master proposals/QA entries
npm run dev          # starts on http://localhost:5000

# 2. Frontend (separate terminal)
cd client
npm install           # already done
npm run dev           # starts on http://localhost:5173
```

Open http://localhost:5173. The Dashboard should load proposals from the API (empty
until you either run `npm run seed` in the server or upload an RFP through the UI).

## Key seams to know about

- **`server/src/services/aiClient.js`** — the only file that changes when the Python
  AI service is wired in. Contract: `extractRequirements`, `matchRequirements`,
  `generateDraft`, all taking/returning the same shapes regardless of mock vs. real.
- **`server/src/jobs/`** — `queue.js` is a deliberately minimal in-process queue
  (fire-and-forget async). Swap for BullMQ+Redis once real AI calls are slow enough
  to need real job durability; `processRfp.job.js`'s logic doesn't change.
- **`Proposal.sections[]`** (in `server/src/models/Proposal.js`) is the single shape
  every screen renders from — dashboard rows, workspace draft table, review cards,
  and the flag queue (flags are just sections with `status: 'flagged'`, not a
  separate collection).

## Known gaps (by design, not yet built)

- Auth is scaffolded (`/api/auth/register`, `/login`, JWT middleware) but no route
  currently requires it — wire `requireAuth` into routes when ready to enforce login.
- Real Python AI service integration (see `aiClient.js` above).
- Master Proposal / Q&A file uploads (document attachments) aren't wired to storage yet.
