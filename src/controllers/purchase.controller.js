'use strict';

const express = require('express');
const purchaseService = require('../services/purchase.service');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const { z, integer, idParams } = require('../utils/validation');
const { createLogger } = require('../utils/logger');

const log = createLogger('CONTROLLER', 'PurchaseController');

const createPurchaseSchema = z.object({
  items: z
    .array(
      z.object({
        productId: integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
        quantity: integer({ min: 1, max: 1000 }),
      }),
      { error: (issue) => (issue.input === undefined ? 'Campo obrigatório' : 'Deve ser uma lista de itens') },
    )
    .min(1, 'Informe pelo menos um item')
    .max(50, 'Informe no máximo 50 itens'),
});

const router = express.Router();

// Exigem token JWT. Cada usuário enxerga somente as próprias compras.
router.post('/purchases', authenticate, validate({ body: createPurchaseSchema }), createPurchase);
router.get('/purchases', authenticate, listPurchases);
router.get('/purchases/:id', authenticate, validate({ params: idParams }), getPurchase);

async function createPurchase(req, res) {
  const { items } = req.validated.body;
  log.info('Requisição de nova compra', { userId: req.user.id, itemCount: items.length });

  const purchase = await purchaseService.create(req.user.id, items);

  log.info('Compra realizada', { purchaseId: purchase.id, total: purchase.total });
  res.status(201).location(`/purchases/${purchase.id}`).json(purchase);
}

async function listPurchases(req, res) {
  log.info('Requisição de listagem de compras', { userId: req.user.id });
  const purchases = await purchaseService.listByUser(req.user.id);
  res.status(200).json(purchases);
}

async function getPurchase(req, res) {
  const { id } = req.validated.params;
  log.info('Requisição de consulta de compra', { userId: req.user.id, purchaseId: id });
  const purchase = await purchaseService.getByIdForUser(req.user.id, id);
  res.status(200).json(purchase);
}

module.exports = router;
