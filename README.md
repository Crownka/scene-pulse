# Scene Pulse

**Console colaborativo em tempo real para mesas de RPG narrativas** — projetado para dirigir ritmo de cena, relógios de progresso/ameaça, **Fog of Information** real no backend e fluxo **Markdown-First** pronto para Obsidian.

> **Demo ao vivo:** _[Adicionar URL da Vercel após o deploy]_ · **Guia de deploy:** [`docs/DEPLOY.md`](docs/DEPLOY.md)

---

## Por que o Scene Pulse?

Mesas narrativas (*Forged in the Dark*, *Blades in the Dark*, *PbtA*, *Fate* e sistemas autorais) giram em torno de tensão, ritmo cinematográfico e escolhas com consequências — não de mapas quadriculados pesados. O **Scene Pulse** foca exatamente no que move a ficção na mesa:

- **Console de Ritmo Reativo:** 4 climas operacionais (`Preparação`, `Infiltração`, `Alerta`, `Fuga`) que transformam suavemente toda a atmosfera visual da sala (barra de pulso, brilho ambiente, badges, relógios SVG e rolador) para Mestre e Jogadores em tempo real.
- **Fog of Information Real no Backend:** separação física em salas Socket.IO (`session:<id>:gm` vs. `session:<id>:players`) e filtro puro `projectSessionForRole`. Relógios ocultos (`hidden`), notas privadas do Mestre (`gmNotes`), eventos `gm_only` e `gmSecretHash` **nunca** são serializados para clientes Jogadores.
- **Motor Autoritativo de Dados:** toda rolagem (`Narrativo d6` com regra de `0d` em desvantagem, `1–10d`, Crítico com dois ou mais `6`; e rolagens livres como `2d20+3` ou `1d100`) é calculada no servidor com `crypto.randomInt`, registrada no histórico e transmitida ao vivo.
- **Fluxo Markdown-First (Obsidian-Ready):** importe roteiros de sessão em `.md` (com tolerância a linhas malformadas via `warnings[]` estruturados e saneamento de URLs de áudio) e exporte o log completo ou uma versão segura para jogadores ao fim da sessão.
- **Sessão Isolada por Aba:** tokens HMAC-SHA256 guardados em `sessionStorage` por `inviteCode`, permitindo abrir o **Mestre em uma aba** e um **Jogador em outra aba** no mesmo navegador para demonstração instantânea.

---

## Capturas de Tela

> Coloque os prints finais da aplicação em `docs/screenshots/` com os nomes abaixo para exibição automática no GitHub.

### Console do Mestre (Relógios Públicos + Ocultos, Notas Privadas e Controles de Direção)
![Console do Mestre — Scene Pulse](docs/screenshots/gm-console.png)

### Visão do Jogador (Fog of Information Ativo — Apenas Relógios Públicos e Feed Público)
![Visão do Jogador — Scene Pulse](docs/screenshots/player-view.png)

### Clima de Urgência Máxima (`Fuga`) Sincronizado em Tempo Real
![Clima Fuga — Scene Pulse](docs/screenshots/escape-mood.png)

---

## Arquitetura do Monorepo

