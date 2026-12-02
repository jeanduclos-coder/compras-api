'use strict';

const database = require('./database');
const { createLogger } = require('../utils/logger');

const log = createLogger('REPOSITORY', 'HealthRepository');

class HealthRepository {
  /** Lança erro se o banco não responder. */
  checkConnection() {
    const { responseTimeMs } = database.ping();
    log.debug('Banco respondeu ao ping', { responseTimeMs });
    return { responseTimeMs };
  }
}

module.exports = new HealthRepository();
