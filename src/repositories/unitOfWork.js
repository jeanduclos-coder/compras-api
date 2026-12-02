'use strict';

const database = require('./database');

/**
 * Unidade de trabalho: os serviços usam esta função para agrupar várias operações de repositório
 * em uma única transação, sem tocar no banco diretamente. O callback deve ser síncrono.
 */
function runInTransaction(work) {
  return database.transaction(work);
}

module.exports = { runInTransaction };
