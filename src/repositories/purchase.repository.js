'use strict';

const database = require('./database');
const { Purchase, PurchaseItem } = require('../models/purchase.model');
const { createLogger } = require('../utils/logger');

const log = createLogger('REPOSITORY', 'PurchaseRepository');

class PurchaseRepository {
  /** Grava a compra e seus itens de forma atômica e retorna a entidade com os ids gerados. */
  create(purchase) {
    return database.transaction(() => {
      const { lastInsertId: purchaseId } = database.run(
        'INSERT INTO purchases (user_id, total_cents, created_at) VALUES (?, ?, ?)',
        [purchase.userId, purchase.totalCents, purchase.createdAt],
      );

      const items = purchase.items.map((item) => {
        const { lastInsertId } = database.run(
          `INSERT INTO purchase_items (purchase_id, product_id, product_name, unit_price_cents, quantity)
           VALUES (?, ?, ?, ?, ?)`,
          [purchaseId, item.productId, item.productName, item.unitPriceCents, item.quantity],
        );
        return new PurchaseItem({
          id: lastInsertId,
          productId: item.productId,
          productName: item.productName,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
        });
      });

      log.debug('Compra gravada', { purchaseId, userId: purchase.userId, itemCount: items.length });
      return new Purchase({
        id: purchaseId,
        userId: purchase.userId,
        items,
        totalCents: purchase.totalCents,
        createdAt: purchase.createdAt,
      });
    });
  }

  /** Compras do usuário, da mais recente para a mais antiga. */
  findByUserId(userId) {
    const purchaseRows = database.all(
      'SELECT * FROM purchases WHERE user_id = ? ORDER BY created_at DESC, id DESC',
      [userId],
    );
    if (purchaseRows.length === 0) {
      log.debug('Compras do usuário listadas', { userId, count: 0 });
      return [];
    }

    const itemRows = database.all(
      `SELECT i.* FROM purchase_items i
       JOIN purchases p ON p.id = i.purchase_id
       WHERE p.user_id = ?
       ORDER BY i.purchase_id, i.id`,
      [userId],
    );
    const itemsByPurchase = new Map();
    for (const row of itemRows) {
      if (!itemsByPurchase.has(row.purchase_id)) itemsByPurchase.set(row.purchase_id, []);
      itemsByPurchase.get(row.purchase_id).push(row);
    }

    const purchases = purchaseRows.map((row) => Purchase.fromRows(row, itemsByPurchase.get(row.id) ?? []));
    log.debug('Compras do usuário listadas', { userId, count: purchases.length });
    return purchases;
  }

  /** Busca a compra apenas se ela pertencer ao usuário informado. */
  findByIdAndUserId(id, userId) {
    const row = database.get('SELECT * FROM purchases WHERE id = ? AND user_id = ?', [id, userId]);
    if (!row) {
      log.debug('Compra não encontrada para o usuário', { purchaseId: id, userId });
      return null;
    }
    const itemRows = database.all('SELECT * FROM purchase_items WHERE purchase_id = ? ORDER BY id', [id]);
    log.debug('Compra encontrada', { purchaseId: id, userId, itemCount: itemRows.length });
    return Purchase.fromRows(row, itemRows);
  }
}

module.exports = new PurchaseRepository();
