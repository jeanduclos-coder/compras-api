# Relatório de testes: conformidade das respostas da API de Compras com o JSON Schema do Swagger

- **API testada:** `http://localhost:3000`
- **Contrato (oráculo):** `docs/swagger.yaml` (OpenAPI 3.0.3); o enunciado cita `src/docs/swagger.json`, que não existe no projeto.
- **Consistência do oráculo:** o corpo de `GET /docs.json` servido pela API em execução (T25) é **estruturalmente idêntico** ao `docs/swagger.yaml` (comparação profunda).
- **Execução:** 2026-12-02T21:54:36-03:00 até 2026-12-02T21:54:37-03:00
- **Ferramentas:** Node v22.22.0, Ajv 8.20.0 + ajv-formats; script `executar.mjs`
- **Plano:** [PLANO-DE-TESTES.md](PLANO-DE-TESTES.md) · **Evidências brutas:** [evidencias/](evidencias/)

## 1. Resumo

- Variações (operação × status) declaradas no Swagger: **35**
- Executadas: **25**; aprovadas: **25**; reprovadas/bloqueadas: **0**
- Não executadas: **10** (seção 5)
- Testes com observação sobre propriedades não declaradas no schema: **0**

### Conclusões

- **Nenhuma divergência encontrada.** Nas 25 variações executadas o status HTTP foi o esperado, o `Content-Type` foi `application/json` e o corpo validou contra o JSON Schema do Swagger, sem propriedades fora do schema.
- 10 variações documentadas não foram executadas: 8 são respostas de falha interna (500/503), que exigiriam injeção de falhas, e 2 não declaram JSON Schema de corpo JSON. Ver seção 5.
- T02 e T14 criaram registros no banco em memória da API. Ver seção 4.

## 2. Matriz de cobertura

