# Guia de Deploy Gratuito — Neon + Render + Vercel

Este guia descreve o passo a passo exato para colocar o **Scene Pulse** em produção usando apenas camadas gratuitas:

- **Neon** — PostgreSQL 16 serverless com SSL
- **Render** — Backend Node.js (Fastify + Socket.IO WebSockets)
- **Vercel** — Frontend Next.js (App Router)

---

## 1. Banco de Dados no Neon (PostgreSQL + SSL)

1. Crie uma conta em [neon.tech](https://neon.tech) e crie um novo projeto (ex.: `scene-pulse`).
2. Copie a **Connection String** (aba *Connection Details*), garantindo que inclui `?sslmode=require`:
   ```text
   postgresql://USER:PASSWORD@ep-exemplo-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
3. Aplique a migração SQL inicial do Drizzle a partir da sua máquina local (uma única vez ou sempre que houver novas migrações):
   ```bash
   cd backend
   # PowerShell:
   $env:DATABASE_URL="postgresql://USER:PASSWORD@ep-exemplo-123456.us-east-2.aws.neon.tech/neondb?sslmode=require"
   npm run db:migrate

   # macOS / Linux (bash/zsh):
   DATABASE_URL="postgresql://USER:PASSWORD@ep-exemplo-123456.us-east-2.aws.neon.tech/neondb?sslmode=require" npm run db:migrate
   ```
4. Confirme no console SQL do Neon que as 5 tabelas (`sessions`, `participants`, `scenes`, `clocks`, `session_events`) foram criadas.

> **Nota:** O driver `pg` em `backend/src/db/index.ts` detecta automaticamente hosts `*.neon.tech` e `sslmode=require` quando `DATABASE_SSL=auto`, ativando SSL sem configuração extra.

---

## 2. Backend no Render (Fastify + Socket.IO)

O repositório já inclui [`render.yaml`](../render.yaml) na raiz com `rootDir: backend`, `buildCommand: npm ci && npm run build`, `startCommand: npm start` e `healthCheckPath: /health`.

1. Acesse [dashboard.render.com](https://dashboard.render.com), clique em **New + → Blueprint** e conecte o repositório do GitHub (`scene-pulse`).
   - *(Alternativa manual: **New + → Web Service**, defina Root Directory como `backend`, Build Command `npm ci && npm run build`, Start Command `npm start` e Health Check Path `/health`.)*
2. Preencha as variáveis de ambiente solicitadas:

   | Variável | Valor | Observação |
   | --- | --- | --- |
   | `NODE_ENV` | `production` | Já definido no `render.yaml` |
   | `PORT` | `10000` | Porta padrão do Render |
   | `DATABASE_URL` | `postgresql://...?sslmode=require` | Connection string copiada do Neon |
   | `DATABASE_SSL` | `auto` | Ativa SSL automaticamente para o Neon |
   | `SESSION_TOKEN_SECRET` | *(gerado automaticamente)* | No mínimo 32 caracteres aleatórios |
   | `FRONTEND_ORIGIN` | `http://localhost:3000` | Atualize no Passo 4 com a URL da Vercel |

3. Aguarde o primeiro deploy e valide o endpoint de saúde no navegador:
   ```text
   https://<seu-servico>.onrender.com/health
   ```
   A resposta esperada é:
   ```json
   {
     "status": "ok",
     "storage": "postgres",
     "timestamp": "..."
   }
   ```

> **Atenção sobre o plano Free do Render:** Serviços gratuitos entram em *spin-down* após ~15 minutos de inatividade e levam cerca de 20–40 segundos para responder na primeira requisição (cold start).

---

## 3. Frontend na Vercel (Next.js App Router)

1. Acesse [vercel.com/new](https://vercel.com/new) e importe o repositório `scene-pulse`.
2. Em **Root Directory**, clique em **Edit** e selecione `frontend`.
3. Em **Environment Variables**, adicione:

   | Variável | Valor |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://<seu-servico>.onrender.com` *(sem barra `/` no final)* |

4. Clique em **Deploy** e aguarde a URL final gerada pela Vercel (ex.: `https://scene-pulse.vercel.app`).

---

## 4. Conectar CORS Multi-Origem (Render ↔ Vercel)

1. Volte ao painel do serviço `scene-pulse-backend` no **Render → Environment**.
2. Atualize `FRONTEND_ORIGIN` listando as origens permitidas separadas por vírgula (tanto para Fastify REST quanto para Socket.IO):
   ```text
   http://localhost:3000,https://scene-pulse.vercel.app
   ```
3. Salve as alterações (o Render reinicia automaticamente o serviço com as novas variáveis).

---

## 5. Checklist de Validação Pós-Deploy

- [ ] `GET https://<seu-servico>.onrender.com/health` retorna `"storage": "postgres"`.
- [ ] Abrir `https://<seu-app>.vercel.app` e clicar em **"Iniciar Demo em 1 Clique"** cria a mesa *Operação Corte de Sinal* e conecta via WebSocket (`Conectado`).
- [ ] Clicar em **"Copiar Link de Jogador"** e abrir em uma segunda aba carrega a visão filtrada (sem relógios ocultos nem notas privadas do Mestre).
- [ ] Alternar o clima (`Preparação` → `Infiltração` → `Alerta` → `Fuga`) e avançar um relógio público sincroniza instantaneamente nas duas abas.
- [ ] Exportar `.md` como Jogador baixa apenas dados públicos; como Mestre permite escolher entre completo e público.
