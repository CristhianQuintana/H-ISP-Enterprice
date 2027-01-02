const LEVELS = { fatal: 0, error: 1, warn: 2, info: 3, debug: 4 };

export function createLogger(level = 'info') {
  const min = LEVELS[level] ?? LEVELS.info;

  function write(severity, message, fields = {}) {
    if ((LEVELS[severity] ?? 3) > min) return;
    const payload = {
      time: new Date().toISOString(),
      level: severity,
      service: 'whatsapp-service',
      message,
      ...sanitize(fields),
    };
    process.stdout.write(`${JSON.stringify(payload)}\n`);
  }

  return {
    fatal: (message, fields) => write('fatal', message, fields),
    error: (message, fields) => write('error', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    info: (message, fields) => write('info', message, fields),
    debug: (message, fields) => write('debug', message, fields),
  };
}

function sanitize(fields) {
  const blocked = new Set(['qr', 'token', 'authorization', 'creds', 'keys', 'body', 'text', 'message']);
  const clean = {};
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (blocked.has(key.toLowerCase())) continue;
    clean[key] = value;
  }
  return clean;
}
