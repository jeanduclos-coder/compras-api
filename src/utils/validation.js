'use strict';

const { z } = require('zod');

// Mensagens padrão do zod em português.
z.config(z.locales.pt());

// As mensagens não citam o nome do campo: ele já vem em "field" na resposta de erro.
const requiredOrType = (expected) => (issue) => (issue.input === undefined ? 'Campo obrigatório' : `Deve ser ${expected}`);

function text({ min = 1, max } = {}) {
  let schema = z.string({ error: requiredOrType('um texto') }).trim();
  schema = min <= 1 ? schema.min(1, 'Campo obrigatório') : schema.min(min, `Deve ter pelo menos ${min} caracteres`);
  if (max) schema = schema.max(max, `Deve ter no máximo ${max} caracteres`);
  return schema;
}

function email() {
  return z
    .string({ error: requiredOrType('um texto') })
    .trim()
    .toLowerCase()
    .min(1, 'Campo obrigatório')
    .pipe(z.email('E-mail inválido').max(254, 'Deve ter no máximo 254 caracteres'));
}

/** Regras de senha para cadastro. No login qualquer senha não vazia é aceita (ver loginPassword). */
function newPassword() {
  return z
    .string({ error: requiredOrType('um texto') })
    .min(8, 'Deve ter pelo menos 8 caracteres')
    .max(128, 'Deve ter no máximo 128 caracteres')
    .regex(/\p{L}/u, 'Deve conter pelo menos uma letra')
    .regex(/\d/, 'Deve conter pelo menos um número');
}

function loginPassword() {
  return z.string({ error: requiredOrType('um texto') }).min(1, 'Campo obrigatório').max(128, 'Deve ter no máximo 128 caracteres');
}

function integer({ min, max }) {
  return z
    .int({ error: (issue) => (issue.input === undefined ? 'Campo obrigatório' : 'Deve ser um número inteiro') })
    .min(min, `Deve ser no mínimo ${min}`)
    .max(max, `Deve ser no máximo ${max}`);
}

/** Parâmetro de rota ":id" — inteiro positivo, convertido para número. */
const idParams = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d{0,14}$/, 'Deve ser um número inteiro positivo')
    .transform(Number),
});

module.exports = { z, text, email, newPassword, loginPassword, integer, idParams };
