'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const config = require('../config');

const scrypt = promisify(crypto.scrypt);

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;

function derive(password, salt, { cost, blockSize, parallelization }, keyLength) {
  return scrypt(password.normalize('NFKC'), salt, keyLength, {
    N: 2 ** cost,
    r: blockSize,
    p: parallelization,
    // O scrypt usa ~128 * N * r bytes; damos folga ao limite padrão do Node (32 MiB).
    maxmem: 256 * 2 ** cost * blockSize,
  });
}

// Formato: scrypt$<log2(N)>$<r>$<p>$<salt em base64>$<hash em base64>
// Os parâmetros ficam junto do hash, então o custo pode subir no futuro sem invalidar senhas já gravadas.
async function hashPassword(password) {
  const params = { cost: config.password.hashCost, blockSize: BLOCK_SIZE, parallelization: PARALLELIZATION };
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, params, KEY_LENGTH);
  return ['scrypt', params.cost, params.blockSize, params.parallelization, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(password, storedHash) {
  const parts = typeof storedHash === 'string' ? storedHash.split('$') : [];
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [, cost, blockSize, parallelization, salt, hash] = parts.map((part, index) => (index >= 1 && index <= 3 ? Number(part) : part));
  const valid =
    Number.isInteger(cost) && cost >= 4 && cost <= 20 &&
    Number.isInteger(blockSize) && blockSize >= 1 && blockSize <= 32 &&
    Number.isInteger(parallelization) && parallelization >= 1 && parallelization <= 16;
  if (!valid) return false;

  const expected = Buffer.from(hash, 'base64');
  if (expected.length === 0) return false;

  const actual = await derive(password, Buffer.from(salt, 'base64'), { cost, blockSize, parallelization }, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

// Hash de uma senha aleatória, usado para gastar o mesmo tempo de verificação quando o e-mail
// informado no login não existe (evita descobrir e-mails cadastrados pelo tempo de resposta).
let decoyHash = null;
function getDecoyHash() {
  decoyHash ??= hashPassword(crypto.randomBytes(16).toString('hex'));
  return decoyHash;
}

module.exports = { hashPassword, verifyPassword, getDecoyHash };
