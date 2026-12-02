'use strict';

const http = require('node:http');

let config;
try {
  config = require('../config');
} catch (error) {
  // O logger depende da configuração, então um erro aqui só pode ser mostrado no console.
  console.error(`[config] ${error.message}`);
  process.exit(1);
}

const { createLogger, closeLogs } = require('../utils/logger');
const database = require('../repositories/database');

const log = createLogger('SERVER', 'Server');

const SHUTDOWN_GRACE_MS = 5000;

let httpServer = null;

function listen(app) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.once('error', reject);
    server.listen(config.server.port, config.server.host, () => {
      server.off('error', reject);
      server.on('error', (error) => log.error('Erro no servidor HTTP', { err: error }));
      resolve(server);
    });
  });
}

/** Inicializa o banco em memória, carrega os dados de teste e abre a porta HTTP. */
async function start() {
  log.info('Iniciando a API de compras', {
    name: config.app.name,
    version: config.app.version,
    environment: config.env,
    node: process.version,
    pid: process.pid,
    logLevel: config.logging.level,
    logDir: config.logging.toFiles ? config.logging.dir : null,
  });
  if (config.jwt.isEphemeralSecret) {
    log.warn('JWT_SECRET não definido: usando um segredo aleatório desta execução (os tokens deixam de valer ao reiniciar)');
  }
  if (config.isProduction && config.seed.enabled) {
    log.warn('SEED_DATA ativo em produção: usuários de teste com senha conhecida serão criados');
  }

  // Carregados aqui (e não no topo do arquivo) para que uma falha ao carregar os controllers ou o
  // docs/swagger.yaml seja registrada nos logs, em vez de derrubar o processo antes de o logger entrar em ação.
  const { createApp } = require('./app');
  const { seedDatabase } = require('./seed');

  database.init();
  if (config.seed.enabled) {
    await seedDatabase();
  } else {
    log.info('Carga de dados de teste desativada (SEED_DATA=false)');
  }

  const app = createApp();
  httpServer = await listen(app);

  const { port } = httpServer.address();
  const host = ['0.0.0.0', '::', '127.0.0.1', '::1'].includes(config.server.host) ? 'localhost' : config.server.host;
  const baseUrl = `http://${host}:${port}`;
  log.info('API pronta para receber requisições', { baseUrl, health: `${baseUrl}/health`, docs: `${baseUrl}/docs` });

  return httpServer;
}

/** Para de aceitar conexões, aguarda as em andamento e fecha o banco. */
async function stop() {
  if (httpServer) {
    const server = httpServer;
    httpServer = null;
    await new Promise((resolve) => {
      const forceClose = setTimeout(() => {
        log.warn('Forçando o encerramento de conexões ainda abertas');
        server.closeAllConnections();
      }, SHUTDOWN_GRACE_MS);
      server.close(() => {
        clearTimeout(forceClose);
        resolve();
      });
      server.closeIdleConnections();
    });
    log.info('Servidor HTTP encerrado');
  }
  database.close();
}

function runAsMainProcess() {
  let shuttingDown = false;

  async function shutdown(reason, exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info('Encerrando a aplicação', { reason });

    setTimeout(() => process.exit(exitCode || 1), SHUTDOWN_GRACE_MS * 2).unref();
    let finalCode = exitCode;
    try {
      await stop();
    } catch (error) {
      log.error('Erro durante o encerramento', { err: error });
      finalCode = finalCode || 1;
    }
    closeLogs();
    process.exit(finalCode);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', (error) => {
    log.error('Exceção não tratada', { err: error });
    shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (reason) => {
    log.error('Promise rejeitada sem tratamento', { err: reason });
    shutdown('unhandledRejection', 1);
  });

  start().catch((error) => {
    if (error.code === 'EADDRINUSE') {
      log.error(`A porta ${config.server.port} já está em uso. Libere-a ou defina outra na variável PORT.`, { err: error });
    } else {
      log.error('Falha ao iniciar a aplicação', { err: error });
    }
    shutdown('falha na inicialização', 1);
  });
}

if (require.main === module) {
  runAsMainProcess();
}

module.exports = { start, stop };
