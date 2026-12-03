# Plano de testes: conformidade das respostas da API de Compras com o JSON Schema do Swagger

> Gerado por `node executar.mjs plano` **antes** da execução: nenhuma requisição foi enviada à API para produzi-lo. Registra todos os testes que serão executados. O resultado fica em [RELATORIO.md](RELATORIO.md).

## 1. Objetivo

Avaliar se o corpo JSON devolvido pela API de Compras (`http://localhost:3000`) para cada **operação** (verbo + endpoint) e cada **status code** documentado está em conformidade com o JSON Schema declarado no Swagger.

## 2. Regras e escopo

- Somente verificação de JSON Schema: **uma verificação por operação × status code** declarado no Swagger. Cada verificação usa **uma única requisição**.
- Nenhuma técnica de teste adicional (valores-limite, partições de equivalência, fuzzing, carga, segurança, injeção de falhas etc.).
- Os testes rodam em sequência, na ordem dos IDs (T01 a T25). O T05 (login) fornece o token usado pelos testes autenticados.
- Entram as variações cuja resposta declara um schema `application/json` e que podem ser provocadas por uma requisição comum de cliente. As demais estão na seção 7, com a justificativa.

## 3. Fonte do contrato

- Arquivo usado como referência: `docs/swagger.yaml` (OpenAPI 3.0.3).
- **Atenção:** o enunciado cita `src/docs/swagger.json`, que não existe no projeto. O `docs/swagger.yaml` é o arquivo que a API carrega ao iniciar e publica em `/docs.json`.
- Os schemas são lidos desse arquivo em tempo de execução, com as `$ref` resolvidas.

## 4. Como cada teste é avaliado

Um teste é **APROVADO** quando, ao mesmo tempo:

1. o status HTTP recebido é o esperado para a variação (comprova que a variação foi exercitada);
2. o `Content-Type` é `application/json` (como declarado em `content` no Swagger) e o corpo é um JSON válido;
3. o corpo valida contra o JSON Schema do Swagger para aquele status (Ajv 8 com `ajv-formats`: `type`, `required`, `enum`, `minimum`, `format` de `email` e `date-time` etc.).

Caso contrário o teste é **REPROVADO** e os motivos aparecem em "Possíveis erros identificados". Propriedades presentes na resposta e **não declaradas** no schema são anotadas como observação, sem reprovar (o Swagger não declara `additionalProperties: false`).

## 5. Dados de teste (do README)

- Usuário Ana: `ana.souza@example.com` / `Senha@123` (dona das compras 1 e 3). A compra 2 pertence ao Bruno.
- Produtos usados: 1 (Arroz), 3 (Café), 10 (Azeite, estoque 5) e 999 (inexistente).
- O e-mail do T02 é gerado na execução (`teste.schema.<AAAAMMDDHHMMSS>@example.com`) para que o cadastro seja sempre inédito.

## 6. Testes que serão executados (25)

