// Konfigurasi PM2. Kata sandi, port, dan zona waktu dibaca dari .env.
const path = require('node:path');

module.exports = {
  apps: [
    {
      name: 'rpc',
      cwd: path.resolve(__dirname, '..'),
      script: 'server/index.ts',
      interpreter: 'node',
      node_args: '--import tsx',
      // SQLite dan pembatas login butuh tepat satu proses.
      exec_mode: 'fork',
      instances: 1,
      env: { NODE_ENV: 'production' },
    },
  ],
};
