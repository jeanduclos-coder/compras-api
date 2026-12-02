'use strict';

const { AsyncLocalStorage } = require('node:async_hooks');

// Guarda dados da requisição em andamento (requestId, userId) para que o logger os inclua
// automaticamente em qualquer camada, sem precisar repassá-los de função em função.
const storage = new AsyncLocalStorage();

function run(context, callback) {
  return storage.run(context, callback);
}

function get() {
  return storage.getStore();
}

function set(key, value) {
  const store = storage.getStore();
  if (store) store[key] = value;
}

module.exports = { run, get, set };
