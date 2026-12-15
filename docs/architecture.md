# Brady Maps Architecture

This document describes the current implementation (Next.js app + Postgres + OpenRouter) as deployed.

## System overview

```mermaid
flowchart LR
  U["User browser"] -->|"HTTPS"| NX["Next.js app on Vercel"]
  NX -->|"Server Components / SSR"| LP["Landing / Login / Signup / App / Settings"]
  NX -->|"Route Handlers /api/*"| API["API layer"]
  API -->|"SQL via pg pool"| DB[("PostgreSQL / Neon")]
  API -->|"POST chat completions"| OR["OpenRouter API"]
  OR -->|"JSON mindmap outline"| API

  subgraph Client["Browser (React)"]
    LP --> LV["LibraryView"]
    LP --> EV["EditorView"]
    EV --> RF["React Flow canvas"]
    EV --> ZS["Zustand editor store"]
    EV --> AS["Autosave hook"]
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
  users ||--o{ sessions : has
  users ||--o{ folders : owns
  users ||--o{ maps : owns
  folders ||--o{ maps : contains

  users {
    uuid id PK
    text email UK
    text name
    text password_hash
    timestamptz created_at
    timestamptz updated_at
  }
  sessions {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz created_at
  }
  folders {
    uuid id PK
    uuid user_id FK
    text name
    timestamptz created_at
  }
  maps {
    uuid id PK
    uuid user_id FK
    uuid folder_id FK "nullable"
    text title
    jsonb document
    integer revision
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
  subgraph Auth
    A1["POST /api/auth/register"]
    A2["POST /api/auth/login"]
    A3["POST /api/auth/logout"]
    A4["GET /api/auth/me"]
    A5["PATCH/DELETE /api/auth/account"]
  end
  subgraph Data["User-scoped data (session required)"]
    L["GET /api/library"]
    F["GET/POST /api/folders"]
    F1["PATCH/DELETE /api/folders/:id"]
    M["GET/POST /api/maps"]
    M1["GET/PATCH/DELETE /api/maps/:id"]
    G["POST /api/generate-map"]
  end
  Auth --> S[("sessions cookie km_session")]
  Data --> S
  Data --> DB[("PostgreSQL")]
  G --> OR["OpenRouter"]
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
  participant S as Editor store

  U->>E: Enter prompt + mode (new/edit)
  E->>API: JSON { prompt, mode, currentMap? }
  API->>API: auth + origin + rate limit + validate
  API->>O: chat/completions (JSON schema response_format)
  alt model/format issue
    API->>O: retry without response_format / fallback model
  end
  O-->>API: outline JSON (title, root, children)
  API->>API: parse + normalize -> MapDocument
  API-->>E: { title, document }
  E->>S: restore(document, title)
  E->>U: Canvas updated
```

## Editor/client architecture

```mermaid
flowchart LR
  subgraph EditorView["EditorView"]
    TB["Top bar: title/save/export/AI"]
    SB["Side toolbar: tools/zoom"]
    CV["React Flow canvas"]
    SP["Structure/selection panel"]
  end
  TB --> AI["AI modal"]
  AI -->|"/api/generate-map"| API["API"]
  CV <--> ST["Zustand store"]
  SP <--> ST
  TB <--> ST
  ST --> AS["useAutosave -> PATCH /api/maps/:id"]
  AS -->|"conflict"| CR["Conflict banner: reload / save copy"]
  ST --> EX["Export JSON/PNG / Import JSON"]
```

## Deployment

- Hosted on Vercel (Next.js build). Project renamed to `brady-maps`; production alias `brady-maps.vercel.app` is configured.
- Database: Neon/Postgres via `DATABASE_URL`.
- AI: `OPENROUTER_API_KEY` + optional `OPENROUTER_MODEL` in Vercel env.
- Migrations are run separately via `npm run db:migrate` (`scripts/migrate.mjs`).
