'use strict';

const { ValidationError } = require('../errors');
const { createLogger } = require('../utils/logger');

const log = createLogger('MIDDLEWARE', 'Validate');

const LOCATIONS = ['params', 'query', 'body'];

// ['items', 0, 'quantity'] -> "items[0].quantity"
function formatPath(path) {
  return path.reduce((text, segment) => {
    if (typeof segment === 'number') return `${text}[${segment}]`;
    return text ? `${text}.${String(segment)}` : String(segment);
  }, '');
}

/**
 * Valida params, query e/ou body com schemas do zod. Em caso de sucesso, os dados já convertidos
 * ficam em req.validated.{params,query,body}; caso contrário responde 400 listando cada campo inválido.
 */
function validate(schemas) {
  return function validateRequest(req, res, next) {
    const validated = {};
    const details = [];

    for (const location of LOCATIONS) {
      const schema = schemas[location];
      if (!schema) continue;

      const result = schema.safeParse(req[location] ?? {});
      if (result.success) {
        validated[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ location, field: formatPath(issue.path), message: issue.message });
        }
      }
    }

    if (details.length > 0) {
      // Só os nomes dos campos vão para o log: os valores enviados podem ser sensíveis.
      log.warn('Validação da requisição falhou', {
        method: req.method,
        path: req.path,
        fields: details.map(({ location, field }) => (field ? `${location}.${field}` : location)),
      });
      throw new ValidationError('Dados da requisição inválidos', details);
    }

    req.validated = validated;
    next();
  };
}

module.exports = validate;
