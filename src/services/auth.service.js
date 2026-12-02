'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const userRepository = require('../repositories/user.repository');
const { ConflictError, UnauthorizedError, UniqueViolationError } = require('../errors');
const { hashPassword, verifyPassword, getDecoyHash } = require('../utils/password');
const { maskEmail } = require('../utils/mask');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVICE', 'AuthService');

const JWT_ALGORITHM = 'HS256';

const emailAlreadyRegistered = () =>
  new ConflictError('E-mail já cadastrado', { code: 'EMAIL_ALREADY_REGISTERED' });

class AuthService {
  async register({ name, email, password }) {
    log.info('Cadastrando usuário', { email: maskEmail(email) });

    if (userRepository.findByEmail(email)) {
      log.warn('Cadastro recusado: e-mail já cadastrado', { email: maskEmail(email) });
      throw emailAlreadyRegistered();
    }

    const passwordHash = await hashPassword(password);
    try {
      const user = userRepository.create({ name, email, passwordHash });
      log.info('Usuário cadastrado', { userId: user.id });
      return user;
    } catch (error) {
      if (error instanceof UniqueViolationError) {
        // Outro cadastro com o mesmo e-mail terminou enquanto a senha estava sendo processada.
        log.warn('Cadastro recusado: e-mail já cadastrado (concorrência)', { email: maskEmail(email) });
        throw emailAlreadyRegistered();
      }
      throw error;
    }
  }

  async login({ email, password }) {
    const user = userRepository.findByEmail(email);
    // Verifica um hash mesmo quando o usuário não existe, para o tempo de resposta não revelar e-mails cadastrados.
    const passwordMatches = await verifyPassword(password, user ? user.passwordHash : await getDecoyHash());

    if (!user || !passwordMatches) {
      log.warn('Falha no login', {
        email: maskEmail(email),
        reason: user ? 'senha incorreta' : 'usuário não encontrado',
      });
      throw new UnauthorizedError('E-mail ou senha inválidos', { code: 'INVALID_CREDENTIALS' });
    }

    const accessToken = jwt.sign({ email: user.email }, config.jwt.secret, {
      algorithm: JWT_ALGORITHM,
      subject: String(user.id),
      expiresIn: config.jwt.expiresIn,
    });
    const { iat, exp } = jwt.decode(accessToken);
    log.info('Login realizado', { userId: user.id, tokenExpiresAt: new Date(exp * 1000).toISOString() });

    return { accessToken, tokenType: 'Bearer', expiresIn: exp - iat, user };
  }

  /** Valida o token JWT e devolve o usuário autenticado (sem dados sensíveis). */
  async authenticate(token) {
    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret, { algorithms: [JWT_ALGORITHM] });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        log.warn('Token expirado', { expiredAt: error.expiredAt?.toISOString() });
        throw new UnauthorizedError('Token expirado', { code: 'TOKEN_EXPIRED' });
      }
      log.warn('Token inválido', { reason: error.message });
      throw new UnauthorizedError('Token inválido', { code: 'INVALID_TOKEN' });
    }

    const userId = Number(payload.sub);
    const user = Number.isInteger(userId) ? userRepository.findById(userId) : null;
    if (!user) {
      log.warn('Token válido, mas o usuário não existe mais', { subject: payload.sub });
      throw new UnauthorizedError('Token inválido', { code: 'INVALID_TOKEN' });
    }

    return { id: user.id, name: user.name, email: user.email };
  }
}

module.exports = new AuthService();
