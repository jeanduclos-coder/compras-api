'use strict';

const express = require('express');
const authService = require('../services/auth.service');
const validate = require('../middlewares/validate.middleware');
const { z, text, email, newPassword, loginPassword } = require('../utils/validation');
const { maskEmail } = require('../utils/mask');
const { createLogger } = require('../utils/logger');

const log = createLogger('CONTROLLER', 'AuthController');

const registerSchema = z.object({
  name: text({ min: 2, max: 100 }),
  email: email(),
  password: newPassword(),
});

const loginSchema = z.object({
  email: email(),
  password: loginPassword(),
});

const router = express.Router();

// Públicas (sem autenticação)
router.post('/auth/register', validate({ body: registerSchema }), register);
router.post('/auth/login', validate({ body: loginSchema }), login);

async function register(req, res) {
  const { name, email: userEmail, password } = req.validated.body;
  log.info('Requisição de cadastro de usuário', { email: maskEmail(userEmail) });

  const user = await authService.register({ name, email: userEmail, password });

  log.info('Cadastro de usuário concluído', { userId: user.id });
  res.status(201).json(user);
}

async function login(req, res) {
  const { email: userEmail, password } = req.validated.body;
  log.info('Requisição de login', { email: maskEmail(userEmail) });

  const session = await authService.login({ email: userEmail, password });

  log.info('Login concluído', { userId: session.user.id });
  res.status(200).json(session);
}

module.exports = router;
