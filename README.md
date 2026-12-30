# Scene Pulse (`scene-pulse`)

Console colaborativo em tempo real para mesas de RPG narrativas, com foco em **ritmo de cena**, **relógios de progresso/ameaça**, **segurança de informação (Fog of Information)** e **fluxo Markdown-First** (importação de roteiros em `.md` e exportação limpa para Obsidian).

---

## Visão da Arquitetura

O monorepo está completo nas 3 etapas principais:

- **Etapa 1 — Fundação & Domínio (`backend/src/db/`, `backend/src/domain/`):**
  - Schema relacional PostgreSQL com **Drizzle ORM** e migração SQL inicial compatível com Postgres local (Docker) e **Neon (PostgreSQL com SSL)**.
  - Parser e exportador **Markdown-First** resiliente a linhas malformadas (`warnings[]`) e pronto para Obsidian.
  - Motor autoritativo de dados (`rollNarrativePool` e `rollStandardDice`) com RNG injetável.
  - Filtro puro de **Fog of Information** (`projectSessionForRole`).
- **Etapa 2 — API REST + Tempo Real (`backend/src/http/`, `backend/src/realtime/`):**
  - Repositório desacoplado (`SessionRepository`) com `PostgresSessionRepository` e `InMemorySessionRepository`.
  - `inviteCode` de 6 caracteres sem ambiguidade (`0/O`, `1/I`), `gmSecret` em `scrypt` + `timingSafeEqual`, e tokens assinados **HMAC-SHA256**.
  - API REST **Fastify** + servidor **Socket.IO** com salas separadas por papel (`session:<id>:gm` vs. `session:<id>:players`) e presença online.
- **Etapa 3 — Frontend Tático em Tempo Real (`frontend/`):**
  - **Next.js (App Router)**, **TypeScript (`strict: true`)**, **Tailwind CSS** e **socket.io-client** em dark mode cinematográfico.
  - Atmosfera visual reativa em tempo real ao `currentMood` (`prep`, `infiltration`, `alert`, `escape`).
  - Sessões isoladas por separador (`sessionStorage`) para abrir **Mestre num separador** e **Jogador noutro separador** no mesmo navegador sem conflito.
  - Lobby com **Demo em 1 Clique** (*Operação Corte de Sinal*), criação de sala com upload/colagem `.md` e convite via `?join=CODIGO`.
  - Consola completa com relógios **SVG** geométricos (4/6/8 segmentos), painel de direção do Mestre, rolador autoritativo (`Narrativo d6` e `Livre`), feed cronológico ao vivo e importação/exportação `.md`.

---

## Estrutura do Projeto

```text
scene-pulse/
├── backend/
│   ├── drizzle/                     # Migrações SQL geradas pelo Drizzle Kit
│   ├── src/
│   │   ├── app.ts                   # Fábrica buildApp() (Fastify + Socket.IO)
│   │   ├── server.ts                # Entrypoint HTTP + WebSocket (PORT padrão 3333)
│   │   ├── db/                      # Pool pg, cliente Drizzle (local e Neon SSL) e schema
│   │   ├── domain/                  # Motor de dados, parser/exportador Markdown e Fog of Information
│   │   ├── http/                    # Rotas REST Fastify, autenticação Bearer e error handler
│   │   ├── realtime/                # Motor Socket.IO, salas separadas (:gm / :players) e presença
│   │   ├── repositories/            # Interface SessionRepository, Postgres e InMemory
│   │   ├── security/                # inviteCode, hash scrypt de gmSecret e tokens HMAC-SHA256
│   │   └── services/                # Regras de aplicação (SessionService) e loader de demo
│   ├── tests/                       # Testes unitários e tests/integration/ (HTTP + Socket.IO)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx             # Lobby (Demo 1-clique, Criar Sala, Entrar com ?join=)
│   │   │   └── session/[inviteCode]/page.tsx  # Consola da sala em tempo real
│   │   ├── components/              # LobbyClient + componentes táticos em components/session/
│   │   └── lib/                     # Tipos, temas de clima, geometria SVG, API client e sessionStorage
│   ├── tests/                       # Testes unitários Vitest do frontend
│   └── .env.example
├── docs/
│   └── examples/
│       └── operacao-corte-de-sinal.md
├── docker-compose.yml               # PostgreSQL 16 local opcional
└── README.md
```

---

## Como Correr Backend + Frontend em Paralelo

### Pré-requisitos
- **Node.js 20+** e **npm**
- *(Opcional)* **Docker** para PostgreSQL 16 local (`docker compose up -d`), ou uma base de dados **Neon** com SSL. Sem `DATABASE_URL`, o backend arranca automaticamente em modo memória para testes rápidos.

### 1. Instalar dependências e configurar `.env`

```bash
# Backend
cd backend
cp .env.example .env
npm install

# Frontend (a partir da raiz)
cd ../frontend
cp .env.example .env.local
npm install
```

### 2. Iniciar os dois servidores em paralelo

Abra dois terminais:

```bash
# Terminal 1 — Backend (http://localhost:3333)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
npm run dev
```

Depois, abra `http://localhost:3000`:
1. Clique em **"Iniciar Demo em 1 Clique"** para abrir a mesa como **Mestre**.
2. Clique em **"Copiar Link de Jogador"** na barra superior e abra o link num **segundo separador** do mesmo navegador.
3. Teste a troca de clima, relógios públicos vs. ocultos (`Só Mestre`) e rolagens ao vivo entre os dois separadores!

---

## Como Rodar os Testes e Verificações

### Backend
```bash
cd backend
npm run typecheck
npm test
npm run build
```

### Frontend
```bash
cd frontend
npm run typecheck
npm test
npm run build
```

---

## Endpoints REST (Fastify)

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Retorna `{ status: "ok", storage: "postgres" \| "memory", timestamp }`. |
| `POST` | `/api/sessions` | Público | Cria sessão (`title`, `systemName`, `gmNickname`, `markdown?`). Devolve `{ session, gmSecret, token, warnings }`. |
| `POST` | `/api/sessions/demo` | Público | Cria sessão demo a partir de `docs/examples/operacao-corte-de-sinal.md`. Devolve `{ session, gmSecret, gmToken, playerInviteCode }`. |
| `POST` | `/api/sessions/:inviteCode/join` | Público | Entra como `player` (`nickname`) ou `gm` (`nickname` + `gmSecret`). Devolve `{ token, participant, state }` filtrado. |
| `GET` | `/api/sessions/:inviteCode` | Bearer Token | Retorna snapshot filtrado por `projectSessionForRole`. |
| `POST` | `/api/sessions/:inviteCode/import-markdown` | Apenas Mestre | Importa cenas e relógios via `parseCampaignMarkdown`, faz broadcast filtrado e devolve `{ state, warnings }`. |
| `GET` | `/api/sessions/:inviteCode/export-markdown` | Bearer Token | Exporta a sessão em `.md` pronto para Obsidian. `?includePrivate=true` é exclusivo do Mestre (`403` para jogadores). |

---

## Eventos em Tempo Real (Socket.IO)

Autenticação via `socket.handshake.auth.token` com salas separadas por papel (`session:<sessionId>:gm` e `session:<sessionId>:players`).

- **Cliente → Servidor:** `scene:activate`, `mood:set`, `clock:create`, `clock:tick`, `clock:toggleVisibility`, `clock:delete`, `dice:roll`, `note:add`.
- **Servidor → Cliente:** `participants:updated`, `session:updated`, `scene:activated`, `mood:updated`, `clock:created`, `clock:updated`, `clock:deleted`, `event:created`, `dice:rolled`.
