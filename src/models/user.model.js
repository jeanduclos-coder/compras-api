'use strict';

class User {
  constructor({ id, name, email, passwordHash, createdAt }) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.createdAt = createdAt;
    // Não enumerável: não vaza em spreads, Object.entries nem em console.log.
    Object.defineProperty(this, 'passwordHash', { value: passwordHash, enumerable: false, writable: true });
  }

  static fromRow(row) {
    if (!row) return null;
    return new User({
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
    });
  }

  // Representação pública: nunca inclui o hash da senha.
  toJSON() {
    return { id: this.id, name: this.name, email: this.email, createdAt: this.createdAt };
  }
}

module.exports = { User };
