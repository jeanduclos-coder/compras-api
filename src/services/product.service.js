'use strict';

const productRepository = require('../repositories/product.repository');
const { NotFoundError } = require('../errors');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVICE', 'ProductService');

class ProductService {
  async list() {
    const products = productRepository.findAll();
    log.info('Produtos listados', { count: products.length });
    return products;
  }

  async getById(id) {
    const product = productRepository.findById(id);
    if (!product) {
      log.warn('Produto não encontrado', { productId: id });
      throw new NotFoundError('Produto não encontrado', { code: 'PRODUCT_NOT_FOUND' });
    }
    log.info('Produto consultado', { productId: id });
    return product;
  }
}

module.exports = new ProductService();
