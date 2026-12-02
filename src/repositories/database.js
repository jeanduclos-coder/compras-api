'use strict';

const { performance } = require('node:perf_hooks');
const { createLogger } = require('../utils/logger');
const { DatabaseError, UniqueViolationError } = require('../errors');
const { SCHEMA } = require('./schema');

const log = createLogger('REPOSITORY', 'Database');

// O node:sqlite ainda é marcado como "experimental" no Node 22 e emite um aviso no stderr ao ser
// carregado. Suprimimos somente esse aviso; a informação é registrada no log ao iniciar o banco.
function loadSqlite() {
  const originalEmitWarning = process.emitWarning;
  process.emitWarning = function emitWarning(warning, ...args) {
    const text = typeof warning === 'string' ? warning : (warning?.message ?? '');
    if (text.includes('SQLite is an experimental feature')) return undefined;
    return originalEmitWarning.call(this, warning, ...args);
  };
  try {
    return require('node:sqlite');
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}

const { DatabaseSync } = loadSqlite();

const SQLITE_CONSTRAINT_PRIMARYKEY = 1555;
const SQLITE_CONSTRAINT_UNIQUE = 2067;

let connection = null;
let transactionDepth = 0;
const statementCache = new Map();

const compact = (sql) => {
  const text = sql.replace(/\s+/g, ' ').trim();
  return text.length > 300 ? `${text.slice(0, 297)}...` : text;
};

const elapsedMs = (startedAt) => Math.round((performance.now() - startedAt) * 100) / 100;

function normalizeParams(params) {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });
}

function getConnection() {
  if (!connection) throw new DatabaseError('Banco de dados não inicializado');
  return connection;
}

function prepare(sql) {
  let statement = statementCache.get(sql);
  if (!statement) {
    statement = getConnection().prepare(sql);
    statementCache.set(sql, statement);
  }
  return statement;
}

function translateError(error, sql) {
  if (error instanceof DatabaseError) return error;

  const message = String(error?.message ?? error);
  const isUnique =
    error?.errcode === SQLITE_CONSTRAINT_UNIQUE ||
    error?.errcode === SQLITE_CONSTRAINT_PRIMARYKEY ||
    message.startsWith('UNIQUE constraint failed');
  if (isUnique) {
    const target = message.replace(/^.*UNIQUE constraint failed:\s*/, '').trim();
    log.warn('Violação de unicidade', { sql: compact(sql), target });
    return new UniqueViolationError(target, { cause: error });
  }

  log.error('Erro ao executar SQL', { sql: compact(sql), err: error });
  return new DatabaseError('Erro ao acessar o banco de dados', { cause: error });
}

/** Cria o banco em memória e o esquema. Os dados existem apenas enquanto o processo estiver no ar. */
function init() {
  if (connection) return;

  connection = new DatabaseSync(':memory:');
  connection.exec('PRAGMA foreign_keys = ON;');
  connection.exec(SCHEMA);

  const { version } = connection.prepare('SELECT sqlite_version() AS version').get();
  const tables = connection
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  log.info('Banco de dados em memória inicializado', {
    engine: 'node:sqlite (experimental no Node 22)',
    sqliteVersion: version,
    tables,
  });
}

function close() {
  if (!connection) return;
  statementCache.clear();
  connection.close();
  connection = null;
  transactionDepth = 0;
  log.info('Conexão com o banco de dados encerrada');
}

/** INSERT / UPDATE / DELETE. Retorna { changes, lastInsertId } (lastInsertId só é válido em INSERT). */
function run(sql, params = []) {
  const startedAt = performance.now();
  try {
    const result = prepare(sql).run(...normalizeParams(params));
    const isInsert = /^\s*insert/i.test(sql);
    const outcome = {
      changes: Number(result.changes),
      lastInsertId: isInsert ? Number(result.lastInsertRowid) : null,
    };
    log.debug('SQL executado', { sql: compact(sql), ...outcome, durationMs: elapsedMs(startedAt) });
    return outcome;
  } catch (error) {
    throw translateError(error, sql);
  }
}

/** SELECT de uma linha. Retorna o objeto da linha ou null. */
function get(sql, params = []) {
  const startedAt = performance.now();
  try {
    const row = prepare(sql).get(...normalizeParams(params));
    log.debug('SQL executado', { sql: compact(sql), found: row !== undefined, durationMs: elapsedMs(startedAt) });
    return row === undefined ? null : row;
  } catch (error) {
    throw translateError(error, sql);
  }
}

/** SELECT de várias linhas. Retorna um array (possivelmente vazio). */
function all(sql, params = []) {
  const startedAt = performance.now();
  try {
    const rows = prepare(sql).all(...normalizeParams(params));
    log.debug('SQL executado', { sql: compact(sql), rows: rows.length, durationMs: elapsedMs(startedAt) });
    return rows;
  } catch (error) {
    throw translateError(error, sql);
  }
}

/**
 * Executa `work` dentro de uma transação: confirma (COMMIT) se terminar normalmente e desfaz
 * (ROLLBACK) se lançar erro. O callback precisa ser SÍNCRONO — como há uma única conexão e o Node
 * é single-thread, isso garante que nenhuma outra requisição intercale comandos na transação.
 * Chamadas aninhadas reaproveitam a transação externa.
 */
function transaction(work) {
  const db = getConnection();
  if (transactionDepth > 0) return work();

  db.exec('BEGIN');
  transactionDepth += 1;
  log.debug('Transação iniciada');
  try {
    const result = work();
    if (result && typeof result.then === 'function') {
      result.then(undefined, () => {});
      throw new TypeError('transaction() não aceita callbacks assíncronos');
    }
    db.exec('COMMIT');
    log.debug('Transação confirmada');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
      log.warn('Transação desfeita', { reason: error.message });
    } catch (rollbackError) {
      log.error('Falha ao desfazer a transação', { err: rollbackError });
    }
    throw error;
  } finally {
    transactionDepth -= 1;
  }
}

/** Verifica se o banco responde; usado pelo endpoint /health. */
function ping() {
  const startedAt = performance.now();
  get('SELECT 1 AS ok');
  return { responseTimeMs: elapsedMs(startedAt) };
}

module.exports = { init, close, run, get, all, transaction, ping };
