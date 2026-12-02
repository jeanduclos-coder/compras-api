'use strict';

const { NotFoundError } = require('../errors');

/** Última rota da cadeia: nenhuma rota anterior atendeu a requisição. */
function notFound(req, res, next) {
  next(new NotFoundError(`Rota ${req.method} ${req.path} não encontrada`, { code: 'ROUTE_NOT_FOUND' }));
}

module.exports = notFound;