| Operação | Status | Teste | Resultado |
|---|---|---|---|
| `GET /health` | 200 | [T01](#t01) | ✅ APROVADO |
| `GET /health` | 503 | n/a | ⏭️ Não executado (não provocável) |
| `POST /auth/register` | 201 | [T02](#t02) | ✅ APROVADO |
| `POST /auth/register` | 400 | [T03](#t03) | ✅ APROVADO |
| `POST /auth/register` | 409 | [T04](#t04) | ✅ APROVADO |
| `POST /auth/register` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `POST /auth/login` | 200 | [T05](#t05) | ✅ APROVADO |
| `POST /auth/login` | 400 | [T06](#t06) | ✅ APROVADO |
| `POST /auth/login` | 401 | [T07](#t07) | ✅ APROVADO |
| `POST /auth/login` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `GET /products` | 200 | [T08](#t08) | ✅ APROVADO |
| `GET /products` | 401 | [T09](#t09) | ✅ APROVADO |
| `GET /products` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `GET /products/{id}` | 200 | [T10](#t10) | ✅ APROVADO |
| `GET /products/{id}` | 400 | [T11](#t11) | ✅ APROVADO |
| `GET /products/{id}` | 401 | [T12](#t12) | ✅ APROVADO |
| `GET /products/{id}` | 404 | [T13](#t13) | ✅ APROVADO |
| `GET /products/{id}` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `GET /purchases` | 200 | [T19](#t19) | ✅ APROVADO |
| `GET /purchases` | 401 | [T20](#t20) | ✅ APROVADO |
| `GET /purchases` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `POST /purchases` | 201 | [T14](#t14) | ✅ APROVADO |
| `POST /purchases` | 400 | [T15](#t15) | ✅ APROVADO |
| `POST /purchases` | 401 | [T16](#t16) | ✅ APROVADO |
| `POST /purchases` | 409 | [T17](#t17) | ✅ APROVADO |
| `POST /purchases` | 422 | [T18](#t18) | ✅ APROVADO |
| `POST /purchases` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `GET /purchases/{id}` | 200 | [T21](#t21) | ✅ APROVADO |
| `GET /purchases/{id}` | 400 | [T22](#t22) | ✅ APROVADO |
| `GET /purchases/{id}` | 401 | [T23](#t23) | ✅ APROVADO |
| `GET /purchases/{id}` | 404 | [T24](#t24) | ✅ APROVADO |
| `GET /purchases/{id}` | 500 | n/a | ⏭️ Não executado (não provocável) |
| `GET /` | 302 | n/a | ⏭️ Não executado (sem JSON Schema) |
| `GET /docs` | 200 | n/a | ⏭️ Não executado (sem JSON Schema) |
| `GET /docs.json` | 200 | [T25](#t25) | ✅ APROVADO |

## 3. Detalhamento dos testes

> Os schemas exibidos são os do Swagger com as `$ref` expandidas; as anotações `description` e `example` foram omitidas por legibilidade (não participam da validação). Nos cabeçalhos das requisições o token JWT aparece abreviado. No corpo da resposta do T05 a assinatura do JWT foi substituída por `<assinatura-omitida>` (a validação usou o valor original).

### T01

**`GET /health` → 200** · ✅ **APROVADO**

- **Cenário:** API saudável (todas as verificações passam).
- **Origem do schema no Swagger:** `paths./health.get.responses.200` → `#/components/schemas/HealthResponse`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/health
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "object",
  "required": ["status", "timestamp", "uptimeSeconds", "version", "environment", "checks"],
  "properties": {
    "status": { "type": "string", "enum": ["ok", "error"] },
    "timestamp": { "type": "string", "format": "date-time" },
    "uptimeSeconds": { "type": "integer" },
    "version": { "type": "string" },
    "environment": { "type": "string" },
    "checks": {
      "type": "object",
      "required": ["database"],
      "properties": {
        "database": {
          "type": "object",
          "required": ["status"],
          "properties": {
            "status": { "type": "string", "enum": ["up", "down"] },
            "responseTimeMs": { "type": "number" }
          }
        }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "status": "ok",
  "timestamp": "2026-12-03T00:54:36.369Z",
  "uptimeSeconds": 5891,
  "version": "1.0.0",
  "environment": "development",
  "checks": {
    "database": {
      "status": "up",
      "responseTimeMs": 0.53
    }
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T02

**`POST /auth/register` → 201** · ✅ **APROVADO**

- **Cenário:** Cadastro de usuário novo, com e-mail único gerado na execução.
- **Origem do schema no Swagger:** `paths./auth/register.post.responses.201` → `#/components/schemas/User`
- **Resposta:** HTTP 201 Created · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/register
Accept: application/json
Content-Type: application/json

{
  "name": "Teste Schema",
  "email": "teste.schema.20261202215436@example.com",
  "password": "Senha@123"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 201)

```json
{
  "type": "object",
  "required": ["id", "name", "email", "createdAt"],
  "properties": {
    "id": { "type": "integer" },
    "name": { "type": "string" },
    "email": { "type": "string", "format": "email" },
    "createdAt": { "type": "string", "format": "date-time" }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "id": 4,
  "name": "Teste Schema",
  "email": "teste.schema.20261202215436@example.com",
  "createdAt": "2026-12-03T00:54:36.702Z"
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 201 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T03

**`POST /auth/register` → 400** · ✅ **APROVADO**

- **Cenário:** Cadastro com campos inválidos (nome curto, e-mail malformado, senha curta).
- **Origem do schema no Swagger:** `#/components/responses/ValidationError` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 400 Bad Request · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/register
Accept: application/json
Content-Type: application/json

{
  "name": "A",
  "email": "email-invalido",
  "password": "123"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 400)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "details": [
      {
        "location": "body",
        "field": "name",
        "message": "Deve ter pelo menos 2 caracteres"
      },
      {
        "location": "body",
        "field": "email",
        "message": "E-mail inválido"
      },
      {
        "location": "body",
        "field": "password",
        "message": "Deve ter pelo menos 8 caracteres"
      },
      {
        "location": "body",
        "field": "password",
        "message": "Deve conter pelo menos uma letra"
      }
    ],
    "requestId": "1a1490f7-7e83-447e-be98-0e186a602497"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 400 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. Os itens recebidos (`location`, `field`, `message`) coincidem com a descrição textual do Swagger.

### T04

**`POST /auth/register` → 409** · ✅ **APROVADO**

- **Cenário:** Cadastro com e-mail já existente (usuário Ana, da base).
- **Origem do schema no Swagger:** `paths./auth/register.post.responses.409` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 409 Conflict · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/register
Accept: application/json
Content-Type: application/json

{
  "name": "Ana Souza",
  "email": "ana.souza@example.com",
  "password": "Senha@123"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 409)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "EMAIL_ALREADY_REGISTERED",
    "message": "E-mail já cadastrado",
    "requestId": "d707802d-5815-492b-8072-edb120e4159b"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 409 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T05

**`POST /auth/login` → 200** · ✅ **APROVADO**

- **Cenário:** Login válido da Ana. O `accessToken` recebido é reutilizado nos testes autenticados.
- **Origem do schema no Swagger:** `paths./auth/login.post.responses.200` → `#/components/schemas/LoginResponse`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/login
Accept: application/json
Content-Type: application/json

{
  "email": "ana.souza@example.com",
  "password": "Senha@123"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "object",
  "required": ["accessToken", "tokenType", "expiresIn", "user"],
  "properties": {
    "accessToken": { "type": "string" },
    "tokenType": { "type": "string", "enum": ["Bearer"] },
    "expiresIn": { "type": "integer" },
    "user": {
      "type": "object",
      "required": ["id", "name", "email", "createdAt"],
      "properties": {
        "id": { "type": "integer" },
        "name": { "type": "string" },
        "email": { "type": "string", "format": "email" },
        "createdAt": { "type": "string", "format": "date-time" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJlbWFpbCI6ImFuYS5zb3V6YUBleGFtcGxlLmNvbSIsImlhdCI6MTc5NjI1OTI3NiwiZXhwIjoxNzk2MjYyODc2LCJzdWIiOiIxIn0.<assinatura-omitida>",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 1,
    "name": "Ana Souza",
    "email": "ana.souza@example.com",
    "createdAt": "2026-12-02T23:16:37.747Z"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T06

**`POST /auth/login` → 400** · ✅ **APROVADO**

- **Cenário:** Login com e-mail malformado e sem senha.
- **Origem do schema no Swagger:** `#/components/responses/ValidationError` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 400 Bad Request · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/login
Accept: application/json
Content-Type: application/json

{
  "email": "email-invalido"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 400)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "details": [
      {
        "location": "body",
        "field": "email",
        "message": "E-mail inválido"
      },
      {
        "location": "body",
        "field": "password",
        "message": "Campo obrigatório"
      }
    ],
    "requestId": "c90a1e4c-6d8d-4268-9ad5-af01994d78c5"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 400 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. Os itens recebidos (`location`, `field`, `message`) coincidem com a descrição textual do Swagger.

### T07

**`POST /auth/login` → 401** · ✅ **APROVADO**

- **Cenário:** Login com senha incorreta para a Ana.
- **Origem do schema no Swagger:** `paths./auth/login.post.responses.401` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/auth/login
Accept: application/json
Content-Type: application/json

{
  "email": "ana.souza@example.com",
  "password": "SenhaErrada@999"
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "E-mail ou senha inválidos",
    "requestId": "adc3703b-e0c5-4fc6-a100-01ca4dfb4ddf"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T08

**`GET /products` → 200** · ✅ **APROVADO**

- **Cenário:** Lista de produtos do catálogo.
- **Origem do schema no Swagger:** `paths./products.get.responses.200` → `array de #/components/schemas/Product`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "array",
  "items": {
    "type": "object",
    "required": ["id", "name", "description", "price", "stock", "createdAt"],
    "properties": {
      "id": { "type": "integer" },
      "name": { "type": "string" },
      "description": { "type": "string", "nullable": true },
      "price": { "type": "number", "format": "double" },
      "stock": { "type": "integer", "minimum": 0 },
      "createdAt": { "type": "string", "format": "date-time" }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
[
  {
    "id": 1,
    "name": "Arroz Branco Tipo 1 5kg",
    "description": "Pacote de arroz branco tipo 1 com 5kg.",
    "price": 29.9,
    "stock": 98,
    "createdAt": "2026-12-02T23:16:38.166Z"
  },
  {
    "id": 2,
    "name": "Feijão Carioca 1kg",
    "description": "Feijão carioca tipo 1, pacote de 1kg.",
    "price": 8.49,
    "stock": 147,
    "createdAt": "2026-12-02T23:16:38.166Z"
  },
  {
    "id": 3,
    "name": "Café Torrado e Moído 500g",
    "description": "Café torrado e moído, embalagem a vácuo de 500g.",
    "price": 18.9,
    "stock": 79,
    "createdAt": "2026-12-02T23:16:38.167Z"
  },
  {
    "id": 4,
    "name": "Leite Integral 1L",
    "description": "Leite UHT integral, caixa de 1 litro.",
    "price": 5.29,
    "stock": 194,
    "createdAt": "2026-12-02T23:16:38.167Z"
  },
  {
    "id": 5,
    "name": "Açúcar Refinado 1kg",
    "description": "Açúcar refinado, pacote de 1kg.",
    "price": 4.99,
    "stock": 120,
    "createdAt": "2026-12-02T23:16:38.168Z"
  },
  {
    "id": 6,
    "name": "Óleo de Soja 900ml",
    "description": "Óleo de soja refinado, garrafa de 900ml.",
    "price": 7.79,
    "stock": 90,
    "createdAt": "2026-12-02T23:16:38.168Z"
  },
  {
    "id": 7,
    "name": "Macarrão Espaguete 500g",
    "description": "Macarrão espaguete de sêmola, pacote de 500g.",
    "price": 4.59,
    "stock": 138,
    "createdAt": "2026-12-02T23:16:38.168Z"
  },
  {
    "id": 8,
    "name": "Detergente Líquido 500ml",
    "description": "Detergente líquido neutro, frasco de 500ml.",
    "price": 2.89,
    "stock": 179,
    "createdAt": "2026-12-02T23:16:38.169Z"
  },
  {
    "id": 9,
    "name": "Papel Higiênico 12 rolos",
    "description": "Papel higiênico folha dupla, pacote com 12 rolos.",
    "price": 21.9,
    "stock": 58,
    "createdAt": "2026-12-02T23:16:38.169Z"
  },
  {
    "id": 10,
    "name": "Azeite Extra Virgem 500ml",
    "description": "Azeite de oliva extra virgem, garrafa de 500ml.",
    "price": 39.9,
    "stock": 5,
    "createdAt": "2026-12-02T23:16:38.170Z"
  },
  {
    "id": 11,
    "name": "Chocolate Edição Limitada 300g",
    "description": "Chocolate ao leite, edição limitada de 300g.",
    "price": 24.9,
    "stock": 0,
    "createdAt": "2026-12-02T23:16:38.170Z"
  }
]
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T09

**`GET /products` → 401** · ✅ **APROVADO**

- **Cenário:** Lista de produtos sem o cabeçalho `Authorization`.
- **Origem do schema no Swagger:** `#/components/responses/Unauthorized` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "TOKEN_MISSING",
    "message": "Token de autenticação não informado",
    "requestId": "4793ae7e-0949-4c76-b563-25cbe65fb1a8"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T10

**`GET /products/{id}` → 200** · ✅ **APROVADO**

- **Cenário:** Consulta do produto 1 (Arroz Branco Tipo 1 5kg).
- **Origem do schema no Swagger:** `paths./products/{id}.get.responses.200` → `#/components/schemas/Product`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products/1
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "object",
  "required": ["id", "name", "description", "price", "stock", "createdAt"],
  "properties": {
    "id": { "type": "integer" },
    "name": { "type": "string" },
    "description": { "type": "string", "nullable": true },
    "price": { "type": "number", "format": "double" },
    "stock": { "type": "integer", "minimum": 0 },
    "createdAt": { "type": "string", "format": "date-time" }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "id": 1,
  "name": "Arroz Branco Tipo 1 5kg",
  "description": "Pacote de arroz branco tipo 1 com 5kg.",
  "price": 29.9,
  "stock": 98,
  "createdAt": "2026-12-02T23:16:38.166Z"
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T11

**`GET /products/{id}` → 400** · ✅ **APROVADO**

- **Cenário:** Consulta com id não numérico (`abc`).
- **Origem do schema no Swagger:** `#/components/responses/ValidationError` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 400 Bad Request · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products/abc
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 400)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "details": [
      {
        "location": "params",
        "field": "id",
        "message": "Deve ser um número inteiro positivo"
      }
    ],
    "requestId": "60c6a170-4e89-4437-86d7-64d98fc7d7ed"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 400 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. O item recebido (`location`, `field`, `message`) coincide com a descrição textual do Swagger.

### T12

**`GET /products/{id}` → 401** · ✅ **APROVADO**

- **Cenário:** Consulta do produto 1 sem token.
- **Origem do schema no Swagger:** `#/components/responses/Unauthorized` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products/1
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "TOKEN_MISSING",
    "message": "Token de autenticação não informado",
    "requestId": "b5291697-4fc9-40ee-84f9-090bc8353db0"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T13

**`GET /products/{id}` → 404** · ✅ **APROVADO**

- **Cenário:** Consulta de produto inexistente (id 999).
- **Origem do schema no Swagger:** `paths./products/{id}.get.responses.404` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 404 Not Found · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/products/999
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 404)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Produto não encontrado",
    "requestId": "1bfc17de-87ed-4203-a561-19536a6b62ea"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 404 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T14

**`POST /purchases` → 201** · ✅ **APROVADO**

- **Cenário:** Compra válida: 2× produto 1 e 1× produto 3 (exemplo do README).
- **Origem do schema no Swagger:** `paths./purchases.post.responses.201` → `#/components/schemas/Purchase`
- **Resposta:** HTTP 201 Created · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/purchases
Accept: application/json
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]

{
  "items": [
    {
      "productId": 1,
      "quantity": 2
    },
    {
      "productId": 3,
      "quantity": 1
    }
  ]
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 201)

```json
{
  "type": "object",
  "required": ["id", "userId", "items", "total", "createdAt"],
  "properties": {
    "id": { "type": "integer" },
    "userId": { "type": "integer" },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["productId", "productName", "unitPrice", "quantity", "subtotal"],
        "properties": {
          "productId": { "type": "integer" },
          "productName": { "type": "string" },
          "unitPrice": { "type": "number", "format": "double" },
          "quantity": { "type": "integer" },
          "subtotal": { "type": "number", "format": "double" }
        }
      }
    },
    "total": { "type": "number", "format": "double" },
    "createdAt": { "type": "string", "format": "date-time" }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "id": 4,
  "userId": 1,
  "items": [
    {
      "productId": 1,
      "productName": "Arroz Branco Tipo 1 5kg",
      "unitPrice": 29.9,
      "quantity": 2,
      "subtotal": 59.8
    },
    {
      "productId": 3,
      "productName": "Café Torrado e Moído 500g",
      "unitPrice": 18.9,
      "quantity": 1,
      "subtotal": 18.9
    }
  ],
  "total": 78.7,
  "createdAt": "2026-12-03T00:54:37.335Z"
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 201 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T15

**`POST /purchases` → 400** · ✅ **APROVADO**

- **Cenário:** Compra com corpo sem o campo obrigatório `items`.
- **Origem do schema no Swagger:** `#/components/responses/ValidationError` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 400 Bad Request · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/purchases
Accept: application/json
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]

{}
```

**2) JSON Schema esperado** (`application/json`, HTTP 400)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "details": [
      {
        "location": "body",
        "field": "items",
        "message": "Campo obrigatório"
      }
    ],
    "requestId": "b2cee42d-85bc-40a3-8de4-334d55969879"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 400 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. O item recebido (`location`, `field`, `message`) coincide com a descrição textual do Swagger.

### T16

**`POST /purchases` → 401** · ✅ **APROVADO**

- **Cenário:** Compra com corpo válido, porém sem token.
- **Origem do schema no Swagger:** `#/components/responses/Unauthorized` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/purchases
Accept: application/json
Content-Type: application/json

{
  "items": [
    {
      "productId": 1,
      "quantity": 1
    }
  ]
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "TOKEN_MISSING",
    "message": "Token de autenticação não informado",
    "requestId": "a3d58c51-04e7-47d2-82b7-e910dba24b86"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T17

**`POST /purchases` → 409** · ✅ **APROVADO**

- **Cenário:** Compra de 6× Azeite (produto 10, estoque 5): estoque insuficiente.
- **Origem do schema no Swagger:** `paths./purchases.post.responses.409` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 409 Conflict · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/purchases
Accept: application/json
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]

{
  "items": [
    {
      "productId": 10,
      "quantity": 6
    }
  ]
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 409)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Estoque insuficiente para um ou mais produtos",
    "details": [
      {
        "productId": 10,
        "productName": "Azeite Extra Virgem 500ml",
        "requested": 6,
        "available": 5
      }
    ],
    "requestId": "e6c05c78-e02b-48e1-833f-069c0b7644c7"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 409 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. O item recebido (`productId`, `productName`, `requested`, `available`) coincide com a descrição textual do Swagger.

### T18

**`POST /purchases` → 422** · ✅ **APROVADO**

- **Cenário:** Compra do produto inexistente 999.
- **Origem do schema no Swagger:** `paths./purchases.post.responses.422` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 422 Unprocessable Entity · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
POST http://localhost:3000/purchases
Accept: application/json
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]

{
  "items": [
    {
      "productId": 999,
      "quantity": 1
    }
  ]
}
```

**2) JSON Schema esperado** (`application/json`, HTTP 422)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "PRODUCT_NOT_FOUND",
    "message": "Um ou mais produtos informados não existem",
    "details": [
      {
        "productId": 999
      }
    ],
    "requestId": "e9d19b41-9ea4-441b-bacc-a6efc347e558"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 422 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. O item recebido (`productId`) coincide com a descrição textual do Swagger.

### T19

**`GET /purchases` → 200** · ✅ **APROVADO**

- **Cenário:** Lista das compras da Ana (compras 1 e 3 da base, mais a criada no T14).
- **Origem do schema no Swagger:** `paths./purchases.get.responses.200` → `array de #/components/schemas/Purchase`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "array",
  "items": {
    "type": "object",
    "required": ["id", "userId", "items", "total", "createdAt"],
    "properties": {
      "id": { "type": "integer" },
      "userId": { "type": "integer" },
      "items": {
        "type": "array",
        "items": {
          "type": "object",
          "required": ["productId", "productName", "unitPrice", "quantity", "subtotal"],
          "properties": {
            "productId": { "type": "integer" },
            "productName": { "type": "string" },
            "unitPrice": { "type": "number", "format": "double" },
            "quantity": { "type": "integer" },
            "subtotal": { "type": "number", "format": "double" }
          }
        }
      },
      "total": { "type": "number", "format": "double" },
      "createdAt": { "type": "string", "format": "date-time" }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
[
  {
    "id": 4,
    "userId": 1,
    "items": [
      {
        "productId": 1,
        "productName": "Arroz Branco Tipo 1 5kg",
        "unitPrice": 29.9,
        "quantity": 2,
        "subtotal": 59.8
      },
      {
        "productId": 3,
        "productName": "Café Torrado e Moído 500g",
        "unitPrice": 18.9,
        "quantity": 1,
        "subtotal": 18.9
      }
    ],
    "total": 78.7,
    "createdAt": "2026-12-03T00:54:37.335Z"
  },
  {
    "id": 3,
    "userId": 1,
    "items": [
      {
        "productId": 10,
        "productName": "Azeite Extra Virgem 500ml",
        "unitPrice": 39.9,
        "quantity": 1,
        "subtotal": 39.9
      },
      {
        "productId": 9,
        "productName": "Papel Higiênico 12 rolos",
        "unitPrice": 21.9,
        "quantity": 2,
        "subtotal": 43.8
      }
    ],
    "total": 83.7,
    "createdAt": "2026-12-02T23:16:38.202Z"
  },
  {
    "id": 1,
    "userId": 1,
    "items": [
      {
        "productId": 1,
        "productName": "Arroz Branco Tipo 1 5kg",
        "unitPrice": 29.9,
        "quantity": 2,
        "subtotal": 59.8
      },
      {
        "productId": 2,
        "productName": "Feijão Carioca 1kg",
        "unitPrice": 8.49,
        "quantity": 3,
        "subtotal": 25.47
      },
      {
        "productId": 3,
        "productName": "Café Torrado e Moído 500g",
        "unitPrice": 18.9,
        "quantity": 1,
        "subtotal": 18.9
      }
    ],
    "total": 104.17,
    "createdAt": "2026-12-02T23:16:38.176Z"
  }
]
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T20

**`GET /purchases` → 401** · ✅ **APROVADO**

- **Cenário:** Lista de compras sem token.
- **Origem do schema no Swagger:** `#/components/responses/Unauthorized` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "TOKEN_MISSING",
    "message": "Token de autenticação não informado",
    "requestId": "dea22665-654a-483b-bc5f-27e7ad1c4835"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T21

**`GET /purchases/{id}` → 200** · ✅ **APROVADO**

- **Cenário:** Consulta da compra 1, que pertence à Ana.
- **Origem do schema no Swagger:** `paths./purchases/{id}.get.responses.200` → `#/components/schemas/Purchase`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases/1
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{
  "type": "object",
  "required": ["id", "userId", "items", "total", "createdAt"],
  "properties": {
    "id": { "type": "integer" },
    "userId": { "type": "integer" },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["productId", "productName", "unitPrice", "quantity", "subtotal"],
        "properties": {
          "productId": { "type": "integer" },
          "productName": { "type": "string" },
          "unitPrice": { "type": "number", "format": "double" },
          "quantity": { "type": "integer" },
          "subtotal": { "type": "number", "format": "double" }
        }
      }
    },
    "total": { "type": "number", "format": "double" },
    "createdAt": { "type": "string", "format": "date-time" }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "id": 1,
  "userId": 1,
  "items": [
    {
      "productId": 1,
      "productName": "Arroz Branco Tipo 1 5kg",
      "unitPrice": 29.9,
      "quantity": 2,
      "subtotal": 59.8
    },
    {
      "productId": 2,
      "productName": "Feijão Carioca 1kg",
      "unitPrice": 8.49,
      "quantity": 3,
      "subtotal": 25.47
    },
    {
      "productId": 3,
      "productName": "Café Torrado e Moído 500g",
      "unitPrice": 18.9,
      "quantity": 1,
      "subtotal": 18.9
    }
  ],
  "total": 104.17,
  "createdAt": "2026-12-02T23:16:38.176Z"
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T22

**`GET /purchases/{id}` → 400** · ✅ **APROVADO**

- **Cenário:** Consulta com id não numérico (`abc`).
- **Origem do schema no Swagger:** `#/components/responses/ValidationError` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 400 Bad Request · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases/abc
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 400)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados da requisição inválidos",
    "details": [
      {
        "location": "params",
        "field": "id",
        "message": "Deve ser um número inteiro positivo"
      }
    ],
    "requestId": "eed44702-4932-479e-8c48-86ca1cd01520"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 400 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.
- 🔎 O schema declara `details` como lista de objetos livres (`additionalProperties: true`), então só garante que é uma lista de objetos. O item recebido (`location`, `field`, `message`) coincide com a descrição textual do Swagger.

### T23

**`GET /purchases/{id}` → 401** · ✅ **APROVADO**

- **Cenário:** Consulta da compra 1 sem token.
- **Origem do schema no Swagger:** `#/components/responses/Unauthorized` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 401 Unauthorized · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases/1
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 401)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "TOKEN_MISSING",
    "message": "Token de autenticação não informado",
    "requestId": "a9997e8f-35fa-4184-be12-c9054389b28b"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 401 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T24

**`GET /purchases/{id}` → 404** · ✅ **APROVADO**

- **Cenário:** Ana consulta a compra 2, que pertence ao Bruno.
- **Origem do schema no Swagger:** `paths./purchases/{id}.get.responses.404` → `#/components/schemas/ErrorResponse`
- **Resposta:** HTTP 404 Not Found · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/purchases/2
Accept: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5… [token da Ana, obtido no T05]
```

**2) JSON Schema esperado** (`application/json`, HTTP 404)

```json
{
  "type": "object",
  "required": ["error"],
  "properties": {
    "error": {
      "type": "object",
      "required": ["code", "message", "requestId"],
      "properties": {
        "code": { "type": "string" },
        "message": { "type": "string" },
        "details": {
          "type": "array",
          "items": { "type": "object", "additionalProperties": true }
        },
        "requestId": { "type": "string" }
      }
    }
  }
}
```

**3) JSON recebido no corpo da resposta**

```json
{
  "error": {
    "code": "PURCHASE_NOT_FOUND",
    "message": "Compra não encontrada",
    "requestId": "2d76830a-c654-4cdd-be72-e2f8dafdda2f"
  }
}
```

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 404 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

### T25

**`GET /docs.json` → 200** · ✅ **APROVADO**

- **Cenário:** Contrato OpenAPI em JSON.
- **Origem do schema no Swagger:** `paths./docs.json.get.responses.200` → `schema inline {"type":"object"}`
- **Resposta:** HTTP 200 OK · `application/json; charset=utf-8`

**1) Requisição enviada**

```http
GET http://localhost:3000/docs.json
Accept: application/json
```

**2) JSON Schema esperado** (`application/json`, HTTP 200)

```json
{ "type": "object" }
```

**3) JSON recebido no corpo da resposta**

```json
{
  "openapi": "3.0.3",
  "info": {
    "title": "API de Compras",
    "version": "1.0.0",
    "description": "API REST para **controle de compras**: cadastro e login de usuários, consulta de produtos e realização de compras.\n\n## Como usar (passo a passo)\n1. Cadastre um usuário em `POST /auth/register` ou use um dos usuários de teste (veja o README).\n2. Faça login em `POST /auth/login` e copie o valor de `accessToken`.\n3. Clique em **Authorize** (cadeado), cole o token (sem o prefixo `Bearer`) e confirme.\n4. Consulte os produtos e realize compras com `POST /purchases`.\n\n## Autenticação\nAs rotas de produtos e compras exigem o cabeçalho `Authorization: Bearer <accessToken>` (token JWT).\nO token expira após o tempo informado em `expiresIn` (segundos) no login.\n\n## Convenções\n- Valores monetários em reais (BRL), com duas casas decimais.\n- Datas no formato ISO 8601, em UTC.\n- Toda resposta traz o cabeçalho `X-Request-Id`. Você também pode enviá-lo na requisição para rastrear a chamada nos logs.\n- Erros seguem sempre o formato `{ \"error\": { \"code\", \"message\", \"details\", \"requestId\" } }`. Use `code` (estável) em vez de `message` para tratar erros.\n- O banco de dados é em memória: tudo volta ao estado inicial (dados de teste) quando a API reinicia.\n\n## Códigos de erro\n| Código | HTTP | Quando ocorre |\n|---|---|---|\n| `VALIDATION_ERROR` | 400 | Parâmetros ou corpo com campos inválidos (veja `details`) |\n| `INVALID_JSON` | 400 | O corpo da requisição não é um JSON válido |\n| `TOKEN_MISSING` | 401 | Cabeçalho `Authorization` não informado |\n| `INVALID_TOKEN` | 401 | Token malformado, com assinatura inválida ou de usuário inexistente |\n| `TOKEN_EXPIRED` | 401 | Token expirado: faça login novamente |\n| `INVALID_CREDENTIALS` | 401 | E-mail ou senha incorretos no login |\n| `PRODUCT_NOT_FOUND` | 404 / 422 | Produto inexistente (404 na consulta; 422 dentro de uma compra) |\n| `PURCHASE_NOT_FOUND` | 404 | Compra inexistente ou de outro usuário |\n| `ROUTE_NOT_FOUND` | 404 | Rota ou verbo inexistente |\n| `EMAIL_ALREADY_REGISTERED` | 409 | E-mail já cadastrado |\n| `INSUFFICIENT_STOCK` | 409 | Estoque insuficiente para algum item da compra |\n| `PAYLOAD_TOO_LARGE` | 413 | Corpo da requisição maior que 100 KB |\n| `INTERNAL_ERROR` | 500 | Falha inesperada: informe o `requestId` para investigar nos logs |\n"
  },
  "servers": [
    {
      "url": "/",
      "description": "Servidor atual"
    }
  ],
  "tags": [
    {
      "name": "Saúde",
      "description": "Verificação de disponibilidade da API."
    },
    {
      "name": "Autenticação",
      "description": "Cadastro e login de usuários."
    },
    {
      "name": "Produtos",
      "description": "Catálogo de produtos (somente leitura)."
    },
    {
      "name": "Compras",
      "description": "Realização e consulta das compras do usuário autenticado."
    },
    {
      "name": "Documentação",
      "description": "Contrato OpenAPI desta API."
    }
  ],
  "security": [
    {
      "bearerAuth": []
    }
  ],
```

_Corpo truncado nas primeiras 40 de 1208 linhas; a íntegra está em [evidencias/T25.json](evidencias/T25.json)._

**4) Possíveis erros identificados**

- Nenhum erro identificado: status 200 conforme o esperado, `Content-Type` JSON e corpo aderente ao schema.

## 4. Efeitos colaterais no ambiente

- T02 (`POST /auth/register`) criou o usuário id 4 (`teste.schema.20261202215436@example.com`).
- T14 (`POST /purchases`) criou a compra id 4 (itens: 2× produto 1, 1× produto 3).
- O banco é em memória: os dados voltam ao estado inicial quando a API reinicia.

## 5. Variações não executadas

| Operação | Status | Tipo | Motivo |
|---|---|---|---|
| `GET /health` | 503 | Não provocável sem injeção de falhas | Exige uma dependência indisponível (banco de dados fora do ar). Não pode ser provocado por uma requisição; exigiria injeção de falhas, técnica adicional vedada pelas regras. |
| `POST /auth/register`<br>`POST /auth/login`<br>`GET /products`<br>`GET /products/{id}`<br>`GET /purchases`<br>`POST /purchases`<br>`GET /purchases/{id}` | 500 | Não provocável sem injeção de falhas | Falha interna inesperada (`INTERNAL_ERROR`). Nenhuma requisição legítima de cliente a provoca; exigiria injeção de falhas (derrubar ou corromper o banco, simular exceção), técnica adicional vedada pelas regras. |
| `GET /` | 302 | Sem JSON Schema | Resposta sem corpo; o Swagger declara apenas cabeçalhos, sem JSON Schema. |
| `GET /docs` | 200 | Sem JSON Schema | Resposta `text/html` (não é JSON); o Swagger não declara JSON Schema de corpo JSON. |

## 6. Observações sobre o contrato (não são falhas das respostas)

- `error.code` é uma `string` livre (sem `enum`) e `error.details` é uma lista de objetos livres: o JSON Schema não valida o conjunto de códigos nem o formato de cada item de `details`. Conferência manual: os códigos recebidos (`VALIDATION_ERROR`, `TOKEN_MISSING`, `INVALID_CREDENTIALS`, `PRODUCT_NOT_FOUND`, `PURCHASE_NOT_FOUND`, `EMAIL_ALREADY_REGISTERED`, `INSUFFICIENT_STOCK`) correspondem à tabela de códigos do Swagger para cada status.
- Nenhum schema declara `additionalProperties: false`; campos extras passariam na validação do schema. O script os registra à parte como observação, e nenhum foi encontrado.
- `ROUTE_NOT_FOUND` (404) e `PAYLOAD_TOO_LARGE` (413) constam na tabela de códigos de erro da descrição do Swagger, mas não são declarados como resposta de nenhuma operação; por isso não geraram variação a testar.

## 7. Como reproduzir

```powershell
cd tests\json-schema
npm install
node executar.mjs plano      # regera o plano (sem requisições)
node executar.mjs executar   # envia as requisições e regera este relatório
```

