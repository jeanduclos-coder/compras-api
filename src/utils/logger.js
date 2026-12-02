'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const requestContext = require('./requestContext');

const LEVELS = Object.freeze({ error: 0, warn: 1, info: 2, debug: 3 });

// Cada camada grava no seu próprio arquivo. Além disso, todo evento vai para combined.log
// (visão cronológica completa) e os de nível "error" também para error.log.
const LAYER_FILES = Object.freeze({
  SERVER: 'server.log',
  CONTROLLER: 'controllers.log',
  MIDDLEWARE: 'middlewares.log',
  SERVICE: 'services.log',
  MODEL: 'models.log',
  REPOSITORY: 'repositories.log',
});
const LAYERS = Object.freeze(Object.fromEntries(Object.keys(LAYER_FILES).map((layer) => [layer, layer])));

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'authorization',
  'secret',
  'jwt',
  'cookie',
  'set-cookie',
  'apikey',
  'api_key',
]);
const MAX_DEPTH = 6;

function serializeError(error, depth) {
  const serialized = { name: error.name, message: error.message };
  if (error.code !== undefined) serialized.code = error.code;
  if (error.statusCode !== undefined) serialized.statusCode = error.statusCode;
  if (error.details !== undefined) serialized.details = sanitize(error.details, depth + 1);
  serialized.stack = error.stack;
  if (error.cause instanceof Error && depth < 2) serialized.cause = serializeError(error.cause, depth + 1);
  return serialized;
}

// Converte qualquer valor em algo seguro para JSON: trata erros, datas, BigInt e referências
// circulares, e mascara chaves sensíveis (senhas, tokens, etc.).
function sanitize(value, depth = 0, ancestors = new Set()) {
  if (value === null || value === undefined) return value;

  switch (typeof value) {
    case 'bigint':
      return value.toString();
    case 'function':
      return '[Function]';
    case 'symbol':
      return value.toString();
    case 'object':
      break;
    default:
      return value;
  }

  if (value instanceof Error) return serializeError(value, depth);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (depth >= MAX_DEPTH) return '[Truncado]';
  if (ancestors.has(value)) return '[Circular]';

  ancestors.add(value);
  try {
    if (typeof value.toJSON === 'function') return sanitize(value.toJSON(), depth + 1, ancestors);
    if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1, ancestors));

    const result = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : sanitize(item, depth + 1, ancestors);
    }
    return result;
  } finally {
    ancestors.delete(value);
  }
}

// Intervalo mínimo entre verificações de que cada arquivo de log ainda existe em disco.
const EXISTENCE_CHECK_INTERVAL_MS = 1000;

/** Arquivo de log com gravação síncrona (nada se perde se o processo cair) e rotação por tamanho. */
class LogFile {
  constructor(filePath, { maxBytes, maxFiles }) {
    this.filePath = filePath;
    this.maxBytes = maxBytes;
    this.maxFiles = maxFiles;
    this.fd = null;
    this.size = 0;
    this.failed = false;
    this.closed = false;
    this.nextExistenceCheck = Date.now() + EXISTENCE_CHECK_INTERVAL_MS;
    this.open();
  }

  open() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.fd = fs.openSync(this.filePath, 'a');
    this.size = fs.fstatSync(this.fd).size;
  }

  // Reabre o arquivo; se não der agora, fica sem descritor e tenta de novo na próxima verificação.
  tryOpen() {
    try {
      this.open();
    } catch {
      this.fd = null;
    }
  }

  // O sistema operacional permite apagar um arquivo (ou a pasta logs/) enquanto a API o mantém aberto. Sem esta
  // verificação a API continuaria gravando em um arquivo que já não existe e os logs novos "sumiriam" até reiniciar.
  // No máximo uma vez por segundo, confere se o arquivo ainda está no lugar e, se não estiver, recria-o.
  reopenIfRemoved() {
    const now = Date.now();
    if (now < this.nextExistenceCheck) return;
    this.nextExistenceCheck = now + EXISTENCE_CHECK_INTERVAL_MS;
    if (this.fd !== null && fs.existsSync(this.filePath)) return;

    if (this.fd !== null) {
      try {
        fs.closeSync(this.fd);
      } catch {
        // o descritor já era inválido; seguimos para reabrir.
      }
      this.fd = null;
    }
    this.tryOpen();
  }

  write(line) {
    if (this.failed || this.closed) return;
    try {
      this.reopenIfRemoved();
      const bytes = Buffer.byteLength(line);
      if (this.fd !== null && this.size > 0 && this.size + bytes > this.maxBytes) this.rotate();
      if (this.fd === null) return;
      fs.writeSync(this.fd, line);
      this.size += bytes;
    } catch (error) {
      this.failed = true;
      process.stderr.write(`[logger] Falha ao gravar em ${this.filePath}: ${error.message}. Gravação neste arquivo desativada.\n`);
    }
  }

  // app.log -> app.log.1 -> app.log.2 ... (o mais antigo é descartado).
  rotate() {
    fs.closeSync(this.fd);
    this.fd = null;
    try {
      for (let index = this.maxFiles - 1; index >= 1; index -= 1) {
        const from = `${this.filePath}.${index}`;
        if (fs.existsSync(from)) fs.renameSync(from, `${this.filePath}.${index + 1}`);
      }
      fs.renameSync(this.filePath, `${this.filePath}.1`);
    } catch (error) {
      // ENOENT = o arquivo foi apagado por fora; basta recriá-lo, não há o que rotacionar.
      if (error.code !== 'ENOENT') {
        this.maxBytes = Infinity;
        process.stderr.write(`[logger] Rotação de ${this.filePath} falhou (${error.message}); o arquivo continuará crescendo.\n`);
      }
    } finally {
      this.tryOpen();
    }
  }

  close() {
    this.closed = true;
    if (this.fd === null) return;
    try {
      fs.closeSync(this.fd);
    } catch {
      // nada a fazer: o processo está encerrando.
    }
    this.fd = null;
  }
}

