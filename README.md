# Scene Pulse (`scene-pulse`)

Console colaborativo em tempo real para mesas de RPG narrativas, com foco em **ritmo de cena**, **relógios de progresso/ameaça**, **segurança de informação (Fog of Information)** e **fluxo Markdown-First** (importação de roteiros em `.md` e exportação limpa para Obsidian).

---

## Visão da Arquitetura

O repositório é estruturado como um monorepo enxuto preparado para evoluir em etapas:

- **Etapa 1 (atual — Fundação & Domínio):**
  - Schema relacional PostgreSQL com **Drizzle ORM** e migração SQL inicial compatível com Postgres local (Docker) e **Neon (PostgreSQL com SSL)**.
  - Parser e exportador **Markdown-First** resiliente a linhas malformadas (coleta de `warnings[]` estruturados) e pronto para Obsidian.
  - Motor autoritativo de dados (`rollNarrativePool` para reserva narrativa `d6` e `rollStandardDice` para rolagens livres) com RNG injetável.
  - Filtro puro de **Fog of Information** (`projectSessionForRole`) que remove qualquer segredo do Mestre antes de enviar estado para jogadores (e nunca expõe `gmSecretHash`).
  - Suíte completa de testes unitários com **Vitest**.
- **Etapa 2 (próxima):** API HTTP com Fastify + WebSockets em tempo real para sessões colaborativas.
- **Etapa 3 (futura):** Frontend interativo para Mestre e Jogadores.

---

## Estrutura do Projeto

```text
scene-pulse/
├── backend/
│   ├── drizzle/                 # Migrações SQL geradas pelo Drizzle Kit
│   ├── src/
│   │   ├── db/
│   │   │   ├── index.ts         # Pool pg + cliente Drizzle (local e Neon SSL)
│   │   │   └── schema.ts        # Tabelas, enums, FKs e check constraints
│   │   ├── domain/
│   │   │   ├── dice/
│   │   │   │   └── diceEngine.ts
│   │   │   ├── markdown/
│   │   │   │   ├── parseCampaignMarkdown.ts
│   │   │   │   ├── exportSessionMarkdown.ts
│   │   │   │   └── index.ts
│   │   │   ├── session/
│   │   │   │   ├── types.ts
│   │   │   │   └── visibilityFilter.ts
│   │   │   └── index.ts
│   │   └── index.ts
│   ├── tests/                   # Testes unitários Vitest
│   ├── .env.example
│   ├── drizzle.config.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── docs/
│   └── examples/
│       └── operacao-corte-de-sinal.md
├── docker-compose.yml           # PostgreSQL 16 local opcional
└── README.md
```

---

## Pré-requisitos

- **Node.js 20+** e **npm**
- **Docker** (opcional, apenas se quiser subir o PostgreSQL 16 localmente) ou uma instância gerenciada no **Neon**.

---

## Configuração de Banco de Dados (Local ou Neon)

1. Copie o arquivo de ambiente do backend:

```bash
cp backend/.env.example backend/.env
```

2. Escolha uma das opções em `backend/.env`:

- **PostgreSQL local via Docker:**
  ```bash
  docker compose up -d
  ```
  ```env
  DATABASE_URL=postgresql://scene_pulse:scene_pulse@localhost:5432/scene_pulse
  ```

- **Neon (PostgreSQL serverless com SSL):**
  ```env
  DATABASE_URL=postgresql://USER:PASSWORD@ep-exemplo-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
  ```
  O cliente em `backend/src/db/index.ts` detecta automaticamente URLs Neon (`*.neon.tech`) ou parâmetros `sslmode=require` / `verify-ca` / `verify-full` e ativa SSL no driver `pg`. Você também pode forçar o comportamento com `DATABASE_SSL=true` ou `DATABASE_SSL=false`.

3. Para aplicar a migração SQL em um banco configurado:

```bash
cd backend
npm run db:migrate
```

---

## Como Rodar os Testes e Checagem de Tipos

Os testes unitários da Etapa 1 não precisam de banco ativo (são 100% isolados e determinísticos):

```bash
cd backend
npm install
npm run typecheck
npm test
```

Para executar os testes em modo observação durante o desenvolvimento:

```bash
cd backend
npm run test:watch
```

---

## Formato Markdown-First

Um exemplo completo de roteiro pronto para importação está em [`docs/examples/operacao-corte-de-sinal.md`](docs/examples/operacao-corte-de-sinal.md).

```markdown
---
title: Operação Corte de Sinal
system: Blades in the Dark
---

## Cenas
- [prep] Briefing no Galpão 14 | audio: https://exemplo.audio/rain-noir.mp3 | notas: O contato está nervoso e esconde uma escuta.
- [infiltration] Subsolo da Torre de Transmissão | audio: https://exemplo.audio/dark-hum.mp3 | notas: Dois guardas fazem ronda a cada 4 minutos.
- [alert] Sirenes no Corredor de Servidores | notas: Equipe tática chega quando o relógio de Alerta encher.
- [escape] Fuga pelos Telhados sob Chuva | audio: https://exemplo.audio/chase-synth.mp3

## Relógios
- [6] Quebrar a Criptografia da Antena (public)
- [4] Alerta da Segurança Corporativa (público)
- [8] Sabotagem Silenciosa do Informante (oculto)
```
