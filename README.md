# API de Compras

API REST para controle de compras, feita com **Node.js + Express**, autenticação por **token JWT**, banco de dados **em memória** (nada para instalar) e documentação **Swagger**.

> **Links rápidos** (com a API rodando; porta padrão 3000):
> **[Swagger UI → http://localhost:3000/docs](http://localhost:3000/docs)** · [Health check](http://localhost:3000/health) · [Contrato OpenAPI (JSON)](http://localhost:3000/docs.json)
> Abrir só o endereço base, [http://localhost:3000](http://localhost:3000), também redireciona para o Swagger.

**Sumário:** [Descrição](#descrição) · [Como instalar e executar](#como-instalar-e-executar) · [Endpoints](#endpoints) · [Dados de teste](#dados-de-teste) · [URLs importantes](#urls-importantes) · [Notas finais](#notas-finais) · [Licença](#licença)

---

## Descrição

Uma **compra** é uma lista de produtos e quantidades que o usuário quer pagar para levar para casa. Com esta API é possível:

- cadastrar usuários e fazer login (recebendo um token JWT);
- consultar o catálogo de produtos (com preço e estoque);
- realizar compras: o preço vem sempre do cadastro, o estoque é validado e baixado, e o total é calculado pelo servidor, tudo na mesma transação (ou a compra inteira é gravada, ou nada muda);
- consultar as próprias compras (cada usuário só enxerga as suas);
- verificar se a API está de pé em `/health` e consultar a documentação interativa em `/docs`.

**Tecnologias:** Node.js 22 · Express 5 · jsonwebtoken (JWT HS256) · `node:sqlite` (SQLite em memória, embutido no Node) · zod (validação) · yaml + Swagger UI (documentação).
Senhas são guardadas com **scrypt** (módulo `crypto` do Node) e o logger é próprio, sem dependências.

### Arquitetura em camadas

| Camada | Pasta | Responsabilidade |
|---|---|---|
| **Server** | `src/server/` | `server.js` inicia o banco, carrega os dados de teste, abre a porta e trata o encerramento; `app.js` monta o Express (middlewares + controllers); `seed.js` tem os dados de teste |
| **Controllers** | `src/controllers/` | **Declaram as rotas e os verbos HTTP** (`router.get`, `router.post`…), aplicam autenticação/validação e traduzem o resultado em resposta HTTP |
| **Middlewares** | `src/middlewares/` | Assuntos transversais: cabeçalhos de segurança, id e log de cada requisição, contexto assíncrono, autenticação JWT, validação, rota não encontrada e tratamento de erros |
| **Services** | `src/services/` | Regras de negócio (login, cadastro, compra com transação, health) |
| **Models** | `src/models/` | Entidades `User`, `Product`, `Purchase`, `PurchaseItem` (regras e serialização; o hash da senha nunca sai na resposta) |
| **Repositories** | `src/repositories/` | Único lugar com SQL: `database.js` (conexão em memória, transações), `schema.js` e um repositório por entidade |

```
Requisição ─► Server (app.js)
              └─ Middlewares globais: segurança → requestId/log → JSON → contexto
                 └─ Controller (rota + verbo)  ── usa ──►  authenticate / validate
                    └─ Service (regras)  ─────► Repository (SQL) ─► banco em memória
                                                       └─ devolve Models
Erros (AppError) em qualquer camada ─► middleware errorHandler ─► JSON padronizado
```

```
compras/
├── docs/swagger.yaml          # contrato OpenAPI 3.0 (fonte do /docs)
├── logs/                      # criada em tempo de execução (ignorada pelo Git)
├── src/
│   ├── server/                # Server
│   ├── controllers/           # Controllers
│   ├── middlewares/           # Middlewares
│   ├── services/              # Services
│   ├── models/                # Models
│   ├── repositories/          # Repositories
│   ├── config/                # leitura e validação das variáveis de ambiente
│   ├── errors/                # AppError e derivados
│   └── utils/                 # logger, contexto da requisição, senha, validação, dinheiro
├── tests/json-schema/         # conformidade das respostas com o JSON Schema do Swagger
├── .env.example
└── package.json
```

### Logs por camada

Cada camada registra seus eventos internos em um arquivo próprio dentro de `logs/` (e também no console). Os arquivos são JSON, uma linha por evento:

| Arquivo | Conteúdo |
|---|---|
| `server.log` | Inicialização, configuração, banco, carga de dados de teste, porta, encerramento, falhas globais |
| `controllers.log` | Requisições recebidas pelos controllers e respostas |
| `middlewares.log` | Início/fim de cada requisição (status e duração), falhas de autenticação e de validação, tradução de erros |
| `services.log` | Eventos de negócio: cadastro, login, compra criada, estoque insuficiente… |
| `models.log` | Montagem de entidades, regras de domínio e invariantes violadas |
| `repositories.log` | SQL executado (sem valores dos parâmetros), tempo de cada consulta, transações (início, commit, rollback) |
| `combined.log` | **Todos** os eventos, em ordem cronológica |
| `error.log` | Somente erros inesperados (nível `error`), com stack trace |

- **Níveis:** `error` (falha inesperada, HTTP 500), `warn` (erro do cliente ou situação anormal: 400/401/404/409/422), `info` (eventos de negócio e requisições) e `debug` (SQL, transações, detalhes). Padrão: `debug` em desenvolvimento e `info` em produção (`LOG_LEVEL`).
- **Rastreamento:** toda requisição recebe um `requestId` (cabeçalho `X-Request-Id`, também devolvido no corpo dos erros). Ele aparece em **todas** as linhas de log da requisição, em todas as camadas, junto com o `userId` quando autenticada.
- **Segurança dos logs:** senhas, tokens e hashes nunca são registrados, e e-mails aparecem mascarados (`an***@example.com`).
- **Rotação:** cada arquivo é rotacionado ao atingir `LOG_MAX_FILE_SIZE_MB` (5 MB), mantendo `LOG_MAX_FILES` arquivos antigos (`.log.1`, `.log.2`…).
- **Resiliência:** se você apagar um arquivo (ou a pasta `logs/`) com a API rodando, o logger recria o arquivo em até 1 segundo e volta a gravar normalmente (os eventos desse intervalo continuam aparecendo no console).

Para investigar um erro, pegue o `requestId` da resposta e filtre os logs:

```powershell
# PowerShell: toda a história da requisição, de ponta a ponta
Select-String -Path logs\combined.log -Pattern '<requestId>' | ForEach-Object Line
# últimos erros inesperados
Get-Content logs\error.log -Tail 20
```
```bash
grep '<requestId>' logs/combined.log
tail -n 20 logs/error.log
```

---

## Como instalar e executar

**Pré-requisito:** Node.js **22.13 ou superior** (a API usa o `node:sqlite` embutido; não é preciso instalar banco de dados).

```bash
git clone https://github.com/jeanduclos-coder/compras-api.git
cd compras-api
npm install     # instala as dependências
npm start       # sobe a API em http://localhost:3000 (Swagger em http://localhost:3000/docs)
npm run dev     # modo desenvolvimento: reinicia sozinho ao alterar src/ ou docs/
```

Ao iniciar, o log mostra o endereço da API, do `/health` e do `/docs`, além das rotas registradas.
Para parar, use `Ctrl+C` (o encerramento é gracioso: termina as requisições em andamento e fecha o banco).

### Configuração (opcional)

Tudo funciona sem configurar nada. Para personalizar, copie `.env.example` para `.env` (ou defina variáveis de ambiente):

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3000` | Porta HTTP |
| `HOST` | `127.0.0.1` | Interface de escuta (use `0.0.0.0` para aceitar conexões externas) |
| `NODE_ENV` | `development` | `production` exige `JWT_SECRET` |
| `JWT_SECRET` | aleatório a cada execução | Segredo de assinatura dos tokens. **Defina um valor fixo** se quiser que os tokens sobrevivam a reinícios (em produção é obrigatório, mínimo de 32 caracteres) |
| `JWT_EXPIRES_IN` | `1h` | Validade do token: segundos (`3600`) ou texto com unidade (`15m`, `1h`, `7d`) |
| `PASSWORD_HASH_COST` | `15` | Custo do hash scrypt (log2 de N). Reduza (ex.: `10`) para acelerar testes automatizados |
| `LOG_LEVEL` | `debug` (dev) / `info` (prod) | `error`, `warn`, `info`, `debug` ou `silent` |
| `LOG_TO_FILES` | `true` | Grava os arquivos de log em `LOG_DIR` |
| `LOG_DIR` | `logs` | Pasta dos logs (relativa à raiz do projeto) |
| `LOG_MAX_FILE_SIZE_MB` / `LOG_MAX_FILES` | `5` / `3` | Rotação dos arquivos de log |
| `SEED_DATA` | `true` | Carrega os [dados de teste](#dados-de-teste) ao iniciar |
| `SWAGGER_UI_ASSETS_URL` | jsDelivr | Origem dos arquivos do Swagger UI (útil se o CDN estiver bloqueado na sua rede) |

Valores inválidos impedem a inicialização com uma mensagem explicando o problema.

### Teste rápido

```powershell
# PowerShell
$base = 'http://localhost:3000'
Invoke-RestMethod "$base/health"

$login = Invoke-RestMethod "$base/auth/login" -Method Post -ContentType 'application/json' `
  -Body '{"email":"ana.souza@example.com","password":"Senha@123"}'
$headers = @{ Authorization = "Bearer $($login.accessToken)" }

Invoke-RestMethod "$base/products" -Headers $headers
Invoke-RestMethod "$base/purchases" -Method Post -Headers $headers -ContentType 'application/json' `
  -Body '{"items":[{"productId":1,"quantity":2},{"productId":3,"quantity":1}]}'
```
```bash
# bash / curl (Linux, macOS, WSL ou Git Bash). No Windows PowerShell prefira o trecho acima:
# o "curl" do PowerShell 5.1 é um alias de Invoke-WebRequest e o escape das aspas do JSON é diferente.
curl -s http://localhost:3000/health
curl -s -X POST http://localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"ana.souza@example.com","password":"Senha@123"}'          # copie o accessToken
TOKEN='cole-o-accessToken-aqui'
curl -s http://localhost:3000/products -H "Authorization: Bearer $TOKEN"
curl -s -X POST http://localhost:3000/purchases -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"items":[{"productId":1,"quantity":2},{"productId":3,"quantity":1}]}'
```

Preferindo a interface gráfica, abra **http://localhost:3000/docs**, faça login em `POST /auth/login` (use "Try it out"), clique em **Authorize**, cole o `accessToken` e teste os demais endpoints.

---

## Endpoints

Documentação completa (parâmetros, exemplos e todos os erros) no Swagger: `docs/swagger.yaml`, renderizado em `/docs`.

| Método | Rota | Auth | Descrição | Respostas |
|---|---|---|---|---|
| `GET` | `/health` | não | Saúde da API e do banco | `200` ok · `503` dependência indisponível |
| `POST` | `/auth/register` | não | Cadastra um usuário | `201` · `400` · `409` e-mail já cadastrado |
| `POST` | `/auth/login` | não | Autentica e devolve o token JWT | `200` · `400` · `401` credenciais inválidas |
| `GET` | `/products` | JWT | Lista os produtos com preço e estoque | `200` · `401` |
| `GET` | `/products/{id}` | JWT | Consulta um produto | `200` · `400` · `401` · `404` |
| `POST` | `/purchases` | JWT | Realiza uma compra | `201` · `400` · `401` · `409` estoque insuficiente · `422` produto inexistente |
| `GET` | `/purchases` | JWT | Lista as compras do usuário (mais recentes primeiro) | `200` · `401` |
| `GET` | `/purchases/{id}` | JWT | Consulta uma compra do usuário | `200` · `400` · `401` · `404` |
| `GET` | `/docs` | não | Swagger UI | `200` |
| `GET` | `/docs.json` | não | Contrato OpenAPI em JSON (importável no Postman/Insomnia) | `200` |
| `GET` | `/` | não | Atalho: redireciona para `/docs` | `302` |

Rotas protegidas exigem o cabeçalho `Authorization: Bearer <accessToken>`.

### Cadastro: `POST /auth/register`

```json
{ "name": "Maria Oliveira", "email": "maria.oliveira@example.com", "password": "Senha@123" }
```
A senha deve ter de 8 a 128 caracteres, com pelo menos uma letra e um número. O e-mail é guardado em minúsculas. Resposta `201`:
```json
{ "id": 4, "name": "Maria Oliveira", "email": "maria.oliveira@example.com", "createdAt": "2026-12-02T01:30:00.000Z" }
```

### Login: `POST /auth/login`

```json
{ "email": "ana.souza@example.com", "password": "Senha@123" }
```
Resposta `200`:
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": { "id": 1, "name": "Ana Souza", "email": "ana.souza@example.com", "createdAt": "2026-12-02T01:00:00.000Z" }
}
```
E-mail inexistente e senha incorreta recebem exatamente a mesma resposta `401` (não revela quais e-mails existem).

### Compra: `POST /purchases`

```json
{ "items": [ { "productId": 1, "quantity": 2 }, { "productId": 3, "quantity": 1 } ] }
```
Resposta `201` (com o cabeçalho `Location: /purchases/4`):
```json
{
  "id": 4,
  "userId": 1,
  "items": [
    { "productId": 1, "productName": "Arroz Branco Tipo 1 5kg", "unitPrice": 29.9, "quantity": 2, "subtotal": 59.8 },
    { "productId": 3, "productName": "Café Torrado e Moído 500g", "unitPrice": 18.9, "quantity": 1, "subtotal": 18.9 }
  ],
  "total": 78.7,
  "createdAt": "2026-12-02T01:30:00.000Z"
}
```
Regras: os preços são os do cadastro no momento da compra (o cliente não envia preço); itens com o mesmo `productId` têm as quantidades somadas; máximo de 50 itens por compra e 1000 unidades por item; se **qualquer** item falhar, nada é alterado. Valores em reais (BRL).

### Formato dos erros

Todo erro segue o mesmo formato. Use o `code` (estável) para tratar o erro no cliente e o `requestId` para achá-lo nos logs:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Estoque insuficiente para um ou mais produtos",
    "details": [ { "productId": 10, "productName": "Azeite Extra Virgem 500ml", "requested": 10, "available": 5 } ],
    "requestId": "3f2b8f0e-6a0c-4d3e-9a47-0d2f1f5a9c11"
  }
}
```

| Código | HTTP | Quando |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Campos inválidos (a lista está em `details`: `location`, `field`, `message`) |
| `INVALID_JSON` | 400 | Corpo que não é um JSON válido |
| `TOKEN_MISSING` / `INVALID_TOKEN` / `TOKEN_EXPIRED` | 401 | Sem token, token inválido ou expirado |
| `INVALID_CREDENTIALS` | 401 | E-mail ou senha incorretos |
| `PRODUCT_NOT_FOUND` | 404 / 422 | Produto inexistente (404 na consulta; 422 dentro de uma compra) |
| `PURCHASE_NOT_FOUND` | 404 | Compra inexistente **ou de outro usuário** |
| `ROUTE_NOT_FOUND` | 404 | Rota ou verbo inexistente |
| `EMAIL_ALREADY_REGISTERED` | 409 | E-mail já cadastrado |
| `INSUFFICIENT_STOCK` | 409 | Estoque insuficiente |
| `PAYLOAD_TOO_LARGE` | 413 | Corpo maior que 100 KB |
| `INTERNAL_ERROR` | 500 | Falha inesperada (detalhes e stack trace só nos logs) |

---

## Dados de teste

Carregados automaticamente a cada inicialização (desative com `SEED_DATA=false`). Como o banco é em memória, **tudo volta a este estado quando a API reinicia**. Os dados passam pelos mesmos serviços da API, então hash de senha, estoque e totais são reais.

### Usuários

Todos com a senha **`Senha@123`**.

| id | Nome | E-mail | Observação |
|---|---|---|---|
| 1 | Ana Souza | `ana.souza@example.com` | Tem as compras #1 e #3 |
| 2 | Bruno Lima | `bruno.lima@example.com` | Tem a compra #2 |
| 3 | Carla Mendes | `carla.mendes@example.com` | Sem compras (lista vazia) |

### Produtos

Estoque já considerando as compras de teste abaixo (é o que `GET /products` mostra logo após iniciar):

| id | Produto | Preço | Estoque |
|---|---|---|---|
| 1 | Arroz Branco Tipo 1 5kg | R$ 29,90 | 98 |
| 2 | Feijão Carioca 1kg | R$ 8,49 | 147 |
| 3 | Café Torrado e Moído 500g | R$ 18,90 | 79 |
| 4 | Leite Integral 1L | R$ 5,29 | 194 |
| 5 | Açúcar Refinado 1kg | R$ 4,99 | 120 |
| 6 | Óleo de Soja 900ml | R$ 7,79 | 90 |
| 7 | Macarrão Espaguete 500g | R$ 4,59 | 138 |
| 8 | Detergente Líquido 500ml | R$ 2,89 | 179 |
| 9 | Papel Higiênico 12 rolos | R$ 21,90 | 58 |
| 10 | Azeite Extra Virgem 500ml | R$ 39,90 | **5** (estoque baixo, para testar `INSUFFICIENT_STOCK`) |
| 11 | Chocolate Edição Limitada 300g | R$ 24,90 | **0** (esgotado) |

### Compras

| id | Usuário | Itens | Total |
|---|---|---|---|
| 1 | Ana | 2× Arroz, 3× Feijão, 1× Café | R$ 104,17 |
| 2 | Bruno | 6× Leite, 2× Macarrão, 1× Detergente | R$ 43,81 |
| 3 | Ana | 1× Azeite, 2× Papel Higiênico | R$ 83,70 |

### Cenários sugeridos

- Chamar `/products` **sem token** → `401 TOKEN_MISSING`.
- Comprar 6× Azeite (id 10) ou qualquer quantidade do Chocolate (id 11) → `409 INSUFFICIENT_STOCK`.
- Comprar o produto `999` → `422 PRODUCT_NOT_FOUND`.
- Logar como Ana e consultar `/purchases/2` (compra do Bruno) → `404 PURCHASE_NOT_FOUND`.
- Logar como Carla e listar `/purchases` → `[]`.
- Cadastrar um e-mail já existente → `409 EMAIL_ALREADY_REGISTERED`.

---

## URLs importantes

Com a API no ar na porta padrão:

| O quê | URL |
|---|---|
| API (base; redireciona para o Swagger) | [http://localhost:3000](http://localhost:3000) |
| Health check | [http://localhost:3000/health](http://localhost:3000/health) |
| **Swagger UI** | **[http://localhost:3000/docs](http://localhost:3000/docs)** |
| Contrato OpenAPI (JSON) | [http://localhost:3000/docs.json](http://localhost:3000/docs.json) |
| Arquivo Swagger | [`docs/swagger.yaml`](docs/swagger.yaml) |
| Logs | pasta `logs/` |

---

## Notas finais

- **Dados voláteis.** O banco é SQLite em memória: ao reiniciar a API, usuários, compras e estoque voltam ao estado dos dados de teste. A camada de repositórios concentra todo o SQL, o que facilita trocar por um banco persistente no futuro. Hoje ela é síncrona (o `node:sqlite` é síncrono); com um banco de rede, os repositórios passariam a ser assíncronos.
- **`node:sqlite` é experimental no Node 22.** A API mascara o aviso no console e o registra no log de inicialização. Se a versão do Node mudar, confira as notas de versão do módulo.
- **Tokens e reinícios.** Sem `JWT_SECRET`, cada execução usa um segredo novo, então os tokens antigos deixam de valer ao reiniciar (o Swagger UI lembra do token entre recarregamentos de página; se aparecer `401`, faça login novamente). Defina `JWT_SECRET` no `.env` para tokens estáveis.
- **Segurança já incluída:** senhas com scrypt, JWT com algoritmo fixo (HS256) e verificação de expiração, resposta idêntica para e-mail inexistente e senha errada, cabeçalhos de segurança, validação de toda entrada, limite de 100 KB por corpo, escuta apenas em `127.0.0.1` por padrão e logs sem dados sensíveis. **Não incluídos (fora do escopo):** limite de tentativas (rate limit), CORS, HTTPS, refresh token, perfis/permissões e cadastro de produtos pela API (o catálogo é somente leitura).
- **Dinheiro** trafega em centavos (inteiros) internamente para evitar erros de ponto flutuante, e é exposto em reais.
- **Concorrência.** A compra roda em uma transação síncrona única: a validação de estoque e a baixa não podem ser intercaladas por outra requisição (nem dois cadastros simultâneos com o mesmo e-mail passam).
- **Testes automatizados:** a API não traz testes unitários nem de integração. O que existe é a verificação de conformidade das respostas com o JSON Schema do Swagger, em [`tests/json-schema/`](tests/json-schema/): com a API no ar, rode `npm install` e `node executar.mjs executar` dentro dessa pasta (o relatório sai em `RELATORIO.md`; a execução cadastra um usuário e cria uma compra). Para escrever os seus, `createApp()` (em `src/server/app.js`) monta o Express sem abrir porta; chame `database.init()` (de `src/repositories/database.js`) antes e, se quiser dados, `seedDatabase()` (de `src/server/seed.js`). Para testes rápidos e silenciosos use `LOG_LEVEL=silent`, `LOG_TO_FILES=false` e `PASSWORD_HASH_COST=10`; `start()` aceita `PORT=0` (porta livre aleatória).
- **Swagger UI via CDN.** A página `/docs` carrega o Swagger UI do jsDelivr (com verificação de integridade SRI), o que evita adicionar mais uma dependência ao projeto. Sem acesso a esse CDN a página mostra um aviso, mas `/docs.json` continua funcionando; use `SWAGGER_UI_ASSETS_URL` para apontar outra origem.
- **Erro no `docs/swagger.yaml`:** o arquivo é lido ao iniciar. Se tiver um erro de sintaxe, a API não sobe e o motivo (com linha e coluna) aparece no console e em `logs/server.log` e `logs/error.log`.

---

## Licença

Distribuído sob a licença MIT. Veja o arquivo [LICENSE](LICENSE).
