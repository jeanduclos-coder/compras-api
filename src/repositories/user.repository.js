'use strict';

const database = require('./database');
const { User } = require('../models/user.model');
const { createLogger } = require('../utils/logger');

const log = createLogger('REPOSITORY', 'UserRepository');

class UserRepository {
  findById(id) {
    const user = User.fromRow(database.get('SELECT * FROM users WHERE id = ?', [id]));
    log.debug('Busca de usuário por id', { userId: id, found: user !== null });
    return user;
  }

  findByEmail(email) {
    const user = User.fromRow(database.get('SELECT * FROM users WHERE email = ?', [email]));
    log.debug('Busca de usuário por e-mail', { found: user !== null, userId: user?.id });
    return user;
  }

  /** Lança UniqueViolationError se o e-mail já existir. */
  create({ name, email, passwordHash }) {
    const createdAt = new Date().toISOString();
    const { lastInsertId } = database.run(
      'INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, createdAt],
    );
    log.debug('Usuário gravado', { userId: lastInsertId });
    return new User({ id: lastInsertId, name, email, passwordHash, createdAt });
  }
}

module.exports = new UserRepository();
