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
// Well past express's 100kb default: a pasted flow result for a large RFP runs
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

app.use(notFound);
app.use(errorHandler);

module.exports = app;
