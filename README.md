# Scene Pulse (`scene-pulse`)

Console colaborativo em tempo real para mesas de RPG narrativas, com foco em **ritmo de cena**, **relógios de progresso/ameaça**, **segurança de informação (Fog of Information)** e **fluxo Markdown-First** (importação de roteiros em `.md` e exportação limpa para Obsidian).

---

## Visão da Arquitetura

O repositório é estruturado como um monorepo evoluído em etapas:

- **Etapa 1 (concluída — Fundação & Domínio):**
  - Schema relacional PostgreSQL com **Drizzle ORM** e migração SQL inicial compatível com Postgres local (Docker) e **Neon (PostgreSQL com SSL)**.
  - Parser e exportador **Markdown-First** resiliente a linhas malformadas (`warnings[]`) e pronto para Obsidian.
  - Motor autoritativo de dados (`rollNarrativePool` e `rollStandardDice`) com RNG injetável.
  - Filtro puro de **Fog of Information** (`projectSessionForRole`).
- **Etapa 2 (concluída — API REST + Tempo Real + Integração):**
  - Camada de repositório desacoplada (`SessionRepository`) com implementações `PostgresSessionRepository` (Drizzle) e `InMemorySessionRepository` (testes e dev local sem banco).
  - Segurança de segredos e tokens: `inviteCode` de 6 caracteres sem ambiguidade (`0/O`, `1/I`), `gmSecret` armazenado apenas com `scrypt` + salt + `timingSafeEqual`, e tokens assinados via **HMAC-SHA256**.
  - API REST **Fastify** com `@fastify/cors`, validação **Zod** e endpoints de criação, demo, entrada, importação e exportação Markdown.
  - Motor em tempo real **Socket.IO** com separação real de salas (`session:<id>:gm` vs. `session:<id>:players`), presença online e broadcasts filtrados sem vazamento de segredos do Mestre.
  - Suíte completa de testes unitários e de integração (HTTP via `app.inject` e Socket.IO real com dois clientes).
- **Etapa 3 (próxima):** Frontend interativo em Next.js para Mestre e Jogadores.

---

## Estrutura do Projeto

```text
scene-pulse/
├── backend/
│   ├── drizzle/                     # Migrações SQL geradas pelo Drizzle Kit
│   ├── src/
│   │   ├── app.ts                   # Fábrica buildApp() reutilizável (Fastify + Socket.IO)
│   │   ├── server.ts                # Entrypoint HTTP + WebSocket (PORT padrão 3333)
│   │   ├── db/                      # Pool pg, cliente Drizzle (local e Neon SSL) e schema
│   │   ├── domain/                  # Motor de dados, parser/exportador Markdown e Fog of Information
│   │   ├── http/                    # Rotas REST Fastify, autenticação Bearer e error handler
│   │   ├── realtime/                # Motor Socket.IO, salas separadas (:gm / :players) e presença
│   │   ├── repositories/            # Interface SessionRepository, Postgres e InMemory
│   │   ├── security/                # inviteCode, hash scrypt de gmSecret e tokens HMAC-SHA256
│   │   └── services/                # Regras de aplicação (SessionService) e loader de demo
│   ├── tests/                       # Testes unitários e tests/integration/ (HTTP + Socket.IO)
│   ├── .env.example
│   ├── drizzle.config.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── docs/
│   └── examples/
│       └── operacao-corte-de-sinal.md
├── docker-compose.yml               # PostgreSQL 16 local opcional
└── README.md
```

---

## Como Rodar em Desenvolvimento

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

- Se `DATABASE_URL` estiver definida no `.env` (PostgreSQL local via `docker compose up -d` ou Neon com SSL), o backend inicia em modo `postgres`.
- Se `DATABASE_URL` estiver ausente fora de produção, o backend inicia automaticamente em modo `memory` (`InMemorySessionRepository`) emitindo um aviso explícito no log.
- Para aplicar migrações SQL no PostgreSQL configurado:

