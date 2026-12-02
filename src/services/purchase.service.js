'use strict';

const productRepository = require('../repositories/product.repository');
const purchaseRepository = require('../repositories/purchase.repository');
const { runInTransaction } = require('../repositories/unitOfWork');
const { Purchase, PurchaseItem } = require('../models/purchase.model');
const { ConflictError, NotFoundError, UnprocessableEntityError } = require('../errors');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVICE', 'PurchaseService');

// Soma as quantidades quando o mesmo produto aparece em mais de uma linha, mantendo a ordem de chegada.
function consolidateItems(requestedItems) {
  const quantities = new Map();
  for (const { productId, quantity } of requestedItems) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
}

class PurchaseService {
  /**
   * Realiza uma compra: valida produtos e estoque, baixa o estoque e grava a compra, tudo na mesma
   * transação (ou tudo é aplicado, ou nada). Os preços vêm sempre do cadastro de produtos.
   */
  async create(userId, requestedItems) {
    const items = consolidateItems(requestedItems);
    log.info('Criando compra', { userId, itemCount: items.length });

    // O callback da transação é síncrono: nenhuma outra requisição consegue intercalar operações.
    const purchase = runInTransaction(() => {
      const products = productRepository.findByIds(items.map((item) => item.productId));
      const productsById = new Map(products.map((product) => [product.id, product]));

      const missing = items.filter((item) => !productsById.has(item.productId));
      if (missing.length > 0) {
        log.warn('Compra recusada: produto(s) inexistente(s)', { userId, productIds: missing.map((item) => item.productId) });
        throw new UnprocessableEntityError('Um ou mais produtos informados não existem', {
          code: 'PRODUCT_NOT_FOUND',
          details: missing.map((item) => ({ productId: item.productId })),
        });
      }

      const unavailable = items
        .filter((item) => !productsById.get(item.productId).hasStock(item.quantity))
        .map((item) => {
          const product = productsById.get(item.productId);
          return { productId: product.id, productName: product.name, requested: item.quantity, available: product.stock };
        });
      if (unavailable.length > 0) {
        log.warn('Compra recusada: estoque insuficiente', { userId, unavailable });
        throw new ConflictError('Estoque insuficiente para um ou mais produtos', {
          code: 'INSUFFICIENT_STOCK',
          details: unavailable,
        });
      }

      for (const item of items) {
        // A baixa é condicional (só se houver saldo): segunda barreira contra estoque negativo.
        if (!productRepository.decrementStock(item.productId, item.quantity)) {
          log.error('Baixa de estoque falhou após a validação', { userId, productId: item.productId, quantity: item.quantity });
          throw new ConflictError('Estoque insuficiente para um ou mais produtos', { code: 'INSUFFICIENT_STOCK' });
        }
      }

      const draft = Purchase.create({
        userId,
        items: items.map((item) => PurchaseItem.fromProduct(productsById.get(item.productId), item.quantity)),
      });
      return purchaseRepository.create(draft);
    });

    log.info('Compra criada', {
      userId,
      purchaseId: purchase.id,
      itemCount: purchase.items.length,
      total: purchase.total,
    });
    return purchase;
  }

  async listByUser(userId) {
    const purchases = purchaseRepository.findByUserId(userId);
    log.info('Compras do usuário listadas', { userId, count: purchases.length });
    return purchases;
  }

  /** Compras de outros usuários são tratadas como inexistentes (não revela que o id existe). */
  async getByIdForUser(userId, purchaseId) {
    const purchase = purchaseRepository.findByIdAndUserId(purchaseId, userId);
    if (!purchase) {
      log.warn('Compra não encontrada', { userId, purchaseId });
      throw new NotFoundError('Compra não encontrada', { code: 'PURCHASE_NOT_FOUND' });
    }
    log.info('Compra consultada', { userId, purchaseId });
    return purchase;
  }
}

module.exports = new PurchaseService();
