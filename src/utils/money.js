'use strict';

// Valores monetários trafegam internamente em centavos (inteiros) para evitar erros de ponto flutuante.

function toCents(amount) {
  return Math.round(Number(amount) * 100);
}

function fromCents(cents) {
  return cents / 100;
}

module.exports = { toCents, fromCents };