const sinks = { combined: null, error: null, layers: new Map() };

function closeLogs() {
  sinks.combined?.close();
  sinks.error?.close();
  for (const file of sinks.layers.values()) file.close();
  sinks.combined = null;
  sinks.error = null;
  sinks.layers.clear();
}

function openSinks() {
  const { toFiles, level, dir, maxFileSizeBytes, maxFiles } = config.logging;
  if (!toFiles || level === 'silent') return;

  const options = { maxBytes: maxFileSizeBytes, maxFiles };
  try {
    sinks.combined = new LogFile(path.join(dir, 'combined.log'), options);
    sinks.error = new LogFile(path.join(dir, 'error.log'), options);
    for (const [layer, fileName] of Object.entries(LAYER_FILES)) {
      sinks.layers.set(layer, new LogFile(path.join(dir, fileName), options));
    }
  } catch (error) {
    process.stderr.write(`[logger] Não foi possível abrir os arquivos de log em ${dir}: ${error.message}. Usando apenas o console.\n`);
    closeLogs();
  }
}

openSinks();

const threshold = config.logging.level === 'silent' ? -1 : LEVELS[config.logging.level];
const useColor = Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined;
const COLORS = { error: '\u001b[31m', warn: '\u001b[33m', info: '\u001b[32m', debug: '\u001b[90m' };
const DIM = '\u001b[90m';
const RESET = '\u001b[0m';

// Um terminal fechado (ex.: "npm start | head") não deve derrubar a aplicação.
process.stdout.on('error', (error) => {
  if (error.code !== 'EPIPE') throw error;
});

function pad(value, length = 2) {
  return String(value).padStart(length, '0');
}

function formatLocalTime(date) {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
  return `${day} ${time}`;
}

function formatValue(value) {
  if (typeof value === 'string') return /^[^\s"=]+$/.test(value) ? value : JSON.stringify(value);
  return JSON.stringify(value);
}

function formatConsoleLine({ date, level, layer, component, message, fields }) {
  // Um erro serializado ("err") vai em linhas separadas; qualquer outro valor segue como chave=valor.
  const { err, ...rest } = fields;
  const hasErrorDetail = err !== null && typeof err === 'object';
  const label = level.toUpperCase().padEnd(5);
  const meta = Object.entries(hasErrorDetail ? rest : fields)
    .map(([key, value]) => `${key}=${formatValue(value)}`)
    .join(' ');

  let line = `${formatLocalTime(date)} ${useColor ? `${COLORS[level]}${label}${RESET}` : label} [${layer.padEnd(10)}] ${component}: ${message}`;
  if (meta) line += useColor ? ` ${DIM}${meta}${RESET}` : ` ${meta}`;

  if (hasErrorDetail) {
    const detail = level === 'error' && err.stack ? err.stack : `${err.name}: ${err.message}`;
    line += `\n${detail.split('\n').map((row) => `    ${row}`).join('\n')}`;
  }
  return `${line}\n`;
}

function write(level, layer, component, message, meta) {
  if (LEVELS[level] > threshold) return;

  try {
    const date = new Date();
    const context = requestContext.get();
    const fields = {};
    if (context?.requestId) fields.requestId = context.requestId;
    if (context?.userId !== undefined && context.userId !== null) fields.userId = context.userId;

    const extra = meta instanceof Error ? { err: meta } : meta;
    if (extra && typeof extra === 'object') {
      for (const [key, value] of Object.entries(sanitize(extra))) {
        if (value !== undefined) fields[key] = value;
      }
    }

    const text = String(message);
    const record = { timestamp: date.toISOString(), level, layer, component, message: text };
    for (const [key, value] of Object.entries(fields)) {
      record[key in record ? `meta_${key}` : key] = value;
    }

    const line = `${JSON.stringify(record)}\n`;
    sinks.combined?.write(line);
    sinks.layers.get(layer)?.write(line);
    if (level === 'error') sinks.error?.write(line);

    process.stdout.write(formatConsoleLine({ date, level, layer, component, message: text, fields }));
  } catch (error) {
    // Falha ao registrar log nunca pode derrubar a requisição.
    process.stderr.write(`[logger] Falha ao registrar log (${layer}/${component}): ${error.message}\n`);
  }
}

/**
 * Cria um logger vinculado a uma camada (SERVER, CONTROLLER, MIDDLEWARE, SERVICE, MODEL, REPOSITORY)
 * e a um componente (ex.: "PurchaseService"). Uso: log.info('mensagem', { chave: valor }).
 */
function createLogger(layer, component) {
  if (!LAYERS[layer]) throw new Error(`Camada de log desconhecida: ${layer}`);
  const logAt = (level) => (message, meta) => write(level, layer, component, message, meta);
  return Object.freeze({ error: logAt('error'), warn: logAt('warn'), info: logAt('info'), debug: logAt('debug') });
}

module.exports = { createLogger, closeLogs, LAYERS };
