'use strict';

const config = require('../config');
const healthRepository = require('../repositories/health.repository');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVICE', 'HealthService');

class HealthService {
  /** Monta o relatório de saúde. `status` é "ok" somente se todas as verificações passarem. */
  async check() {
    let database;
    try {
      const { responseTimeMs } = healthRepository.checkConnection();
      database = { status: 'up', responseTimeMs };
    } catch (error) {
      log.error('Verificação de saúde: banco de dados indisponível', { err: error });
      database = { status: 'down' };
    }

    const healthy = database.status === 'up';
    const report = {
      status: healthy ? 'ok' : 'error',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      version: config.app.version,
      environment: config.env,
      checks: { database },
    };

    if (healthy) log.debug('Verificação de saúde concluída', { status: report.status });
    else log.warn('Verificação de saúde concluída com falhas', { status: report.status });
    return report;
  }
}

module.exports = new HealthService();
