'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const pkg = require('../../package.json');

const rootDir = path.resolve(__dirname, '..', '..');

// Variáveis já definidas no ambiente têm prioridade sobre as do arquivo .env.
const envFile = path.join(rootDir, '.env');
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const DEFAULT_SWAGGER_UI_ASSETS_URL = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0';

function readString(name, fallback) {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
}

function readInt(name, fallback, { min, max }) {
  const raw = readString(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Variável de ambiente ${name} inválida ("${raw}"): informe um inteiro entre ${min} e ${max}.`);
  }
  return value;
}

function readBoolean(name, fallback) {
  const raw = readString(name);
  if (raw === undefined) return fallback;
  const normalized = raw.toLowerCase();
  if (['true', '1', 'yes', 'sim'].includes(normalized)) return true;
  if (['false', '0', 'no', 'nao', 'não'].includes(normalized)) return false;
  throw new Error(`Variável de ambiente ${name} inválida ("${raw}"): use true ou false.`);
}

function readOption(name, fallback, allowed) {
  const raw = readString(name);
  if (raw === undefined) return fallback;
  const normalized = raw.toLowerCase();
  if (!allowed.includes(normalized)) {
    throw new Error(`Variável de ambiente ${name} inválida ("${raw}"): use um destes valores: ${allowed.join(', ')}.`);
  }
  return normalized;
}

function readJwtExpiresIn() {
  const raw = readString('JWT_EXPIRES_IN', '1h');
  // Número puro = segundos (a lib jsonwebtoken interpretaria a string "3600" como milissegundos).
  const value = /^\d+$/.test(raw) ? Number(raw) : raw;
  try {
    if (value === 0) throw new Error('zero');
    jwt.sign({}, 'validacao-da-configuracao', { expiresIn: value });
  } catch {
    throw new Error(
      `Variável de ambiente JWT_EXPIRES_IN inválida ("${raw}"): use segundos (ex.: 3600) ou um texto com unidade (ex.: 15m, 1h, 7d).`,
    );
  }
  return value;
}

function readSwaggerAssets() {
  const raw = readString('SWAGGER_UI_ASSETS_URL');
  if (!raw) return { url: DEFAULT_SWAGGER_UI_ASSETS_URL, useIntegrity: true };

  if (!raw.startsWith('/')) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error(`Variável de ambiente SWAGGER_UI_ASSETS_URL inválida ("${raw}"): informe uma URL http(s) ou um caminho iniciado por "/".`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`Variável de ambiente SWAGGER_UI_ASSETS_URL inválida ("${raw}"): use http ou https.`);
    }
  }
  // As hashes SRI só valem para a versão padrão; com uma URL customizada elas são desativadas.
  return { url: raw.replace(/\/+$/, ''), useIntegrity: false };
}

const env = readString('NODE_ENV', 'development');
const isProduction = env === 'production';

const configuredJwtSecret = readString('JWT_SECRET');
if (isProduction && (!configuredJwtSecret || configuredJwtSecret.length < 32)) {
  throw new Error('Em produção, defina JWT_SECRET com pelo menos 32 caracteres.');
}

const swaggerAssets = readSwaggerAssets();

const config = {
  app: {
    name: pkg.name,
    version: pkg.version,
  },
  env,
  isProduction,
  rootDir,
  server: {
    // PORT=0 deixa o sistema operacional escolher uma porta livre (útil em testes); a porta real aparece no log.
    port: readInt('PORT', 3000, { min: 0, max: 65535 }),
    host: readString('HOST', '127.0.0.1'),
  },
  jwt: {
    // Sem JWT_SECRET (somente fora de produção) um segredo aleatório é gerado a cada inicialização.
    secret: configuredJwtSecret || crypto.randomBytes(48).toString('hex'),
    isEphemeralSecret: !configuredJwtSecret,
    expiresIn: readJwtExpiresIn(),
  },
  password: {
    // Custo do scrypt = log2(N). 15 => N = 32768.
    hashCost: readInt('PASSWORD_HASH_COST', 15, { min: 10, max: 17 }),
  },
  logging: {
    level: readOption('LOG_LEVEL', isProduction ? 'info' : 'debug', ['error', 'warn', 'info', 'debug', 'silent']),
    toFiles: readBoolean('LOG_TO_FILES', true),
    dir: path.resolve(rootDir, readString('LOG_DIR', 'logs')),
    maxFileSizeBytes: readInt('LOG_MAX_FILE_SIZE_MB', 5, { min: 1, max: 1024 }) * 1024 * 1024,
    maxFiles: readInt('LOG_MAX_FILES', 3, { min: 1, max: 50 }),
  },
  seed: {
    enabled: readBoolean('SEED_DATA', true),
  },
  swagger: {
    assetsUrl: swaggerAssets.url,
    useIntegrity: swaggerAssets.useIntegrity,
  },
};

function deepFreeze(object) {
  for (const value of Object.values(object)) {
    if (value && typeof value === 'object') deepFreeze(value);
  }
  return Object.freeze(object);
}

module.exports = deepFreeze(config);
