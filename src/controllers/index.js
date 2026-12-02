'use strict';

// Ordem de montagem no Express. Cada controller registra as próprias rotas e verbos HTTP.
module.exports = [
  require('./health.controller'),
  require('./docs.controller'),
  require('./auth.controller'),
  require('./product.controller'),
  require('./purchase.controller'),
];
