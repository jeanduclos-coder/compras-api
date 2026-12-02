'use strict';

const database = require('./database');
const { Product } = require('../models/product.model');
const { createLogger } = require('../utils/logger');

const log = createLogger('REPOSITORY', 'ProductRepository');

class ProductRepository {
  findAll() {
    const products = database.all('SELECT * FROM products ORDER BY id').map(Product.fromRow);
    log.debug('Produtos listados', { count: products.length });
    return products;
  }

  findById(id) {
    const product = Product.fromRow(database.get('SELECT * FROM products WHERE id = ?', [id]));
    log.debug('Busca de produto por id', { productId: id, found: product !== null });
    return product;
  }

  findByIds(ids) {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(', ');
    const products = database
      .all(`SELECT * FROM products WHERE id IN (${placeholders}) ORDER BY id`, ids)
      .map(Product.fromRow);
    log.debug('Busca de produtos por ids', { requested: ids.length, found: products.length });
    return products;
  }

  create({ name, description = null, priceCents, stock }) {
    const createdAt = new Date().toISOString();
    const { lastInsertId } = database.run(
      'INSERT INTO products (name, description, price_cents, stock, created_at) VALUES (?, ?, ?, ?, ?)',
      [name, description, priceCents, stock, createdAt],
    );
    log.debug('Produto gravado', { productId: lastInsertId });
    return new Product({ id: lastInsertId, name, description, priceCents, stock, createdAt });
  }

  /** Baixa de estoque atômica: só atualiza se houver saldo suficiente. Retorna true se baixou. */
  decrementStock(id, quantity) {
    const { changes } = database.run(
      'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
      [quantity, id, quantity],
    );
    const updated = changes === 1;
    log.debug(updated ? 'Estoque baixado' : 'Baixa de estoque recusada (saldo insuficiente ou produto inexistente)', {
      productId: id,
      quantity,
    });
    return updated;
  }
}

module.exports = new ProductRepository();
