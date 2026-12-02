'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const YAML = require('yaml');
const config = require('../config');
const { createLogger } = require('../utils/logger');

const log = createLogger('CONTROLLER', 'DocsController');

const SPEC_FILE = path.join(config.rootDir, 'docs', 'swagger.yaml');

// Hashes SRI (sha256) dos arquivos do swagger-ui-dist@5.36.0: o navegador recusa o arquivo se o CDN o alterar.
const ASSET_INTEGRITY = {
  'swagger-ui.css': 'sha256-frn1oSXkvJs/C3GGm2bRo9fFAfly9T1E75HCrmxb2l4=',
  'swagger-ui-bundle.js': 'sha256-sWTFoiU15A2uCMACcWdKZ+Q37BlQmMVfzt+P+sesPIg=',
};

function loadSpec() {
  const file = path.relative(config.rootDir, SPEC_FILE);

  let spec;
  try {
    spec = YAML.parse(fs.readFileSync(SPEC_FILE, 'utf8'));
  } catch (error) {
    // A mensagem do parser de YAML já traz a linha e a coluna do problema.
    throw new Error(`Não foi possível ler o arquivo Swagger (${file}): ${error.message}`, { cause: error });
  }
  if (!spec?.openapi || !spec?.paths) {
    throw new Error(`Arquivo Swagger inválido (faltam "openapi" e/ou "paths"): ${file}`);
  }

  log.info('Especificação OpenAPI carregada', { file, openapi: spec.openapi, paths: Object.keys(spec.paths).length });
  return spec;
}

const spec = loadSpec();
const { assetsUrl, useIntegrity } = config.swagger;

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function assetAttributes(file) {
  const integrity = useIntegrity && ASSET_INTEGRITY[file] ? ` integrity="${ASSET_INTEGRITY[file]}"` : '';
  return `${integrity} crossorigin="anonymous"`;
}

const assetsSource = assetsUrl.startsWith('/') ? "'self'" : new URL(assetsUrl).origin;

// CSP da página de documentação: scripts e estilos apenas da própria API e do CDN dos assets.
const DOCS_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  `script-src 'self' ${assetsSource}`,
  `style-src 'self' 'unsafe-inline' ${assetsSource}`,
  `img-src 'self' data: ${assetsSource}`,
  `font-src 'self' data: ${assetsSource}`,
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const pageHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(spec.info?.title ?? 'API')} - Documentação</title>
  <link rel="stylesheet" href="${escapeHtml(assetsUrl)}/swagger-ui.css"${assetAttributes('swagger-ui.css')}>
  <style>body { margin: 0; }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <noscript>É necessário habilitar o JavaScript para visualizar a documentação. O contrato OpenAPI está em <a href="/docs.json">/docs.json</a>.</noscript>
  <script src="${escapeHtml(assetsUrl)}/swagger-ui-bundle.js"${assetAttributes('swagger-ui-bundle.js')}></script>
  <script src="/docs/swagger-init.js"></script>
</body>
</html>
`;

// Roda depois do swagger-ui-bundle.js. Se o bundle não carregou (CDN bloqueado, sem internet, SRI recusado),
// mostra uma mensagem em vez de uma página em branco.
const initScript = `(function () {
  var container = document.getElementById('swagger-ui');
  if (typeof SwaggerUIBundle === 'undefined') {
    container.innerHTML =
      '<div style="font-family:sans-serif;max-width:720px;margin:48px auto;padding:0 16px">' +
      '<h2>Não foi possível carregar o Swagger UI</h2>' +
      '<p>Os arquivos do Swagger UI são baixados de um CDN (jsDelivr, por padrão). Verifique a conexão/proxy ' +
      'ou aponte a variável de ambiente <code>SWAGGER_UI_ASSETS_URL</code> para outra origem.</p>' +
      '<p>O contrato OpenAPI continua disponível em <a href="/docs.json">/docs.json</a>.</p></div>';
    return;
  }
  window.ui = SwaggerUIBundle({
    url: '/docs.json',
    dom_id: '#swagger-ui',
    deepLinking: true,
    persistAuthorization: true,
    displayRequestDuration: true,
    filter: true,
    docExpansion: 'list',
    validatorUrl: null,
    presets: [SwaggerUIBundle.presets.apis],
    layout: 'BaseLayout'
  });
})();
`;

const router = express.Router();

// Públicas (sem autenticação)
router.get('/', redirectToDocs);
router.get('/docs', getPage);
router.get('/docs/swagger-init.js', getInitScript);
router.get('/docs.json', getSpec);
router.get('/favicon.ico', ignoreFavicon);

function redirectToDocs(req, res) {
  res.redirect(302, '/docs');
}

// Navegadores pedem /favicon.ico sozinhos; responder 204 evita um falso "rota não encontrada" nos logs.
function ignoreFavicon(req, res) {
  res.status(204).end();
}

function getPage(req, res) {
  log.debug('Página do Swagger UI solicitada');
  res.setHeader('Content-Security-Policy', DOCS_CONTENT_SECURITY_POLICY);
  res.type('html').send(pageHtml);
}

function getInitScript(req, res) {
  res.type('js').send(initScript);
}

function getSpec(req, res) {
  log.debug('Especificação OpenAPI solicitada');
  res.json(spec);
}

module.exports = router;
