'use strict';

const authService = require('../services/auth.service');
const purchaseService = require('../services/purchase.service');
const productRepository = require('../repositories/product.repository');
const { toCents } = require('../utils/money');
const { createLogger } = require('../utils/logger');

const log = createLogger('SERVER', 'Seed');

// Todos os usuários de teste usam esta senha (documentada no README).
const TEST_PASSWORD = 'Senha@123';

const USERS = [
  { name: 'Ana Souza', email: 'ana.souza@example.com', password: TEST_PASSWORD },
  { name: 'Bruno Lima', email: 'bruno.lima@example.com', password: TEST_PASSWORD },
  { name: 'Carla Mendes', email: 'carla.mendes@example.com', password: TEST_PASSWORD }, // sem compras (lista vazia)
];

// Estoques pensados para testes: o Azeite tem poucas unidades e o Chocolate está esgotado.
const PRODUCTS = [
  { name: 'Arroz Branco Tipo 1 5kg', description: 'Pacote de arroz branco tipo 1 com 5kg.', price: 29.9, stock: 100 },
  { name: 'Feijão Carioca 1kg', description: 'Feijão carioca tipo 1, pacote de 1kg.', price: 8.49, stock: 150 },
  { name: 'Café Torrado e Moído 500g', description: 'Café torrado e moído, embalagem a vácuo de 500g.', price: 18.9, stock: 80 },
  { name: 'Leite Integral 1L', description: 'Leite UHT integral, caixa de 1 litro.', price: 5.29, stock: 200 },
  { name: 'Açúcar Refinado 1kg', description: 'Açúcar refinado, pacote de 1kg.', price: 4.99, stock: 120 },
  { name: 'Óleo de Soja 900ml', description: 'Óleo de soja refinado, garrafa de 900ml.', price: 7.79, stock: 90 },
  { name: 'Macarrão Espaguete 500g', description: 'Macarrão espaguete de sêmola, pacote de 500g.', price: 4.59, stock: 140 },
  { name: 'Detergente Líquido 500ml', description: 'Detergente líquido neutro, frasco de 500ml.', price: 2.89, stock: 180 },
  { name: 'Papel Higiênico 12 rolos', description: 'Papel higiênico folha dupla, pacote com 12 rolos.', price: 21.9, stock: 60 },
  { name: 'Azeite Extra Virgem 500ml', description: 'Azeite de oliva extra virgem, garrafa de 500ml.', price: 39.9, stock: 6 },
  { name: 'Chocolate Edição Limitada 300g', description: 'Chocolate ao leite, edição limitada de 300g.', price: 24.9, stock: 0 },
];

const PURCHASES = [
  {
    userEmail: 'ana.souza@example.com',
    items: [
      { product: 'Arroz Branco Tipo 1 5kg', quantity: 2 },
      { product: 'Feijão Carioca 1kg', quantity: 3 },
      { product: 'Café Torrado e Moído 500g', quantity: 1 },
    ],
  },
  {
    userEmail: 'bruno.lima@example.com',
    items: [
      { product: 'Leite Integral 1L', quantity: 6 },
      { product: 'Macarrão Espaguete 500g', quantity: 2 },
      { product: 'Detergente Líquido 500ml', quantity: 1 },
    ],
  },
  {
    userEmail: 'ana.souza@example.com',
    items: [
      { product: 'Azeite Extra Virgem 500ml', quantity: 1 },
      { product: 'Papel Higiênico 12 rolos', quantity: 2 },
    ],
  },
];

/**
 * Carrega usuários, produtos e compras de teste. Passa pelos mesmos serviços usados pela API
 * (hash de senha, validação de estoque, cálculo de total), então os dados nascem consistentes.
 * A ordem é sequencial de propósito: assim os ids gerados são sempre os mesmos.
 */
async function seedDatabase() {
  log.info('Carregando dados de teste');

  const usersByEmail = new Map();
  for (const data of USERS) {
    const user = await authService.register(data);
    usersByEmail.set(user.email, user);
  }

  const productsByName = new Map();
  for (const { name, description, price, stock } of PRODUCTS) {
    const product = productRepository.create({ name, description, priceCents: toCents(price), stock });
    productsByName.set(product.name, product);
  }

  for (const { userEmail, items } of PURCHASES) {
    await purchaseService.create(
      usersByEmail.get(userEmail).id,
      items.map(({ product, quantity }) => ({ productId: productsByName.get(product).id, quantity })),
    );
  }

  log.info('Dados de teste carregados', {
    users: USERS.length,
    products: PRODUCTS.length,
    purchases: PURCHASES.length,
  });
}

module.exports = { seedDatabase };
