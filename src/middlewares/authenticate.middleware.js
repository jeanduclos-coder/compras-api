'use strict';

const authService = require('../services/auth.service');
const { UnauthorizedError } = require('../errors');
const requestContext = require('../utils/requestContext');
const { createLogger } = require('../utils/logger');

const log = createLogger('MIDDLEWARE', 'Authenticate');

const BEARER_HEADER = /^Bearer\s+(\S+)$/i;

/** Exige "Authorization: Bearer <token JWT>" válido e disponibiliza o usuário em req.user. */
async function authenticate(req, res, next) {
  const header = req.get('authorization');
  if (!header) {
    log.warn('Requisição sem token de autenticação', { method: req.method, path: req.path });
    throw new UnauthorizedError('Token de autenticação não informado', { code: 'TOKEN_MISSING' });
  }

  const match = BEARER_HEADER.exec(header.trim());
  if (!match) {
    log.warn('Cabeçalho Authorization em formato inválido', { method: req.method, path: req.path });
    throw new UnauthorizedError('Cabeçalho Authorization inválido. Use: Authorization: Bearer <token>', {
      code: 'INVALID_TOKEN',
    });
  }

  req.user = await authService.authenticate(match[1]);
  requestContext.set('userId', req.user.id);
  log.debug('Requisição autenticada', { userId: req.user.id });
  next();
}

module.exports = authenticate;
