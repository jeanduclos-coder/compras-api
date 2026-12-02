'use strict';

const { createLogger } = require('../utils/logger');
const { fromCents } = require('../utils/money');

const log = createLogger('MODEL', 'Purchase');

/** Linha da compra: guarda nome e preço do produto no momento da compra (histórico imutável). */
class PurchaseItem {
  constructor({ id = null, productId, productName, unitPriceCents, quantity }) {
    this.id = id;
    this.productId = productId;
    this.productName = productName;
    this.unitPriceCents = unitPriceCents;
    this.quantity = quantity;
  }

  static fromProduct(product, quantity) {
    return new PurchaseItem({
      productId: product.id,
      productName: product.name,
      unitPriceCents: product.priceCents,
      quantity,
    });
  }

  static fromRow(row) {
    return new PurchaseItem({
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      unitPriceCents: row.unit_price_cents,
      quantity: row.quantity,
    });
  }

  get subtotalCents() {
    return this.unitPriceCents * this.quantity;
  }

  toJSON() {
    return {
      productId: this.productId,
      productName: this.productName,
      unitPrice: fromCents(this.unitPriceCents),
      quantity: this.quantity,
      subtotal: fromCents(this.subtotalCents),
    };
  }
}

function assertValidDraft(userId, items) {
  const problems = [];

  if (!Number.isInteger(userId) || userId <= 0) problems.push('userId inválido');
  if (!Array.isArray(items) || items.length === 0) {
    problems.push('a compra precisa ter ao menos um item');
  } else {
    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        problems.push(`quantidade inválida para o produto ${item.productId}`);
      }
      if (!Number.isInteger(item.unitPriceCents) || item.unitPriceCents < 0) {
        problems.push(`preço inválido para o produto ${item.productId}`);
      }
    }
  }

  if (problems.length > 0) {
    log.error('Invariantes da compra violadas', { userId, problems });
    throw new Error(`Compra inválida: ${problems.join('; ')}`);
  }
}

class Purchase {
  constructor({ id = null, userId, items, totalCents, createdAt }) {
    this.id = id;
    this.userId = userId;
    this.items = items;
    this.totalCents = totalCents;
    this.createdAt = createdAt;
  }

  /** Monta uma nova compra (ainda não persistida) e calcula o total a partir dos itens. */
  static create({ userId, items }) {
    assertValidDraft(userId, items);

    const totalCents = items.reduce((sum, item) => sum + item.subtotalCents, 0);
    if (!Number.isSafeInteger(totalCents)) {
      log.error('Total da compra excede o limite numérico', { userId, itemCount: items.length });
      throw new Error('Compra inválida: total excede o limite numérico');
    }

    const purchase = new Purchase({ userId, items, totalCents, createdAt: new Date().toISOString() });
    log.debug('Compra montada', { userId, itemCount: items.length, total: purchase.total });
    return purchase;
  }

  static fromRows(purchaseRow, itemRows) {
    return new Purchase({
      id: purchaseRow.id,
      userId: purchaseRow.user_id,
      items: itemRows.map(PurchaseItem.fromRow),
      totalCents: purchaseRow.total_cents,
      createdAt: purchaseRow.created_at,
    });
  }

  get total() {
    return fromCents(this.totalCents);
  }

  toJSON() {
    return {
      id: this.id,
      userId: this.userId,
      items: this.items.map((item) => item.toJSON()),
      total: this.total,
      createdAt: this.createdAt,
    };
  }
}

module.exports = { Purchase, PurchaseItem };