| ID | Operação | Status | Cenário | Requisição | JSON Schema esperado (Swagger) |
|---|---|---|---|---|---|
| T01 | `GET /health` | 200 | API saudável (todas as verificações passam). | `GET /health`<br>sem `Authorization` | `#/components/schemas/HealthResponse` |
| T02 | `POST /auth/register` | 201 | Cadastro de usuário novo, com e-mail único gerado na execução. | `POST /auth/register`<br>sem `Authorization`<br>corpo: `{"name":"Teste Schema","email":"teste.schema.<AAAAMMDDHHMMSS>@example.com","password":"Senha@123"}` | `#/components/schemas/User` |
| T03 | `POST /auth/register` | 400 | Cadastro com campos inválidos (nome curto, e-mail malformado, senha curta). | `POST /auth/register`<br>sem `Authorization`<br>corpo: `{"name":"A","email":"email-invalido","password":"123"}` | `#/components/schemas/ErrorResponse` |
| T04 | `POST /auth/register` | 409 | Cadastro com e-mail já existente (usuário Ana, da base). | `POST /auth/register`<br>sem `Authorization`<br>corpo: `{"name":"Ana Souza","email":"ana.souza@example.com","password":"Senha@123"}` | `#/components/schemas/ErrorResponse` |
| T05 | `POST /auth/login` | 200 | Login válido da Ana. O `accessToken` recebido é reutilizado nos testes autenticados. | `POST /auth/login`<br>sem `Authorization`<br>corpo: `{"email":"ana.souza@example.com","password":"Senha@123"}` | `#/components/schemas/LoginResponse` |
| T06 | `POST /auth/login` | 400 | Login com e-mail malformado e sem senha. | `POST /auth/login`<br>sem `Authorization`<br>corpo: `{"email":"email-invalido"}` | `#/components/schemas/ErrorResponse` |
| T07 | `POST /auth/login` | 401 | Login com senha incorreta para a Ana. | `POST /auth/login`<br>sem `Authorization`<br>corpo: `{"email":"ana.souza@example.com","password":"SenhaErrada@999"}` | `#/components/schemas/ErrorResponse` |
| T08 | `GET /products` | 200 | Lista de produtos do catálogo. | `GET /products`<br>com token da Ana (obtido no T05) | `array de #/components/schemas/Product` |
| T09 | `GET /products` | 401 | Lista de produtos sem o cabeçalho `Authorization`. | `GET /products`<br>sem `Authorization` | `#/components/schemas/ErrorResponse` |
| T10 | `GET /products/{id}` | 200 | Consulta do produto 1 (Arroz Branco Tipo 1 5kg). | `GET /products/1`<br>com token da Ana (obtido no T05) | `#/components/schemas/Product` |
| T11 | `GET /products/{id}` | 400 | Consulta com id não numérico (`abc`). | `GET /products/abc`<br>com token da Ana (obtido no T05) | `#/components/schemas/ErrorResponse` |
| T12 | `GET /products/{id}` | 401 | Consulta do produto 1 sem token. | `GET /products/1`<br>sem `Authorization` | `#/components/schemas/ErrorResponse` |
| T13 | `GET /products/{id}` | 404 | Consulta de produto inexistente (id 999). | `GET /products/999`<br>com token da Ana (obtido no T05) | `#/components/schemas/ErrorResponse` |
| T14 | `POST /purchases` | 201 | Compra válida: 2× produto 1 e 1× produto 3 (exemplo do README). | `POST /purchases`<br>com token da Ana (obtido no T05)<br>corpo: `{"items":[{"productId":1,"quantity":2},{"productId":3,"quantity":1}]}` | `#/components/schemas/Purchase` |
| T15 | `POST /purchases` | 400 | Compra com corpo sem o campo obrigatório `items`. | `POST /purchases`<br>com token da Ana (obtido no T05)<br>corpo: `{}` | `#/components/schemas/ErrorResponse` |
| T16 | `POST /purchases` | 401 | Compra com corpo válido, porém sem token. | `POST /purchases`<br>sem `Authorization`<br>corpo: `{"items":[{"productId":1,"quantity":1}]}` | `#/components/schemas/ErrorResponse` |
| T17 | `POST /purchases` | 409 | Compra de 6× Azeite (produto 10, estoque 5): estoque insuficiente. | `POST /purchases`<br>com token da Ana (obtido no T05)<br>corpo: `{"items":[{"productId":10,"quantity":6}]}` | `#/components/schemas/ErrorResponse` |
| T18 | `POST /purchases` | 422 | Compra do produto inexistente 999. | `POST /purchases`<br>com token da Ana (obtido no T05)<br>corpo: `{"items":[{"productId":999,"quantity":1}]}` | `#/components/schemas/ErrorResponse` |
| T19 | `GET /purchases` | 200 | Lista das compras da Ana (compras 1 e 3 da base, mais a criada no T14). | `GET /purchases`<br>com token da Ana (obtido no T05) | `array de #/components/schemas/Purchase` |
| T20 | `GET /purchases` | 401 | Lista de compras sem token. | `GET /purchases`<br>sem `Authorization` | `#/components/schemas/ErrorResponse` |
| T21 | `GET /purchases/{id}` | 200 | Consulta da compra 1, que pertence à Ana. | `GET /purchases/1`<br>com token da Ana (obtido no T05) | `#/components/schemas/Purchase` |
| T22 | `GET /purchases/{id}` | 400 | Consulta com id não numérico (`abc`). | `GET /purchases/abc`<br>com token da Ana (obtido no T05) | `#/components/schemas/ErrorResponse` |
| T23 | `GET /purchases/{id}` | 401 | Consulta da compra 1 sem token. | `GET /purchases/1`<br>sem `Authorization` | `#/components/schemas/ErrorResponse` |
| T24 | `GET /purchases/{id}` | 404 | Ana consulta a compra 2, que pertence ao Bruno. | `GET /purchases/2`<br>com token da Ana (obtido no T05) | `#/components/schemas/ErrorResponse` |
| T25 | `GET /docs.json` | 200 | Contrato OpenAPI em JSON. | `GET /docs.json`<br>sem `Authorization` | `schema inline {"type":"object"}` |

## 7. Variações documentadas que não serão executadas (10)

| Operação | Status | Motivo |
|---|---|---|
| `GET /health` | 503 | Exige uma dependência indisponível (banco de dados fora do ar). Não pode ser provocado por uma requisição; exigiria injeção de falhas, técnica adicional vedada pelas regras. |
| `POST /auth/register` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `POST /auth/login` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /products` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /products/{id}` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /purchases` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `POST /purchases` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /purchases/{id}` | 500 | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /` | 302 | Resposta sem corpo; o Swagger declara apenas cabeçalhos, sem JSON Schema. |
| `GET /docs` | 200 | Resposta `text/html` (não é JSON); o Swagger não declara JSON Schema de corpo JSON. |

Cobertura do Swagger: 35 variações (operação × status) declaradas = 25 a executar + 10 não executadas (justificadas acima). O script falha se alguma variação ficar sem teste ou sem justificativa.

## 8. Efeitos colaterais esperados

O banco é em memória e a API não tem rotas de exclusão. O T02 cria um usuário e o T14 cria uma compra (baixando o estoque dos produtos 1 e 3). Esses dados permanecem até a API ser reiniciada.

