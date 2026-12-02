'use strict';

const express = require('express');
const controllers = require('../controllers');
const securityHeaders = require('../middlewares/securityHeaders.middleware');
const requestLogger = require('../middlewares/requestLogger.middleware');
const bindRequestContext = require('../middlewares/requestContext.middleware');
const notFound = require('../middlewares/notFound.middleware');
const errorHandler = require('../middlewares/errorHandler.middleware');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVER', 'App');

// Lista "VERBO /rota" de todas as rotas declaradas nos controllers (apenas para o log de inicialização).
function listRoutes(routers) {
  return routers.flatMap((router) =>
    router.stack
      .filter((layer) => layer.route)
      .flatMap((layer) => Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${layer.route.path}`)),
  );
}

/** Monta a aplicação Express (sem abrir porta), o que facilita usá-la em testes automatizados. */
function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);

  app.use(securityHeaders);
  app.use(requestLogger);
  app.use(express.json({ limit: '100kb' }));
  app.use(bindRequestContext);

  // As rotas e verbos são declarados dentro de cada controller.
  for (const controller of controllers) app.use(controller);

  app.use(notFound);
  app.use(errorHandler);

  log.info('Aplicação Express configurada', { routes: listRoutes(controllers) });
  return app;
}

module.exports = { createApp };
