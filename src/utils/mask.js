'use strict';

/** "ana.souza@example.com" -> "an***@example.com" (evita dados pessoais completos nos logs). */
function maskEmail(email) {
  if (typeof email !== 'string') return '[inválido]';
  const at = email.lastIndexOf('@');
  if (at < 1) return '[inválido]';
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}

module.exports = { maskEmail };
