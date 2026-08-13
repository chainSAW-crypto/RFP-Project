const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const { clientOrigin } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/error.middleware');

const authRoutes = require('./routes/auth.routes');
const proposalRoutes = require('./routes/proposal.routes');
const masterProposalRoutes = require('./routes/masterProposal.routes');
const qaRoutes = require('./routes/qa.routes');
const uploadRoutes = require('./routes/upload.routes');
const convertRoutes = require('./routes/convert.routes');
const configRoutes = require('./routes/config.routes');

const app = express();

app.use(cors({ origin: clientOrigin, exposedHeaders: ['X-Conversion-Warning'] }));
// Well past express's 100kb default: a flow result for a large RFP runs
// to several hundred KB, and the default silently 413s it.
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/proposals', proposalRoutes);
app.use('/api/master-proposals', masterProposalRoutes);
app.use('/api/qa', qaRoutes);
app.use('/api/rfps', uploadRoutes);
app.use('/api/convert', convertRoutes);
app.use('/api/config', configRoutes);

// In production the built client is served from here, so the whole app is a
// single process on a single port and the frontend's API calls are same-origin
// (which is why VITE_API_URL is the relative '/api' in the deployed build).
// Absent in dev — Vite serves the client on 5173 and this just no-ops.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientDist));
// SPA fallback: any non-API path is a client route, so hand back index.html and
// let React Router resolve it. Must stay after the routes above and before
// notFound, or deep links like /proposals/:id/compliance 404 on refresh.
app.get('*', (req, res, next) => {
  // /assets/ is excluded so a missing hashed chunk 404s honestly. Falling back
  // to index.html there would hand a browser holding a stale index HTML where
  // it asked for JS, and the resulting MIME error names the wrong culprit.
  if (/^\/(api|uploads|assets)\//.test(req.path)) return next();
  res.sendFile(path.join(clientDist, 'index.html'), (err) => (err ? next() : undefined));
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
