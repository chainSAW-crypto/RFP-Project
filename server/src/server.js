const app = require('./app');
const connectDB = require('./config/db');
const { port, host } = require('./config/env');

function start() {
  connectDB();
  app.listen(port, host, () => console.log(`[server] listening on http://${host}:${port}`));
}

try {
  start();
} catch (err) {
  console.error('[server] failed to start:', err);
  process.exit(1);
}
