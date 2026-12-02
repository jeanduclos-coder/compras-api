'use strict';

/**
 * Erro "esperado" da aplicação: carrega o status HTTP, um código estável (para clientes e testes)
 * e, opcionalmente, detalhes. Qualquer outro erro é tratado como falha inesperada (HTTP 500).
 */
class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details, cause } = {}) {
    super(message, { cause });
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

class ValidationError extends AppError {
  constructor(message = 'Dados da requisição inválidos', details) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', details });
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Não autenticado', { code = 'UNAUTHORIZED' } = {}) {
    super(message, { statusCode: 401, code });
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Recurso não encontrado', { code = 'NOT_FOUND' } = {}) {
    super(message, { statusCode: 404, code });
  }
}

class ConflictError extends AppError {
  constructor(message, { code = 'CONFLICT', details } = {}) {
    super(message, { statusCode: 409, code, details });
  }
}

class UnprocessableEntityError extends AppError {
  constructor(message, { code = 'UNPROCESSABLE_ENTITY', details } = {}) {
    super(message, { statusCode: 422, code, details });
  }
}

/** Falha de acesso a dados (camada de repositórios). Não é exposta ao cliente: vira HTTP 500. */
class DatabaseError extends Error {
  constructor(message, { cause } = {}) {
    super(message, { cause });
    this.name = this.constructor.name;
  }
}

/** Violação de UNIQUE no banco; os serviços a traduzem para o erro de negócio adequado. */
class UniqueViolationError extends DatabaseError {
  constructor(target, { cause } = {}) {
    super(`Violação de unicidade em ${target}`, { cause });
    this.target = target;
  }
}

module.exports = {
  AppError,
  ValidationError,
  UnauthorizedError,
  NotFoundError,
  ConflictError,
  UnprocessableEntityError,
  DatabaseError,
  UniqueViolationError,
};
