'use strict';

const express = require('express');
const healthService = require('../services/health.service');
const { createLogger } = require('../utils/logger');

const log = createLogger('CONTROLLER', 'HealthController');

const router = express.Router();

// Público (sem autenticação): usado por monitoramento/orquestradores.
router.get('/health', getHealth);

async function getHealth(req, res) {
  const report = await healthService.check();
  const statusCode = report.status === 'ok' ? 200 : 503;
  log.debug('Resposta do health check', { statusCode, status: report.status });
  res.status(statusCode).json(report);
}

module.exports = router;
