'use strict';

const requestContext = require('../utils/requestContext');

/**
 * Abre o contexto assíncrono da requisição (requestId/userId), lido pelo logger em qualquer camada.
 * Precisa vir DEPOIS do body parser: o parser retoma a cadeia a partir de eventos do stream da
 * requisição, e um contexto aberto antes dele não chegaria aos controllers.
 */
function bindRequestContext(req, res, next) {
  requestContext.run({ requestId: req.id, userId: null }, next);
}

module.exports = bindRequestContext;
