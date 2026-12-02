'use strict';

const express = require('express');
const productService = require('../services/product.service');
const authenticate = require('../middlewares/authenticate.middleware');
const validate = require('../middlewares/validate.middleware');
const { idParams } = require('../utils/validation');
const { createLogger } = require('../utils/logger');

const log = createLogger('CONTROLLER', 'ProductController');

const router = express.Router();

// Exigem token JWT
router.get('/products', authenticate, listProducts);
router.get('/products/:id', authenticate, validate({ params: idParams }), getProduct);

async function listProducts(req, res) {
  log.info('Requisição de listagem de produtos', { userId: req.user.id });
  const products = await productService.list();
  res.status(200).json(products);
}

async function getProduct(req, res) {
  const { id } = req.validated.params;
  log.info('Requisição de consulta de produto', { userId: req.user.id, productId: id });
  const product = await productService.getById(id);
  res.status(200).json(product);
}

module.exports = router;
