# Brady Maps Architecture

This document describes the current implementation (Next.js app + Postgres + OpenRouter) as deployed.

## System overview

```mermaid
flowchart TB
  U["User Agent<br/>React 19 SPA islands + RSC hydration"] -->|"HTTPS/TLS 1.3"| NX["Vercel Edge/Node Runtime<br/>Next.js 16 App Router"]
  NX -->|"RSC payload / HTML stream"| LP["Public + Auth-gated Routes<br/>/  /login  /signup  /app  /settings"]
  NX -->|"Route Handlers (Node)<br/>same-origin + session guard"| API["API Control Plane<br/>CRUD + auth + AI orchestration"]
  API -->|"pg Pool (max conns) + parameterized SQL"| DB[("Neon Postgres<br/>JSONB document store + revision counter")]
  API -->|"POST /api/v1/chat/completions<br/>Bearer OPENROUTER_API_KEY"| OR["OpenRouter Inference Gateway<br/>model=gemma-4-31b-it:free | fallback=openrouter/free"]
  OR -->|"structured outline JSON"| API

  subgraph Client["Browser Runtime"]
    LP --> LV["LibraryView<br/>folder/map CRUD"]
    LP --> EV["EditorView<br/>AI modal + export/import"]
    EV --> RF["React Flow graph engine"]
    EV --> ZS["Zustand store<br/>undo/redo + selection state"]
    EV --> AS["Autosave hook<br/>debounced PATCH + revision check"]
  end
```

## App surfaces

| Route | Purpose | Auth |
|---|---|---|
| `/` | Marketing landing + demo animation + pricing | Public |
| `/login`, `/signup` | Email/password auth | Public (redirects if session exists) |
| `/app` | User workspace (folders + maps library) | Required |
| `/app/maps/[id]` | Mind map editor | Required (owner only) |
| `/settings` | Profile, password, sign out, delete account | Required |

## Data model (Postgres)

```mermaid
erDiagram
  users ||--o{ sessions : "1:N session tokens"
  users ||--o{ folders : "1:N owner scope"
  users ||--o{ maps : "1:N owner scope"
  folders ||--o{ maps : "0..1:N optional container"

  users {
    uuid id PK "gen_random_uuid()"
    text email UK "lowercased"
    text name
    text password_hash "scrypt"
    timestamptz created_at
    timestamptz updated_at
  }
  sessions {
    uuid id PK
    uuid user_id FK "ON DELETE CASCADE"
    text token_hash UK "sha256(cookie)"
    timestamptz expires_at "TTL"
    timestamptz created_at
  }
  folders {
    uuid id PK
    uuid user_id FK "indexed owner"
    text name
    timestamptz created_at
  }
  maps {
    uuid id PK
    uuid user_id FK "indexed owner"
    uuid folder_id FK "nullable, ON DELETE SET NULL"
    text title
    jsonb document "nodes/edges/viewport/orientation"
    integer revision "optimistic concurrency"
    timestamptz created_at
    timestamptz updated_at
  }
```

Notes:
- `maps.document` stores the full `MapDocument` (`nodes`, `edges`, `viewport`, `orientation`).
- `maps.revision` is used for optimistic concurrency (conflict detection on save).
- `migrations/002_auth.sql` introduced multi-user ownership and cleared pre-auth shared data.

## API routes

```mermaid
flowchart TB
  subgraph Auth["Auth plane"]
    A1["POST /api/auth/register<br/>create user + hash pw"]
    A2["POST /api/auth/login<br/>verify + issue session"]
    A3["POST /api/auth/logout<br/>invalidate token hash"]
    A4["GET /api/auth/me<br/>resolve cookie -> user"]
    A5["PATCH/DELETE /api/auth/account<br/>profile/password/delete"]
  end
  subgraph Data["Data plane (authz=user_id scope)"]
    L["GET /api/library<br/>folders + maps snapshot"]
    F["GET/POST /api/folders"]
    F1["PATCH/DELETE /api/folders/:id"]
    M["GET/POST /api/maps"]
    M1["GET/PATCH/DELETE /api/maps/:id<br/>revision-checked writes"]
    G["POST /api/generate-map<br/>prompt -> outline -> layout"]
  end
  Auth --> S[("HttpOnly km_session<br/>DB-backed token hash")]
  Data --> S
  Data --> DB[("PostgreSQL / Neon")]
  G --> OR["OpenRouter inference"]
```

Key behaviors:
- Session auth uses an HttpOnly cookie (`km_session`) with hashed session tokens in DB (`src/lib/auth.ts`, `src/lib/session.ts`).
- All map/folder/library/generate handlers require a valid user and scope queries by `user_id`.
- Mutating endpoints enforce same-origin checks (`assertMutationOrigin`).
- Map updates require `baseRevision`; mismatches return conflict responses so clients can reload/copy.

## AI prompt-to-mindmap flow

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant E as Editor AI modal
  participant API as POST /api/generate-map
  participant O as OpenRouter
  participant S as Zustand store

  U->>E: prompt + mode=new|edit
  E->>API: JSON { prompt, mode, currentMap? }
  API->>API: requireUser() + same-origin + rate-limit + zod validate
  API->>O: chat/completions (model, JSON schema response_format)
  alt provider/model rejects schema
    API->>O: retry without response_format
  else primary model fails
    API->>O: fallback model chain (openrouter/free)
  end
  O-->>API: outline JSON (title/root/children)
  API->>API: sanitize + build graph + layoutMindMap()
  API-->>E: 200 { title, document }
  E->>S: restore(document,title) -> history checkpoint
  E->>U: React Flow re-render + autosave eligible
```

## Editor/client architecture

```mermaid
flowchart TB
  subgraph EditorView["EditorView (client island)"]
    TB["Top bar<br/>title / save state / export / AI trigger"]
    SB["Side toolbar<br/>pointer/hand/zoom/fit"]
    CV["React Flow canvas<br/>node drag + connect + viewport"]
    SP["Structure panel<br/>layout mode / selection props"]
  end
  TB --> AI["AI modal<br/>mode=new|edit + prompt"]
  AI -->|"/api/generate-map"| API["API routes"]
  CV <--> ST["Zustand store<br/>single source of truth + undo/redo"]
  SP <--> ST
  TB <--> ST
  ST --> AS["useAutosave<br/>debounce + PATCH /api/maps/:id + baseRevision"]
  AS -->|"409 revision conflict"| CR["Conflict UX<br/>reload remote / fork local copy"]
  ST --> EX["I/O<br/>JSON import/export + PNG render"]
```

## Deployment

- Hosted on Vercel (Next.js build). Project renamed to `brady-maps`; production alias `brady-maps.vercel.app` is configured.
- Database: Neon/Postgres via `DATABASE_URL`.
- AI: `OPENROUTER_API_KEY` + optional `OPENROUTER_MODEL` in Vercel env.
- Migrations are run separately via `npm run db:migrate` (`scripts/migrate.mjs`).
