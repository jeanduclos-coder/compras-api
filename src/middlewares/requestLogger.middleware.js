'use strict';

const crypto = require('node:crypto');
const { createLogger } = require('../utils/logger');

const log = createLogger('MIDDLEWARE', 'RequestLogger');

// Só aceitamos um X-Request-Id vindo do cliente se tiver formato seguro (evita injeção de texto nos logs).
const SAFE_REQUEST_ID = /^[\w.:-]{8,128}$/;
// Checagens de saúde são frequentes; ficam no nível debug para não poluir o log.
const QUIET_PATHS = new Set(['/health']);

/**
 * Atribui um id a cada requisição (req.id e cabeçalho X-Request-Id) e registra o início e o fim dela,
 * com status e duração. Deve ser o primeiro middleware, para cobrir inclusive erros de parsing do corpo.
 */
function requestLogger(req, res, next) {
  const incomingId = req.get('x-request-id');
  req.id = incomingId && SAFE_REQUEST_ID.test(incomingId) ? incomingId : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);

  const startedAt = process.hrtime.bigint();
  const quiet = QUIET_PATHS.has(req.path);
  const base = { requestId: req.id, method: req.method, path: req.path };

  log[quiet ? 'debug' : 'info']('Requisição recebida', { ...base, ip: req.ip, userAgent: req.get('user-agent') });

  res.on('close', () => {
    const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 100) / 100;
    const completed = res.writableFinished;
    const status = res.statusCode;

    let level = quiet ? 'debug' : 'info';
    if (!completed || (status >= 400 && status < 500)) level = 'warn';
    else if (status >= 500) level = 'error';

    log[level](completed ? 'Requisição concluída' : 'Requisição abortada pelo cliente', {
      ...base,
      userId: req.user?.id,
      status,
      durationMs,
    });
  });

  next();
}

module.exports = requestLogger;