```bash
cd backend
npm run db:migrate
```

---

## Endpoints REST (Fastify)

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Retorna `{ status: "ok", storage: "postgres" \| "memory", timestamp }`. |
| `POST` | `/api/sessions` | Público | Cria sessão (`title`, `systemName`, `gmNickname`, `markdown?`). Devolve `{ session, gmSecret, token, warnings }` (`gmSecret` só é exibido aqui). |
| `POST` | `/api/sessions/demo` | Público | Cria sessão demo a partir de `docs/examples/operacao-corte-de-sinal.md`. Devolve `{ session, gmSecret, gmToken, playerInviteCode }`. |
| `POST` | `/api/sessions/:inviteCode/join` | Público | Entra como `player` (`nickname`) ou `gm` (`nickname` + `gmSecret`). Devolve `{ token, participant, state }` já filtrado pelo papel. |
| `GET` | `/api/sessions/:inviteCode` | Bearer Token | Retorna snapshot da sessão filtrado por `projectSessionForRole`. |
| `POST` | `/api/sessions/:inviteCode/import-markdown` | Apenas Mestre | Importa cenas e relógios via `parseCampaignMarkdown`, faz broadcast filtrado e devolve `{ state, warnings }`. (`403` para jogadores). |
| `GET` | `/api/sessions/:inviteCode/export-markdown` | Bearer Token | Exporta a sessão em Markdown pronto para Obsidian. `?includePrivate=true` é exclusivo do Mestre (`403` para jogadores). |

---

## Eventos em Tempo Real (Socket.IO)

A autenticação ocorre via `socket.handshake.auth.token` com o mesmo token HMAC-SHA256 da API REST. Cada socket entra apenas na sala do seu papel (`session:<sessionId>:gm` ou `session:<sessionId>:players`).

### Cliente → Servidor (todos validados com Zod e callback `ack`)

| Evento | Permissão | Payload |
| --- | --- | --- |
| `scene:activate` | Apenas Mestre | `{ sceneId }` — ativa cena, atualiza `currentMood` e registra `scene_changed`. |
| `mood:set` | Apenas Mestre | `{ mood: "prep" \| "infiltration" \| "alert" \| "escape" }` |
| `clock:create` | Apenas Mestre | `{ title, segments: 4 \| 6 \| 8, visibility: "public" \| "hidden" }` |
| `clock:tick` | Apenas Mestre | `{ clockId, delta: 1 \| -1 }` — grava `clock_updated` (`gm_only` se relógio for oculto). |
| `clock:toggleVisibility` | Apenas Mestre | `{ clockId }` — alterna `public` ↔ `hidden` e ressincroniza estado filtrado. |
| `clock:delete` | Apenas Mestre | `{ clockId }` |
| `dice:roll` | Mestre ou Jogador | `{ mode: "narrative", poolSize, position, effect, label?, secret? }` ou `{ mode: "standard", expression, label?, secret? }`. `secret: true` é exclusivo do Mestre. |
| `note:add` | Mestre ou Jogador | `{ text, visibility?: "public" \| "gm_only" }`. `gm_only` é exclusivo do Mestre. |

### Servidor → Cliente (com Fog of Information)

- `participants:updated` — presença online (`isOnline`, `lastSeenAt`).
- `session:updated` — snapshot completo filtrado para o papel da sala.
- `scene:activated` — cena ativa (`gmNotes` removido na sala `:players`).
- `mood:updated` — atualização imediata de `currentMood`.
- `clock:created`, `clock:updated`, `clock:deleted` — relógios `hidden` são enviados **exclusivamente** para `:gm`.
- `event:created` e `dice:rolled` — eventos `gm_only` são enviados **exclusivamente** para `:gm`.

---

## Como Rodar os Testes e Checagem de Tipos

```bash
cd backend
npm run typecheck
npm test
```

Todos os testes unitários e de integração (HTTP + Socket.IO real) executam sem necessidade de banco externo.
