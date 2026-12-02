'use strict';

const { createLogger } = require('../utils/logger');
const { fromCents } = require('../utils/money');

const log = createLogger('MODEL', 'Product');

class Product {
  constructor({ id, name, description = null, priceCents, stock, createdAt }) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.priceCents = priceCents;
    this.stock = stock;
    this.createdAt = createdAt;
  }

  static fromRow(row) {
    if (!row) return null;
    return new Product({
      id: row.id,
      name: row.name,
      description: row.description,
      priceCents: row.price_cents,
      stock: row.stock,
      createdAt: row.created_at,
    });
  }

  get price() {
    return fromCents(this.priceCents);
  }

  hasStock(quantity) {
    const enough = this.stock >= quantity;
    if (!enough) {
      log.debug('Estoque insuficiente', { productId: this.id, requested: quantity, available: this.stock });
    }
    return enough;
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      price: this.price,
      stock: this.stock,
      createdAt: this.createdAt,
    };
  }
}

module.exports = { Product };
