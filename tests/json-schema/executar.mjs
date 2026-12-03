#!/usr/bin/env node
/*
 * Verificação de conformidade das respostas da API de Compras com o JSON Schema do Swagger.
 *
 *   node executar.mjs plano      gera PLANO-DE-TESTES.md (não envia requisições)
 *   node executar.mjs validador  controle do validador com amostras válidas/inválidas conhecidas (não usa a API)
 *   node executar.mjs executar   envia as requisições, valida os corpos, grava evidencias/ e RELATORIO.md
 *   node executar.mjs relatorio  regera RELATORIO.md a partir de evidencias/resultados.json (não usa a API)
 *
 * analise-manual.json (opcional) traz notas escritas à mão por teste e sobre o contrato. Elas só entram no
 * relatório quando o campo "_execucao" coincide com o início da execução registrada em resultados.json.
 *
 * Variável opcional: BASE_URL (padrão http://localhost:3000).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SWAGGER_FILE = path.join(ROOT, 'docs', 'swagger.yaml');
const EVIDENCE_DIR = path.join(HERE, 'evidencias');
const RESULTS_FILE = path.join(EVIDENCE_DIR, 'resultados.json');
const PLAN_FILE = path.join(HERE, 'PLANO-DE-TESTES.md');
const REPORT_FILE = path.join(HERE, 'RELATORIO.md');
const MANUAL_FILE = path.join(HERE, 'analise-manual.json');
const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

// ───────────────────────── Swagger: leitura e resolução de schemas ─────────────────────────

const swagger = parseYaml(readFileSync(SWAGGER_FILE, 'utf8'));

function resolveRef(ref) {
  if (!ref.startsWith('#/')) throw new Error(`$ref externa não suportada: ${ref}`);
  const value = ref
    .slice(2)
    .split('/')
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((node, key) => node?.[key], swagger);
  if (value === undefined) throw new Error(`$ref não resolvida: ${ref}`);
  return value;
}

function deref(node, trail = []) {
  if (Array.isArray(node)) return node.map((item) => deref(item, trail));
  if (node === null || typeof node !== 'object') return node;
  if (typeof node.$ref === 'string') {
    if (trail.includes(node.$ref)) throw new Error(`Referência circular: ${[...trail, node.$ref].join(' -> ')}`);
    return deref(resolveRef(node.$ref), [...trail, node.$ref]);
  }
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, deref(value, trail)]));
}

// Remove apenas anotações (description/example) das palavras-chave do schema; os nomes de propriedades
// (inclusive uma propriedade chamada "description") ficam intactos. Não altera nenhuma regra de validação.
const ANNOTATIONS = new Set(['description', 'example', 'examples', 'summary']);
const SUBSCHEMA_KEYS = new Set(['items', 'additionalProperties', 'not']);
const SUBSCHEMA_LIST_KEYS = new Set(['allOf', 'anyOf', 'oneOf']);

function cleanSchema(schema) {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) return schema;
  const out = {};
  for (const [key, value] of Object.entries(schema)) {
    if (ANNOTATIONS.has(key)) continue;
    if (key === 'properties') {
      out[key] = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, cleanSchema(sub)]));
    } else if (SUBSCHEMA_KEYS.has(key)) {
      out[key] = cleanSchema(value);
    } else if (SUBSCHEMA_LIST_KEYS.has(key)) {
      out[key] = value.map(cleanSchema);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function getResponseInfo(method, swaggerPath, status) {
  const operation = swagger.paths?.[swaggerPath]?.[method.toLowerCase()];
  const rawResponse = operation?.responses?.[String(status)];
  if (!rawResponse) return null;
  const rawResolved = rawResponse.$ref ? resolveRef(rawResponse.$ref) : rawResponse;
  const mediaTypes = Object.keys(rawResolved.content ?? {});
  const rawSchema = rawResolved.content?.['application/json']?.schema;
  const schema = rawSchema ? cleanSchema(deref(rawSchema)) : null;
  let what = `schema inline ${JSON.stringify(schema)}`;
  if (rawSchema?.$ref) what = rawSchema.$ref;
  else if (rawSchema?.type === 'array' && rawSchema.items?.$ref) what = `array de ${rawSchema.items.$ref}`;
  return {
    description: rawResolved.description,
    mediaTypes,
    schema,
    origin: {
      where: rawResponse.$ref ?? `paths.${swaggerPath}.${method.toLowerCase()}.responses.${status}`,
      what,
    },
  };
}

function listDocumentedVariants() {
  const variants = [];
  for (const [swaggerPath, item] of Object.entries(swagger.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!operation) continue;
      for (const status of Object.keys(operation.responses ?? {})) {
        variants.push({ method: method.toUpperCase(), swaggerPath, status: Number(status) });
      }
    }
  }
  return variants;
}

// ───────────────────────── Validação (Ajv) ─────────────────────────

const AjvClass = Ajv.default ?? Ajv;
const ajv = new AjvClass({ allErrors: true, strict: false });
(addFormats.default ?? addFormats)(ajv);

const typeName = (v) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v;

function preview(value) {
  const text = JSON.stringify(value);
  if (text === undefined) return 'undefined';
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

function toDollarPath(pointer) {
  if (!pointer) return '$';
  return (
    '$' +
    pointer
      .split('/')
      .slice(1)
      .map((segment) => {
        const key = segment.replace(/~1/g, '/').replace(/~0/g, '~');
        return /^\d+$/.test(key) ? `[${key}]` : `.${key}`;
      })
      .join('')
  );
}

function getByPointer(data, pointer) {
  if (!pointer) return data;
  return pointer
    .split('/')
    .slice(1)
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((node, key) => node?.[key], data);
}

function describeError(error, data) {
  const base = toDollarPath(error.instancePath);
  const value = getByPointer(data, error.instancePath);
  const p = error.params;
  const common = { keyword: error.keyword, schemaPath: error.schemaPath, ajv: error.message };
  switch (error.keyword) {
    case 'required':
      return { ...common, path: `${base}.${p.missingProperty}`, message: `propriedade obrigatória ausente (${p.missingProperty})` };
    case 'type':
      return { ...common, path: base, message: `tipo inválido: esperado ${[].concat(p.type).join(' ou ')}, recebido ${typeName(value)} (${preview(value)})` };
    case 'enum':
      return { ...common, path: base, message: `valor fora do enum ${JSON.stringify(p.allowedValues)}: recebido ${preview(value)}` };
    case 'format':
      return { ...common, path: base, message: `formato inválido: esperado "${p.format}", recebido ${preview(value)}` };
    case 'minimum':
    case 'maximum':
      return { ...common, path: base, message: `valor fora do limite (${error.keyword} ${p.limit}): recebido ${preview(value)}` };
    case 'minLength':
    case 'maxLength':
    case 'minItems':
    case 'maxItems':
      return { ...common, path: base, message: `tamanho fora do limite (${error.keyword} ${p.limit}): recebido ${preview(value)}` };
    default:
      return { ...common, path: base, message: `${error.message} (palavra-chave: ${error.keyword})` };
  }
}

function validate(schema, data) {
  const run = ajv.compile(schema);
  const valid = run(data);
  return { valid, errors: valid ? [] : run.errors.map((error) => describeError(error, data)) };
}

// Propriedades presentes na resposta e ausentes do schema, quando este não declara additionalProperties.
function findUndeclared(schema, data, at = '$') {
  if (data === null || typeof data !== 'object' || !schema || typeof schema !== 'object') return [];
  if (Array.isArray(data)) {
    return schema.items ? data.flatMap((item, index) => findUndeclared(schema.items, item, `${at}[${index}]`)) : [];
  }
  if (!schema.properties) return [];
  const out = [];
  for (const [key, value] of Object.entries(data)) {
    if (key in schema.properties) out.push(...findUndeclared(schema.properties[key], value, `${at}.${key}`));
    else if (schema.additionalProperties === undefined) out.push(`${at}.${key}`);
    else if (typeof schema.additionalProperties === 'object') out.push(...findUndeclared(schema.additionalProperties, value, `${at}.${key}`));
  }
  return out;
}

// ───────────────────────── Casos de teste ─────────────────────────

function buildCases(stamp) {
  const ana = { email: 'ana.souza@example.com', password: 'Senha@123' };
  const t = (id, method, swaggerPath, url, status, scenario, extra = {}) => ({ id, method, swaggerPath, url, status, scenario, auth: false, ...extra });
  return [
    t('T01', 'GET', '/health', '/health', 200, 'API saudável (todas as verificações passam).'),
    t('T02', 'POST', '/auth/register', '/auth/register', 201, 'Cadastro de usuário novo, com e-mail único gerado na execução.', {
      body: { name: 'Teste Schema', email: `teste.schema.${stamp}@example.com`, password: 'Senha@123' },
    }),
    t('T03', 'POST', '/auth/register', '/auth/register', 400, 'Cadastro com campos inválidos (nome curto, e-mail malformado, senha curta).', {
      body: { name: 'A', email: 'email-invalido', password: '123' },
    }),
    t('T04', 'POST', '/auth/register', '/auth/register', 409, 'Cadastro com e-mail já existente (usuário Ana, da base).', {
      body: { name: 'Ana Souza', email: ana.email, password: 'Senha@123' },
    }),
    t('T05', 'POST', '/auth/login', '/auth/login', 200, 'Login válido da Ana. O `accessToken` recebido é reutilizado nos testes autenticados.', {
      body: ana,
      capture: (json, ctx) => {
        ctx.token = typeof json?.accessToken === 'string' ? json.accessToken : null;
      },
    }),
    t('T06', 'POST', '/auth/login', '/auth/login', 400, 'Login com e-mail malformado e sem senha.', { body: { email: 'email-invalido' } }),
    t('T07', 'POST', '/auth/login', '/auth/login', 401, 'Login com senha incorreta para a Ana.', {
      body: { email: ana.email, password: 'SenhaErrada@999' },
    }),
    t('T08', 'GET', '/products', '/products', 200, 'Lista de produtos do catálogo.', { auth: true }),
    t('T09', 'GET', '/products', '/products', 401, 'Lista de produtos sem o cabeçalho `Authorization`.'),
    t('T10', 'GET', '/products/{id}', '/products/1', 200, 'Consulta do produto 1 (Arroz Branco Tipo 1 5kg).', { auth: true }),
    t('T11', 'GET', '/products/{id}', '/products/abc', 400, 'Consulta com id não numérico (`abc`).', { auth: true }),
    t('T12', 'GET', '/products/{id}', '/products/1', 401, 'Consulta do produto 1 sem token.'),
    t('T13', 'GET', '/products/{id}', '/products/999', 404, 'Consulta de produto inexistente (id 999).', { auth: true }),
    t('T14', 'POST', '/purchases', '/purchases', 201, 'Compra válida: 2× produto 1 e 1× produto 3 (exemplo do README).', {
      auth: true,
      body: { items: [{ productId: 1, quantity: 2 }, { productId: 3, quantity: 1 }] },
    }),
    t('T15', 'POST', '/purchases', '/purchases', 400, 'Compra com corpo sem o campo obrigatório `items`.', { auth: true, body: {} }),
    t('T16', 'POST', '/purchases', '/purchases', 401, 'Compra com corpo válido, porém sem token.', {
      body: { items: [{ productId: 1, quantity: 1 }] },
    }),
    t('T17', 'POST', '/purchases', '/purchases', 409, 'Compra de 6× Azeite (produto 10, estoque 5): estoque insuficiente.', {
      auth: true,
      body: { items: [{ productId: 10, quantity: 6 }] },
    }),
    t('T18', 'POST', '/purchases', '/purchases', 422, 'Compra do produto inexistente 999.', {
      auth: true,
      body: { items: [{ productId: 999, quantity: 1 }] },
    }),
    t('T19', 'GET', '/purchases', '/purchases', 200, 'Lista das compras da Ana (compras 1 e 3 da base, mais a criada no T14).', { auth: true }),
    t('T20', 'GET', '/purchases', '/purchases', 401, 'Lista de compras sem token.'),
    t('T21', 'GET', '/purchases/{id}', '/purchases/1', 200, 'Consulta da compra 1, que pertence à Ana.', { auth: true }),
    t('T22', 'GET', '/purchases/{id}', '/purchases/abc', 400, 'Consulta com id não numérico (`abc`).', { auth: true }),
    t('T23', 'GET', '/purchases/{id}', '/purchases/1', 401, 'Consulta da compra 1 sem token.'),
    t('T24', 'GET', '/purchases/{id}', '/purchases/2', 404, 'Ana consulta a compra 2, que pertence ao Bruno.', { auth: true }),
    t('T25', 'GET', '/docs.json', '/docs.json', 200, 'Contrato OpenAPI em JSON.', { maxBodyLines: 40 }),
  ];
}

const NOT_EXECUTABLE = {
  500: 'Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras.',
  503: 'Exige uma dependência indisponível (banco de dados fora do ar). Não pode ser provocado por uma requisição; exigiria injeção de falhas, técnica adicional vedada pelas regras.',
};

function classifyVariants(cases) {
  const out = [];
  const used = new Set();
  for (const variant of listDocumentedVariants()) {
    const key = `${variant.method} ${variant.swaggerPath} ${variant.status}`;
    const matching = cases.filter((c) => c.method === variant.method && c.swaggerPath === variant.swaggerPath && c.status === variant.status);
    if (matching.length > 1) throw new Error(`Mais de um teste para a mesma variação: ${key}`);
    if (matching.length === 1) {
      used.add(matching[0].id);
      out.push({ ...variant, kind: 'executar', caseId: matching[0].id });
      continue;
    }
    const info = getResponseInfo(variant.method, variant.swaggerPath, variant.status);
    if (!info.schema) {
      const media = info.mediaTypes.length ? `Resposta \`${info.mediaTypes.join(', ')}\` (não é JSON); o Swagger não declara JSON Schema de corpo JSON.` : 'Resposta sem corpo; o Swagger declara apenas cabeçalhos, sem JSON Schema.';
      out.push({ ...variant, kind: 'fora-do-escopo', reason: media });
    } else if (NOT_EXECUTABLE[variant.status]) {
      out.push({ ...variant, kind: 'nao-executavel', reason: NOT_EXECUTABLE[variant.status] });
    } else {
      throw new Error(`Variação documentada sem teste e sem justificativa: ${key}`);
    }
  }
  const orphans = cases.filter((c) => !used.has(c.id));
  if (orphans.length) throw new Error(`Testes sem variação correspondente no Swagger: ${orphans.map((c) => c.id).join(', ')}`);
  return out;
}

// ───────────────────────── Formatação ─────────────────────────

const inline = (text) => `\`${String(text).replace(/`/g, "'")}\``;
const fence = (lang, text) => `\`\`\`${lang}\n${text}\n\`\`\``;

// JSON legível: listas de valores simples ficam em uma linha, o resto é indentado.
// Com compact=true, objetos pequenos só com valores simples (folhas de schema) também ficam em uma linha.
function pretty(value, level = 0, compact = false) {
  const pad = '  '.repeat(level);
  const simple = (item) => item === null || typeof item !== 'object';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every(simple)) {
      const flat = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`;
      if (flat.length <= 100) return flat;
    }
    return `[\n${value.map((item) => `${pad}  ${pretty(item, level + 1, compact)}`).join(',\n')}\n${pad}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    if (compact && entries.every(([, item]) => simple(item) || (Array.isArray(item) && item.every(simple)))) {
      const flat = `{ ${entries.map(([key, item]) => `${JSON.stringify(key)}: ${pretty(item)}`).join(', ')} }`;
      if (flat.length <= 90 && !flat.includes('\n')) return flat;
    }
    return `{\n${entries.map(([key, item]) => `${pad}  ${JSON.stringify(key)}: ${pretty(item, level + 1, compact)}`).join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(value);
}

function truncateLines(text, maxLines) {
  const lines = text.split('\n');
  if (!maxLines || lines.length <= maxLines) return { text, truncated: false, total: lines.length };
  return { text: lines.slice(0, maxLines).join('\n'), truncated: true, total: lines.length };
}

function localIso(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}

// O JWT emitido no login não vai para o disco: a assinatura é substituída nas evidências e no relatório (a validação
// já foi feita com o valor original). Só o token desta execução é trocado; o exemplo do Swagger, no T25, fica intacto.
const SIGNATURE_MASK = '<assinatura-omitida>';

function maskToken(value, token) {
  if (!token) return value;
  const masked = token.replace(/\.[^.]*$/, `.${SIGNATURE_MASK}`);
  const swap = (node) => {
    if (typeof node === 'string') return node.split(token).join(masked);
    if (Array.isArray(node)) return node.map(swap);
    if (node !== null && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([key, item]) => [key, swap(item)]));
    return node;
  };
  return swap(value);
}

function formatRequest(request) {
  const lines = [`${request.method} ${request.url}`];
  for (const [name, value] of Object.entries(request.headers)) lines.push(`${name}: ${value}`);
  if (request.body !== undefined) lines.push('', typeof request.body === 'string' ? request.body : pretty(request.body));
  return lines.join('\n');
}

function requestCell(c) {
  const parts = [inline(`${c.method} ${c.url}`), c.auth ? 'com token da Ana (obtido no T05)' : 'sem `Authorization`'];
  if (c.body !== undefined) parts.push(`corpo: ${inline(typeof c.body === 'string' ? c.body : JSON.stringify(c.body))}`);
  return parts.join('<br>');
}

const cell = (text) => String(text).replace(/\|/g, '\\|');

// ───────────────────────── Plano de testes ─────────────────────────

function writePlan() {
  const cases = buildCases('<AAAAMMDDHHMMSS>');
  const classification = classifyVariants(cases);
  const skipped = classification.filter((v) => v.kind !== 'executar');
  const md = [];
  md.push('# Plano de testes: conformidade das respostas da API de Compras com o JSON Schema do Swagger', '');
  md.push('> Gerado por `node executar.mjs plano` **antes** da execução: nenhuma requisição foi enviada à API para produzi-lo. Registra todos os testes que serão executados. O resultado fica em [RELATORIO.md](RELATORIO.md).', '');
  md.push('## 1. Objetivo', '');
  md.push(`Avaliar se o corpo JSON devolvido pela API de Compras (${inline(BASE_URL)}) para cada **operação** (verbo + endpoint) e cada **status code** documentado está em conformidade com o JSON Schema declarado no Swagger.`, '');
  md.push('## 2. Regras e escopo', '');
  md.push('- Somente verificação de JSON Schema: **uma verificação por operação × status code** declarado no Swagger. Cada verificação usa **uma única requisição**.');
  md.push('- Nenhuma técnica de teste adicional (valores-limite, partições de equivalência, fuzzing, carga, segurança, injeção de falhas etc.).');
  md.push('- Os testes rodam em sequência, na ordem dos IDs (T01 a T25). O T05 (login) fornece o token usado pelos testes autenticados.');
  md.push('- Entram as variações cuja resposta declara um schema `application/json` e que podem ser provocadas por uma requisição comum de cliente. As demais estão na seção 7, com a justificativa.', '');
  md.push('## 3. Fonte do contrato', '');
  md.push(`- Arquivo usado como referência: ${inline('docs/swagger.yaml')} (OpenAPI ${swagger.openapi}).`);
  md.push('- **Atenção:** o enunciado cita `src/docs/swagger.json`, que não existe no projeto. O `docs/swagger.yaml` é o arquivo que a API carrega ao iniciar e publica em `/docs.json`.');
  md.push('- Os schemas são lidos desse arquivo em tempo de execução, com as `$ref` resolvidas.', '');
  md.push('## 4. Como cada teste é avaliado', '');
  md.push('Um teste é **APROVADO** quando, ao mesmo tempo:', '');
  md.push('1. o status HTTP recebido é o esperado para a variação (comprova que a variação foi exercitada);');
  md.push('2. o `Content-Type` é `application/json` (como declarado em `content` no Swagger) e o corpo é um JSON válido;');
  md.push('3. o corpo valida contra o JSON Schema do Swagger para aquele status (Ajv 8 com `ajv-formats`: `type`, `required`, `enum`, `minimum`, `format` de `email` e `date-time` etc.).', '');
  md.push('Caso contrário o teste é **REPROVADO** e os motivos aparecem em "Possíveis erros identificados". Propriedades presentes na resposta e **não declaradas** no schema são anotadas como observação, sem reprovar (o Swagger não declara `additionalProperties: false`).', '');
  md.push('## 5. Dados de teste (do README)', '');
  md.push('- Usuário Ana: `ana.souza@example.com` / `Senha@123` (dona das compras 1 e 3). A compra 2 pertence ao Bruno.');
  md.push('- Produtos usados: 1 (Arroz), 3 (Café), 10 (Azeite, estoque 5) e 999 (inexistente).');
  md.push('- O e-mail do T02 é gerado na execução (`teste.schema.<AAAAMMDDHHMMSS>@example.com`) para que o cadastro seja sempre inédito.', '');
  md.push(`## 6. Testes que serão executados (${cases.length})`, '');
  md.push('| ID | Operação | Status | Cenário | Requisição | JSON Schema esperado (Swagger) |');
  md.push('|---|---|---|---|---|---|');
  for (const c of cases) {
    const info = getResponseInfo(c.method, c.swaggerPath, c.status);
    md.push(`| ${c.id} | ${inline(`${c.method} ${c.swaggerPath}`)} | ${c.status} | ${cell(c.scenario)} | ${cell(requestCell(c))} | ${inline(info.origin.what)} |`);
  }
  md.push('');
  md.push(`## 7. Variações documentadas que não serão executadas (${skipped.length})`, '');
  md.push('| Operação | Status | Motivo |');
  md.push('|---|---|---|');
  for (const v of skipped) md.push(`| ${inline(`${v.method} ${v.swaggerPath}`)} | ${v.status} | ${cell(v.reason)} |`);
  md.push('');
  md.push(`Cobertura do Swagger: ${classification.length} variações (operação × status) declaradas = ${cases.length} a executar + ${skipped.length} não executadas (justificadas acima). O script falha se alguma variação ficar sem teste ou sem justificativa.`, '');
  md.push('## 8. Efeitos colaterais esperados', '');
  md.push('O banco é em memória e a API não tem rotas de exclusão. O T02 cria um usuário e o T14 cria uma compra (baixando o estoque dos produtos 1 e 3). Esses dados permanecem até a API ser reiniciada.', '');
  writeFileSync(PLAN_FILE, `${md.join('\n')}\n`);
  console.log(`Plano gravado em ${PLAN_FILE} (${cases.length} testes a executar, ${skipped.length} variações não executadas).`);
}

// ───────────────────────── Execução ─────────────────────────

function finish(base, extra) {
  const result = { ...base, ...extra };
  result.verdict = result.verdict ?? (result.findings.length === 0 ? 'APROVADO' : 'REPROVADO');
  return result;
}

async function executeCase(c, ctx) {
  const info = getResponseInfo(c.method, c.swaggerPath, c.status);
  const headers = { Accept: 'application/json' };
  if (c.body !== undefined) headers['Content-Type'] = 'application/json';
  const shownHeaders = { ...headers };
  const base = {
    id: c.id,
    method: c.method,
    swaggerPath: c.swaggerPath,
    operation: `${c.method} ${c.swaggerPath}`,
    expectedStatus: c.status,
    scenario: c.scenario,
    maxBodyLines: c.maxBodyLines ?? null,
    schema: info.schema,
    schemaOrigin: info.origin,
    findings: [],
    notes: [],
  };

  if (c.auth) {
    if (!ctx.token) {
      return finish(base, {
        request: { method: c.method, url: `${BASE_URL}${c.url}`, headers: shownHeaders, body: c.body },
        response: null,
        validation: null,
        findings: ['Teste bloqueado: o token não foi obtido no T05.'],
        verdict: 'BLOQUEADO',
      });
    }
    headers.Authorization = `Bearer ${ctx.token}`;
    shownHeaders.Authorization = `Bearer ${ctx.token.slice(0, 24)}… [token da Ana, obtido no T05]`;
  }

  const request = { method: c.method, url: `${BASE_URL}${c.url}`, headers: shownHeaders, body: c.body };
  const startedAt = new Date();
  const t0 = performance.now();
  let response;
  try {
    const res = await fetch(request.url, {
      method: c.method,
      headers,
      body: c.body === undefined ? undefined : JSON.stringify(c.body),
      signal: AbortSignal.timeout(20_000),
    });
    response = {
      status: res.status,
      statusText: res.statusText,
      contentType: res.headers.get('content-type'),
      requestId: res.headers.get('x-request-id'),
      bodyText: await res.text(),
    };
  } catch (error) {
    return finish(base, {
      startedAt: localIso(startedAt),
      request,
      response: null,
      validation: null,
      findings: [`Falha na requisição: ${error.cause?.code ?? error.message}`],
    });
  }
  const elapsedMs = Math.round(performance.now() - t0);

  const findings = [];
  const notes = [];
  if (response.status !== c.status) findings.push(`Status HTTP divergente: esperado ${c.status}, recebido ${response.status}.`);
  if (!/^application\/json\b/i.test(response.contentType ?? '')) {
    findings.push(`Content-Type "${response.contentType ?? '(ausente)'}" diferente do declarado no Swagger (application/json).`);
  }

  let bodyJson = null;
  let parseError = null;
  if (response.bodyText.length === 0) parseError = 'corpo vazio';
  else {
    try {
      bodyJson = JSON.parse(response.bodyText);
    } catch (error) {
      parseError = error.message;
    }
  }
  response.bodyJson = bodyJson;

  let validation = null;
  if (parseError) {
    findings.push(`O corpo não é um JSON válido: ${parseError}.`);
  } else {
    const outcome = validate(info.schema, bodyJson);
    const undeclared = findUndeclared(info.schema, bodyJson);
    validation = { schemaValid: outcome.valid, errors: outcome.errors, undeclared };
    for (const error of outcome.errors) findings.push(`${inline(error.path)}: ${error.message}`);
    if (undeclared.length) {
      notes.push(`Propriedade(s) presente(s) na resposta e não declarada(s) no schema: ${undeclared.map(inline).join(', ')} (não reprova, pois o schema não proíbe propriedades adicionais).`);
    }
  }

  if (c.capture && !parseError) c.capture(bodyJson, ctx);
  return finish(base, { startedAt: localIso(startedAt), elapsedMs, request, response, validation, findings, notes });
}

async function runAll() {
  const startedAt = new Date();
  const stamp = localIso(startedAt).replace(/\D/g, '').slice(0, 14);
  const cases = buildCases(stamp);
  classifyVariants(cases);
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  const ctx = { token: null };
  const results = [];
  for (const c of cases) {
    const result = maskToken(await executeCase(c, ctx), ctx.token);
    results.push(result);
    writeFileSync(path.join(EVIDENCE_DIR, `${c.id}.json`), `${JSON.stringify(result, null, 2)}\n`);
    console.log(`${result.verdict.padEnd(9)} ${c.id} ${c.method.padEnd(4)} ${c.url} -> ${result.response?.status ?? '—'} (esperado ${c.status})`);
    for (const finding of result.findings) console.log(`            ! ${finding}`);
    for (const note of result.notes) console.log(`            ~ ${note}`);
  }

  const ajvVersion = JSON.parse(readFileSync(path.join(HERE, 'node_modules', 'ajv', 'package.json'), 'utf8')).version;
  const meta = { startedAt: localIso(startedAt), finishedAt: localIso(), baseUrl: BASE_URL, node: process.version, ajv: ajvVersion };
  writeFileSync(RESULTS_FILE, `${JSON.stringify({ meta, results }, null, 2)}\n`);
  writeReport(results, meta);
  const failed = results.filter((r) => r.verdict !== 'APROVADO').length;
  console.log(`\n${results.length} testes: ${results.length - failed} aprovados, ${failed} reprovados/bloqueados. Relatório: ${REPORT_FILE}`);
}

function regenerateReport() {
  const { meta, results } = JSON.parse(readFileSync(RESULTS_FILE, 'utf8'));
  writeReport(results, meta);
  console.log(`Relatório regerado em ${REPORT_FILE}`);
}

// ───────────────────────── Relatório ─────────────────────────

const ICON = { APROVADO: '✅', REPROVADO: '❌', BLOQUEADO: '⛔' };

function writeReport(results, meta) {
  // A análise manual só vale para a execução em que foi escrita; em outra execução ela não é aplicada.
  const manualRaw = existsSync(MANUAL_FILE) ? JSON.parse(readFileSync(MANUAL_FILE, 'utf8')) : null;
  const manualApplies = manualRaw !== null && manualRaw._execucao === meta.startedAt;
  const manual = manualApplies ? manualRaw : {};
  const classification = classifyVariants(results.map((r) => ({ id: r.id, method: r.method, swaggerPath: r.swaggerPath, status: r.expectedStatus })));
  const byId = new Map(results.map((r) => [r.id, r]));
  const skipped = classification.filter((v) => v.kind !== 'executar');
  const approved = results.filter((r) => r.verdict === 'APROVADO');
  const failed = results.filter((r) => r.verdict !== 'APROVADO');
  const withNotes = results.filter((r) => r.notes.length);
  const created = results.filter((r) => r.response?.status === 201 && r.response?.bodyJson);
  const served = byId.get('T25')?.response?.bodyJson;
  const sameContract = served ? isDeepStrictEqual(served, JSON.parse(JSON.stringify(swagger))) : null;

  const md = [];
  md.push('# Relatório de testes: conformidade das respostas da API de Compras com o JSON Schema do Swagger', '');
  md.push(`- **API testada:** ${inline(meta.baseUrl)}`);
  md.push(`- **Contrato (oráculo):** ${inline('docs/swagger.yaml')} (OpenAPI ${swagger.openapi}); o enunciado cita \`src/docs/swagger.json\`, que não existe no projeto.`);
  if (sameContract !== null) {
    md.push(`- **Consistência do oráculo:** o corpo de \`GET /docs.json\` servido pela API em execução (T25) ${sameContract ? 'é **estruturalmente idêntico** ao `docs/swagger.yaml` (comparação profunda)' : 'é **DIFERENTE** do `docs/swagger.yaml`: a API em execução pode ter sido iniciada com outra versão do contrato'}.`);
  }
  md.push(`- **Execução:** ${meta.startedAt} até ${meta.finishedAt}`);
  md.push(`- **Ferramentas:** Node ${meta.node}, Ajv ${meta.ajv} + ajv-formats; script ${inline('executar.mjs')}`);
  md.push('- **Plano:** [PLANO-DE-TESTES.md](PLANO-DE-TESTES.md) · **Evidências brutas:** [evidencias/](evidencias/)', '');

  md.push('## 1. Resumo', '');
  md.push(`- Variações (operação × status) declaradas no Swagger: **${classification.length}**`);
  md.push(`- Executadas: **${results.length}**; aprovadas: **${approved.length}**; reprovadas/bloqueadas: **${failed.length}**`);
  md.push(`- Não executadas: **${skipped.length}** (seção 5)`);
  md.push(`- Testes com observação sobre propriedades não declaradas no schema: **${withNotes.length}**`, '');
  md.push('### Conclusões', '');
  if (failed.length === 0) {
    const extras = withNotes.length ? `; ${withNotes.length} teste(s) trazem propriedades não declaradas no schema (observações ⚠️)` : ', sem propriedades fora do schema';
    md.push(`- **Nenhuma divergência encontrada.** Nas ${results.length} variações executadas o status HTTP foi o esperado, o \`Content-Type\` foi \`application/json\` e o corpo validou contra o JSON Schema do Swagger${extras}.`);
  } else {
    md.push(`- **${failed.length} de ${results.length} testes reprovados/bloqueados** (tabela a seguir); os motivos estão no item 4 de cada teste.`);
  }
  const notExecutable = skipped.filter((v) => v.kind === 'nao-executavel').length;
  md.push(`- ${skipped.length} variações documentadas não foram executadas: ${notExecutable} são respostas de falha interna (500/503), que exigiriam injeção de falhas, e ${skipped.length - notExecutable} não declaram JSON Schema de corpo JSON. Ver seção 5.`);
  if (created.length) md.push(`- ${created.map((r) => r.id).join(' e ')} ${created.length > 1 ? 'criaram registros' : 'criou um registro'} no banco em memória da API. Ver seção 4.`);
  if (manualRaw && !manualApplies) {
    md.push(`- ⚠️ A análise manual de \`analise-manual.json\` foi escrita para a execução de ${manualRaw._execucao ?? '(não informada)'} e não foi aplicada a esta.`);
  }
  md.push('');
  if (failed.length) {
    md.push('### Testes reprovados', '');
    md.push('| Teste | Operação | Status esperado → recebido | Principais erros |');
    md.push('|---|---|---|---|');
    for (const r of failed) {
      md.push(`| [${r.id}](#${r.id.toLowerCase()}) | ${inline(r.operation)} | ${r.expectedStatus} → ${r.response?.status ?? '—'} | ${cell(r.findings.slice(0, 3).join('<br>'))} |`);
    }
    md.push('');
  }

  md.push('## 2. Matriz de cobertura', '');
  md.push('| Operação | Status | Teste | Resultado |');
  md.push('|---|---|---|---|');
  for (const v of classification) {
    const op = inline(`${v.method} ${v.swaggerPath}`);
    if (v.kind === 'executar') {
      const r = byId.get(v.caseId);
      md.push(`| ${op} | ${v.status} | [${v.caseId}](#${v.caseId.toLowerCase()}) | ${ICON[r.verdict]} ${r.verdict} |`);
    } else {
      md.push(`| ${op} | ${v.status} | n/a | ⏭️ Não executado (${v.kind === 'fora-do-escopo' ? 'sem JSON Schema' : 'não provocável'}) |`);
    }
  }
  md.push('');

  md.push('## 3. Detalhamento dos testes', '');
  const tokenMasked = results.some((r) => r.response?.bodyText?.includes(SIGNATURE_MASK));
  const maskNote = tokenMasked ? ` No corpo da resposta do T05 a assinatura do JWT foi substituída por \`${SIGNATURE_MASK}\` (a validação usou o valor original).` : '';
  md.push(`> Os schemas exibidos são os do Swagger com as \`$ref\` expandidas; as anotações \`description\` e \`example\` foram omitidas por legibilidade (não participam da validação). Nos cabeçalhos das requisições o token JWT aparece abreviado.${maskNote}`, '');
  for (const r of results) {
    md.push(`### ${r.id}`, '');
    md.push(`**${inline(r.operation)} → ${r.expectedStatus}** · ${ICON[r.verdict]} **${r.verdict}**`, '');
    md.push(`- **Cenário:** ${r.scenario}`);
    md.push(`- **Origem do schema no Swagger:** ${inline(r.schemaOrigin.where)} → ${inline(r.schemaOrigin.what)}`);
    if (r.response) {
      md.push(`- **Resposta:** HTTP ${r.response.status} ${r.response.statusText ?? ''} · ${inline(r.response.contentType ?? 'sem Content-Type')}`);
    }
    md.push('');
    md.push('**1) Requisição enviada**', '', fence('http', formatRequest(r.request)), '');
    md.push(`**2) JSON Schema esperado** (\`application/json\`, HTTP ${r.expectedStatus})`, '', fence('json', pretty(r.schema, 0, true)), '');
    md.push('**3) JSON recebido no corpo da resposta**', '');
    if (!r.response) {
      md.push('_Sem resposta (a requisição não foi concluída)._', '');
    } else if (r.response.bodyJson !== null && r.response.bodyJson !== undefined) {
      const body = truncateLines(pretty(r.response.bodyJson), r.maxBodyLines);
      md.push(fence('json', body.text));
      if (body.truncated) md.push('', `_Corpo truncado nas primeiras ${r.maxBodyLines} de ${body.total} linhas; a íntegra está em [evidencias/${r.id}.json](evidencias/${r.id}.json)._`);
      md.push('');
    } else {
      md.push(fence('text', r.response.bodyText || '(corpo vazio)'), '');
    }
    md.push('**4) Possíveis erros identificados**', '');
    if (r.findings.length === 0) {
      md.push(`- Nenhum erro identificado: status ${r.expectedStatus} conforme o esperado, \`Content-Type\` JSON e corpo aderente ao schema.`);
    } else {
      for (const finding of r.findings) md.push(`- ❌ ${finding}`);
    }
    for (const note of r.notes) md.push(`- ⚠️ ${note}`);
    for (const line of manual[r.id] ?? []) md.push(`- 🔎 ${line}`);
    md.push('');
  }

  md.push('## 4. Efeitos colaterais no ambiente', '');
  if (created.length) {
    for (const r of created) {
      const body = r.response.bodyJson;
      md.push(`- ${r.id} (${inline(r.operation)}) criou ${body.email ? `o usuário id ${body.id} (${inline(body.email)})` : `a compra id ${body.id}${Array.isArray(body.items) ? ` (itens: ${body.items.map((i) => `${i.quantity}× produto ${i.productId}`).join(', ')})` : ''}`}.`);
    }
  } else {
    md.push('- Nenhum registro foi criado.');
  }
  md.push('- O banco é em memória: os dados voltam ao estado inicial quando a API reinicia.', '');

  md.push('## 5. Variações não executadas', '');
  md.push('| Operação | Status | Tipo | Motivo |');
  md.push('|---|---|---|---|');
  const groups = new Map();
  for (const v of skipped) {
    const key = `${v.kind}\n${v.reason}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(v);
  }
  for (const [key, variants] of groups) {
    const [kind, reason] = key.split('\n');
    const operations = variants.map((v) => inline(`${v.method} ${v.swaggerPath}`)).join('<br>');
    const statuses = [...new Set(variants.map((v) => v.status))].join(', ');
    md.push(`| ${operations} | ${statuses} | ${kind === 'fora-do-escopo' ? 'Sem JSON Schema' : 'Não provocável sem injeção de falhas'} | ${cell(reason)} |`);
  }
  md.push('');
  if (manual._contrato?.length) {
    md.push('## 6. Observações sobre o contrato (não são falhas das respostas)', '');
    for (const line of manual._contrato) md.push(`- ${line}`);
    md.push('');
  }
  md.push('## 7. Como reproduzir', '');
  md.push(fence('powershell', 'cd tests\\json-schema\nnpm install\nnode executar.mjs plano      # regera o plano (sem requisições)\nnode executar.mjs executar   # envia as requisições e regera este relatório'), '');
  writeFileSync(REPORT_FILE, `${md.join('\n')}\n`);
}

// ───────────────────────── Controle do validador ─────────────────────────

function selfCheck() {
  const schemaOf = (name) => cleanSchema(deref({ $ref: `#/components/schemas/${name}` }));
  const USER = { id: 1, name: 'Ana Souza', email: 'ana.souza@example.com', createdAt: '2026-12-02T01:00:00.000Z' };
  const PRODUCT = { id: 1, name: 'Arroz', description: 'Pacote de 5kg', price: 29.9, stock: 98, createdAt: '2026-12-02T01:00:00.000Z' };
  const ITEM = { productId: 1, productName: 'Arroz', unitPrice: 29.9, quantity: 2, subtotal: 59.8 };
  const PURCHASE = { id: 4, userId: 1, items: [ITEM], total: 59.8, createdAt: '2026-12-02T01:30:00.000Z' };
  const LOGIN = { accessToken: 'a.b.c', tokenType: 'Bearer', expiresIn: 3600, user: USER };
  const HEALTH = { status: 'ok', timestamp: '2026-12-02T01:30:00.000Z', uptimeSeconds: 125, version: '1.0.0', environment: 'development', checks: { database: { status: 'up', responseTimeMs: 0.05 } } };
  const ERROR = { error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos', requestId: 'abc' } };
  const list = (name) => ({ type: 'array', items: schemaOf(name) });

  const samples = [
    ['User válido', schemaOf('User'), USER, true],
    ['User: id como string', schemaOf('User'), { ...USER, id: '1' }, false],
    ['User: sem e-mail', schemaOf('User'), { id: 1, name: 'Ana', createdAt: USER.createdAt }, false],
    ['User: e-mail malformado', schemaOf('User'), { ...USER, email: 'sem-arroba' }, false],
    ['User: createdAt fora de date-time', schemaOf('User'), { ...USER, createdAt: '02/12/2026' }, false],
    ['Product válido com description nula (nullable)', schemaOf('Product'), { ...PRODUCT, description: null }, true],
    ['Product: price como string', schemaOf('Product'), { ...PRODUCT, price: '29.90' }, false],
    ['Product: stock negativo', schemaOf('Product'), { ...PRODUCT, stock: -1 }, false],
    ['Product: stock decimal', schemaOf('Product'), { ...PRODUCT, stock: 1.5 }, false],
    ['Product: sem description (campo obrigatório)', schemaOf('Product'), (({ description, ...rest }) => rest)(PRODUCT), false],
    ['LoginResponse válido', schemaOf('LoginResponse'), LOGIN, true],
    ['LoginResponse: tokenType fora do enum', schemaOf('LoginResponse'), { ...LOGIN, tokenType: 'bearer' }, false],
    ['LoginResponse: expiresIn como string', schemaOf('LoginResponse'), { ...LOGIN, expiresIn: '3600' }, false],
    ['ErrorResponse válido sem details', schemaOf('ErrorResponse'), ERROR, true],
    ['ErrorResponse: sem requestId', schemaOf('ErrorResponse'), { error: { code: 'X', message: 'm' } }, false],
    ['ErrorResponse: details como objeto', schemaOf('ErrorResponse'), { error: { ...ERROR.error, details: { a: 1 } } }, false],
    ['ErrorResponse: sem o envelope "error"', schemaOf('ErrorResponse'), { code: 'X', message: 'm', requestId: 'r' }, false],
    ['Purchase válida', schemaOf('Purchase'), PURCHASE, true],
    ['Purchase: unitPrice como string em item aninhado', schemaOf('Purchase'), { ...PURCHASE, items: [{ ...ITEM, unitPrice: '29.9' }] }, false],
    ['HealthResponse válido', schemaOf('HealthResponse'), HEALTH, true],
    ['HealthResponse: status fora do enum', schemaOf('HealthResponse'), { ...HEALTH, status: 'unknown' }, false],
    ['HealthResponse: database.status fora do enum', schemaOf('HealthResponse'), { ...HEALTH, checks: { database: { status: 'degraded' } } }, false],
    ['Lista de Product vazia', list('Product'), [], true],
    ['Lista de Product com item inválido', list('Product'), [{ ...PRODUCT, id: 'x' }], false],
    ['Lista com valor que não é array', list('Product'), PRODUCT, false],
  ];

  let mismatches = 0;
  for (const [label, schema, value, expectedValid] of samples) {
    const { valid, errors } = validate(schema, value);
    const ok = valid === expectedValid;
    if (!ok) mismatches += 1;
    console.log(`${ok ? 'OK ' : 'ERRO'} ${expectedValid ? 'deve passar ' : 'deve falhar '} ${label}${!valid ? `  [${errors.map((e) => e.path).join(', ')}]` : ''}`);
  }
  const extra = findUndeclared(schemaOf('Product'), { ...PRODUCT, passwordHash: 'x' });
  const extraOk = extra.length === 1 && extra[0] === '$.passwordHash';
  if (!extraOk) mismatches += 1;
  console.log(`${extraOk ? 'OK ' : 'ERRO'} propriedade não declarada é detectada  [${extra.join(', ')}]`);
  const openOk = findUndeclared(schemaOf('ErrorResponse'), { error: { ...ERROR.error, details: [{ qualquer: 1 }] } }).length === 0;
  if (!openOk) mismatches += 1;
  console.log(`${openOk ? 'OK ' : 'ERRO'} details (additionalProperties: true) não gera observação`);
  console.log(`\n${samples.length + 2} verificações, ${mismatches} divergência(s).`);
  if (mismatches) process.exit(1);
}

// ───────────────────────── Entrada ─────────────────────────

const MODES = { plano: writePlan, validador: selfCheck, executar: runAll, relatorio: regenerateReport };
const handler = MODES[process.argv[2]];
if (!handler) {
  console.error('Uso: node executar.mjs <plano|validador|executar|relatorio>');
  process.exit(2);
}
await handler();
