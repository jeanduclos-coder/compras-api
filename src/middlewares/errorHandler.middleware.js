'use strict';

const { AppError } = require('../errors');
const { createLogger } = require('../utils/logger');

const log = createLogger('MIDDLEWARE', 'ErrorHandler');

// Erros 4xx gerados pelo Express/body-parser, com mensagens seguras e em português para o cliente.
const HTTP_ERRORS = {
  'entity.parse.failed': { code: 'INVALID_JSON', message: 'O corpo da requisição não é um JSON válido' },
  'entity.too.large': { code: 'PAYLOAD_TOO_LARGE', message: 'O corpo da requisição excede o tamanho máximo permitido' },
  'encoding.unsupported': { code: 'UNSUPPORTED_ENCODING', message: 'A codificação do corpo da requisição não é suportada' },
  'charset.unsupported': { code: 'UNSUPPORTED_CHARSET', message: 'O charset do corpo da requisição não é suportado' },
  'request.aborted': { code: 'REQUEST_ABORTED', message: 'A requisição foi interrompida antes de terminar' },
  'request.size.invalid': { code: 'INVALID_CONTENT_LENGTH', message: 'O tamanho do corpo não confere com o Content-Length' },
};

function normalize(error) {
  if (error instanceof AppError) {
    return { status: error.statusCode, code: error.code, message: error.message, details: error.details, expected: true };
  }

  const status = error?.status ?? error?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    const known = HTTP_ERRORS[error.type];
    return {
      status,
      code: known?.code ?? 'BAD_REQUEST',
      message: known?.message ?? 'Requisição inválida',
      expected: true,
    };
  }

  // Qualquer outra coisa é falha inesperada: o cliente recebe só uma mensagem genérica.
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Erro interno do servidor', expected: false };
}

/**
 * Converte qualquer erro na resposta JSON padrão { error: { code, message, details?, requestId } }.
 * Erros esperados (4xx) são registrados como warn; inesperados (5xx) como error, com stack trace.
 */
// O Express só reconhece como handler de erro a função que declara 4 parâmetros (mesmo sem usar "next").
function errorHandler(error, req, res, next) {
  const { status, code, message, details, expected } = normalize(error);
  const context = { requestId: req.id, method: req.method, path: req.path, status, code };

  if (expected) log.warn(`Requisição rejeitada: ${message}`, context);
  else log.error('Erro inesperado ao processar a requisição', { ...context, err: error });

  if (res.headersSent) {
    // Não dá mais para enviar JSON: encerra a conexão para o cliente não ficar esperando.
    res.destroy();
    return;
  }

  if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="compras-api"');

  res.status(status).json({
    error: { code, message, ...(details !== undefined && { details }), requestId: req.id },
  });
}

module.exports = errorHandler;
