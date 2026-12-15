# Brady Maps

A minimal mind-mapping workspace with a high-contrast dark indigo theme, colorful branches, folders, automatic layout, and database-backed autosave. Built with Next.js, React Flow, TypeScript, Tailwind CSS, Zustand, and PostgreSQL.

Live app: [brady-maps.vercel.app](https://brady-maps.vercel.app).

## Architecture

```mermaid
flowchart TB
  U["Browser<br/>React 19 + Zustand + React Flow"] -->|"HTTPS (443)"| V["Vercel (Next.js App Router)"]
  V --> UI["RSC pages + client islands<br/>landing / auth / workspace / editor"]
  V --> API["Route Handlers /api/*<br/>Node runtime, same-origin checks"]
  API -->|"pg Pool + TLS<br/>parameterized SQL"| DB[("Neon PostgreSQL<br/>users / sessions / folders / maps(JSONB)")]
  API -->|"POST /v1/chat/completions<br/>Bearer key, JSON schema mode"| OR["OpenRouter<br/>free-model fallback chain"]
  UI -->|"fetch() + HttpOnly session cookie"| API
  OR -->|"outline JSON"| API
  API -->|"normalized MapDocument + revision"| UI
```

See [`docs/architecture.md`](docs/architecture.md) for the comprehensive diagrams (auth/data model, API map, AI generation sequence, editor/autosave flow, deployment).

## Run locally

Use Node.js 22 LTS or newer and a PostgreSQL database. Neon works with its standard PostgreSQL connection string.

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `DATABASE_URL` to your PostgreSQL connection string. For Neon, copy the pooled connection string from your project dashboard, retaining its SSL parameters.
4. Apply the schema: `npm run db:migrate`.
5. Start the app: `npm run dev`, then open <http://127.0.0.1:3000>.

Example environment value:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

Keep actual credentials in `.env.local` and hosting environment variables. Database queries run on the server; the connection string is never needed by the browser. A missing database configuration shows a setup error.

For an existing local test database on port `55439`, use `postgresql://USER:PASSWORD@127.0.0.1:55439/brady_maps` with its local credentials in `.env.local`. This is an optional local setup; production uses your Neon connection string.

## Use the workspace

- Create, rename, duplicate, move, search, and delete maps. Organize them in single-level folders. Deleting a folder moves its maps to Unfiled.
- Pan and zoom the canvas, drag a topic and its descendants together, and drop a branch on another topic to reparent it.
- Choose Mind map, Org chart, Tree right, or Tree left from Structure. Auto-align follows the selected structure, respects manual node sizes, and preserves branch order. Switching back to Mind map retains the original branch sides.
- Resize a selected node with its handles or width/height controls. Width ranges from 140–640 px and height from 56–600 px; text can expand the node vertically to stay readable.
- Edit multiline topics, color each node independently, and collapse branches. Reparenting preserves every node's color. HTTP and HTTPS links display compact labels and open their original destinations in a new tab.
- Selected nodes show separate Add sibling and Add child buttons. The central topic cannot have a sibling.
- Export a map as versioned JSON for backup, import JSON with fresh node IDs, or export the visible map as PNG. Image uploads are not supported.

Keyboard shortcuts operate on the selected topic when you are not editing text:

| Shortcut | Action |
| --- | --- |
| Tab | Add child |
| Enter | Add sibling |
| F2 or double-click | Edit topic |
| Escape | Cancel text editing |
| Shift + Enter | Insert a newline while editing |
| Delete | Delete branch (root is protected) |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| 0 | Fit map to view |
| H / V | Pan / select tool |

Changes autosave with visible save status. Failed saves retain a browser-local recovery draft. Revision checks prevent an older tab from silently overwriting newer edits; a conflict lets you reload the saved map or preserve your work as a separate copy. Local recovery is browser-specific, so JSON exports are useful portable backups.

Node sizes, colors, and the selected structure persist through autosave and JSON export/import. Older version-one maps remain compatible and open with the default Mind map structure and automatic node sizes.

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Unit tests cover tree integrity, color-preserving reparenting, collapse behavior, fresh import IDs, all four layouts with resized nodes, dimension validation, legacy imports, and link parsing. For an end-to-end check with a configured database: create a folder and map, add and edit branches, resize and color individual nodes, change structures, drag and reparent, auto-align, refresh to verify persistence, then export/import. Open a map in two tabs to check revision conflicts; briefly disconnect the network to check retry and recovery.

For automated API and browser checks, configure a disposable test database, run `npm run db:migrate`, and keep `npm run dev` running at `http://127.0.0.1:3000` in another terminal. These checks create and clean up their own fixtures; they require a working database and server.

```sh
npx playwright install chromium
npm run test:api
npm run test:e2e
```

Playwright saves failure traces/screenshots and visual review images under `artifacts/`. To use an already installed compatible Chromium instead of downloading it, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable's absolute path before running `npm run test:e2e`. API smoke checks optionally accept `APP_URL` to target a different test server.

## Deploy to Vercel

1. Create a Neon database and add its pooled connection string as `DATABASE_URL` in the Vercel project's environment variables.
2. Run `npm run db:migrate` against that database before first use. Migrations are a separate operation from the application build.
3. Import the repository as a Next.js project and deploy using the default build command, `npm run build`.
4. Assign `brady-maps.vercel.app` if the hostname is available; otherwise use the hostname Vercel assigns.

This version has **no authentication or per-user isolation**. Anyone who can reach the deployment can view and edit its shared workspace. It has no real-time collaboration, sharing permissions, AI features, image uploads, or nested folders.