```text
scene-pulse/
├── backend/
│   ├── drizzle/                     # Migração SQL inicial PostgreSQL (enums, FKs e CHECKs)
│   ├── src/
│   │   ├── app.ts                   # Fábrica buildApp() (Fastify + CORS multi-origem + Socket.IO)
│   │   ├── server.ts                # Entrypoint HTTP + WebSocket (PORT padrão 3333)
│   │   ├── db/                      # Drizzle ORM + Pool pg (Postgres local e Neon SSL)
│   │   ├── domain/                  # Motor de dados, parser/exportador Markdown e visibilityFilter
│   │   ├── http/                    # Rotas REST Fastify, autenticação Bearer e errorHandler
│   │   ├── realtime/                # Motor Socket.IO, salas separadas (:gm / :players) e presença
│   │   ├── repositories/            # Interface SessionRepository, Postgres e InMemory
│   │   ├── security/                # inviteCode (6 chars), scrypt + timingSafeEqual, HMAC-SHA256
│   │   └── services/                # Regras de aplicação (SessionService) e cenário demo
│   └── tests/                       # 39 testes unitários e de integração (HTTP + Socket.IO real)
├── frontend/
│   ├── src/
│   │   ├── app/                     # App Router: Lobby (/) e Console da Sala (/session/[inviteCode])
│   │   ├── components/              # LobbyClient + ClockSvg/ClockCard, DiceRoller, EventFeed, TopBar
│   │   └── lib/                     # Tipos de contrato, temas de clima, geometria SVG e API client
│   └── tests/                       # 11 testes unitários (climas, SVG, dados, redutores e badges)
├── docs/
│   ├── DEPLOY.md                    # Passo a passo Neon + Render + Vercel
│   ├── examples/
│   │   └── operacao-corte-de-sinal.md
│   └── screenshots/                 # Prints do portfólio
├── docker-compose.yml               # PostgreSQL 16 local opcional
└── render.yaml                      # Blueprint de deploy do backend no Render
```

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Backend** | Node.js 20+, TypeScript (`strict: true`), Fastify 5, `@fastify/cors`, Socket.IO 4, Zod |
| **Persistência** | PostgreSQL 16, Drizzle ORM, `pg` (compatível com Docker local e **Neon** com SSL) + fallback `InMemorySessionRepository` |
| **Segurança** | `scrypt` + salt + `timingSafeEqual` para `gmSecret`, tokens assinados HMAC-SHA256, validação estrita de URLs e RBAC por sala |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS, Lucide Icons, `socket.io-client` |
| **Testes** | Vitest (unitários + integração Fastify `app.inject()` + clientes reais `socket.io-client`) |

---

## Qualidade e Cobertura de Testes (**50 testes automatizados**)

| Pacote | Suítes | Testes | Escopo |
| --- | --- | --- | --- |
| `backend/` | 8 arquivos | **39 testes** | Parser/exportador Markdown, motor de dados determinístico, Fog of Information, SSL Postgres/Neon, `scrypt`/HMAC, API REST (`app.inject`) com CORS multi-origem e Socket.IO real (2 clientes simultâneos). |
| `frontend/` | 4 arquivos | **11 testes** | Temas e controles reativos de clima, geometria SVG de relógios (4/6/8 segmentos), formatação de rolagens, deduplicação de eventos, URLs seguras e badge de papel. |
| **Total** | **12 arquivos** | **50 testes** | **100% determinísticos, sem dependência de banco externo.** |

---

## Como Rodar Localmente

### Pré-requisitos
- **Node.js 20+** e **npm**
- *(Opcional)* **Docker** para PostgreSQL 16 local (`docker compose up -d`). Sem `DATABASE_URL`, o backend inicia automaticamente em modo memória para testes imediatos.

### 1. Instalar dependências e configurar ambiente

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

*(Opcional — se usar PostgreSQL local com Docker ou Neon, aplique a migração SQL:)*
```bash
docker compose up -d
cd backend && npm run db:migrate
```

### 2. Executar backend e frontend em paralelo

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

### 3. Testar Mestre + Jogador em 30 segundos

1. Acesse `http://localhost:3000` e clique em **"Iniciar Demo em 1 Clique"** (*Operação Corte de Sinal*).
2. Na barra superior do console do Mestre, clique em **"Copiar Link de Jogador"**.
3. Abra o link em uma **segunda aba** do navegador e entre com um apelido (ex.: `Nadia`).
4. Experimente alterar o clima (`Infiltração` → `Alerta` → `Fuga`), avançar um relógio público e um relógio `Só Mestre`, e fazer uma rolagem narrativa.

---

## Scripts de Verificação

```bash
# Backend
cd backend
npm run typecheck
npm test
npm run build

# Frontend
cd frontend
npm run typecheck
npm test
npm run build
```

---

## Deploy em Produção (Camada Gratuita)

Consulte o passo a passo completo em [`docs/DEPLOY.md`](docs/DEPLOY.md) para publicar o **Scene Pulse** gratuitamente usando **Neon (PostgreSQL) + Render (Backend via `render.yaml`) + Vercel (Frontend)**.
