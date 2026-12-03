# NotebookLM Clone

**Live demo:** https://notebooklm-de.vercel.app

A production-grade, German-first clone of Google NotebookLM built from scratch with Next.js, Neon Postgres, ZenStack v3, the Vercel AI SDK and Vercel Blob.

The application UI, all labels, errors and AI output are in German. The codebase, identifiers, comments and this README are in English.

## Highlights

- **Zero-friction onboarding:** visiting the app creates an anonymous account bound to a signed httpOnly session cookie and seeds a sample notebook about food and drinks. There is no login screen.
- **Signed, rotating sessions:** HMAC-signed cookie, SHA-256 token hash in Postgres, 30-day expiry and 15-minute rotation.
- **ZenStack v3 access control:** every app row is scoped to the current anonymous session owner at the ORM layer.
- **Notebooks:** create, rename, delete, list and read-only sharing through an opaque link.
- **Sources:** PDF, DOCX, TXT, Markdown, pasted text, websites, YouTube transcripts and audio files; real Vercel Blob uploads.
- **Ingestion:** text extraction, page-aware chunking, AI embeddings with a deterministic local fallback, background processing after the HTTP response.
- **Grounded chat:** hybrid semantic + lexical retrieval, SSE streaming, inline citations linked to the exact source passage, suggested follow-ups.
- **Studio:** summary, study guide, FAQ, timeline, briefing document and table of contents.
- **Audio Overview:** generated German two-speaker dialogue with Vercel AI Gateway TTS, plus browser speech synthesis fallback when TTS rate limits are hit.
- **More:** notes with pinning and note-to-source conversion, source mind map, Wikipedia-backed Discovery, source viewer with highlight-to-chat, and one-click copying of a shared notebook into the current account.
- **Header navigation:** one persistent header keeps the theme switcher visible on the notebook overview and inside notebooks; a back button returns to the overview.
- **Searchable sources:** the source sidebar has a magnifier search field, default-selected sources and a compact three-column workspace with equal source and Studio sidebars.
- **UI:** Roboto throughout, Tailwind CSS 4, shadcn/ui components, lucide icons, responsive mobile-to-desktop layout, light/dark mode, German copy throughout.

## Stack

| Layer      | Choice                                                               |
| ---------- | -------------------------------------------------------------------- |
| Framework  | Next.js 16 App Router, React 19, TypeScript strict                   |
| UI         | Tailwind CSS 4, shadcn/ui primitives, Radix UI, lucide-react, sonner |
| Database   | Neon Postgres                                                        |
| Data / API | ZenStack v3 (ZModel, access policies, policy plugin, RPC CRUD API)   |
| AI         | Vercel AI SDK 7, Vercel AI Gateway (free tier), OpenCode Go fallback |
| Storage    | Vercel Blob (private)                                                |
| Validation | Zod 4 on every API route and server action                           |
| Quality    | Biome (lint + format), Vitest, GitHub Actions                        |
| Hosting    | Vercel                                                               |

## AI routing

Chat, Studio, mind map, Discovery and Audio scripts use the Vercel AI Gateway model `nvidia/nemotron-3.5-lightning-free` first.

If the gateway reports a quota, rate-limit or free-tier error, or returns an empty answer, the same request is retried through OpenCode Go with `deepseek-v4.1-flash`. The streaming interface is identical, so the fallback is invisible to the user. In production, the Gateway is authenticated through Vercel OIDC, so no long-lived gateway key is required.

Embeddings use `alibaba/qwen3-embedding-0.6b` through the Gateway. If embeddings fail, ingestion falls back to a deterministic 1024-dimensional hashed bag-of-words embedding. Retrieval compares each chunk in its own embedding space and combines cosine similarity with lexical overlap.

TTS uses one Gateway request per Audio Overview to stay within the free-tier limit of five speech requests per minute. If TTS fails, the script is still saved and the UI uses the browser's German speech synthesis voices with different pitches for the two speakers.

## Architecture

```
app/
  page.tsx                    anonymous workspace bootstrap + loading screen
  (app)/notebooks/...         notebooks and the three-column workspace
  share/[token]/              public read-only notebook
  api/chat/                   SSE chat stream and follow-up suggestions
  api/sources/                uploads and background ingestion trigger
  api/studio|audio|mindmap|discovery/
  api/model/[...path]/        policy-enforced ZenStack RPC CRUD API
  actions/                    typed server actions for CRUD
components/                   shadcn/ui, workspace, studio, chat, sources
lib/
  auth/                       anonymous workspace bootstrap, signed sessions, guards
  ai/                         Gateway/OpenCode routing, prompts, generation
  ingestion/                  extraction (including YouTube captions/description) and pipeline
  sample-workspace.ts         food/drink sample notebook seeded per anonymous account
  retrieval.ts                hybrid retrieval
  db.ts                       ZenStack client and per-request auth binding
zenstack/
  schema.zmodel               models, enums, validation and access policies
  migrations/                 committed SQL migrations
scripts/
  reset-db.ts                 destructive local reset
tests/                        Vitest unit tests
```

### Access policies

`zenstack/schema.zmodel` declares a `type Auth` with `id`, `role` and `shareToken`. Session requests bind `$setAuth({ id, role, shareToken: null })`; public share requests bind `$setAuth({ id: null, role: "GUEST", shareToken })`.

- Notebooks and all child rows allow full access only when `auth().id == notebook.ownerId`.
- Public share tokens allow read-only access to a notebook, its sources, chunks and shared Studio outputs.
- `User` and `Session` are not exposed through the RPC API.
- Every anonymous account is an ordinary owner row and can only read its own data.

The RPC API at `/api/model` is generated by ZenStack's `RPCApiHandler` and uses a policy-enforced client resolved from the request cookie.

### Session lifecycle

1. Visiting `/` creates or resumes an anonymous account; a new account receives a sample notebook and a `Session` row storing only a SHA-256 hash of a random 32-byte token.
2. The cookie contains `sessionId.token.HMAC-SHA256(sessionId.token)`.
3. Every read verifies the signature, expiry, revocation flag and token hash with a constant-time comparison.
4. Server actions and API routes rotate the token after 15 minutes and extend the expiry to 30 days.
5. Sessions expire after 30 days; there is no login or logout screen.

## Local setup

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Neon

Create a Neon project and copy both connection strings into `.env.local`:

```dotenv
DATABASE_URL=postgresql://...-pooler.../neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://.../neondb?sslmode=require
```

`DATABASE_URL` is used by the app. `DATABASE_URL_UNPOOLED` is used by ZenStack migrations.

Generate a session secret:

```bash
openssl rand -base64 48
```

### 3. AI credentials

On Vercel the AI Gateway uses `VERCEL_OIDC_TOKEN` automatically. For local development, the easiest option is:

```bash
vercel link
vercel env pull .env.local
```

This writes a short-lived OIDC token. Alternatively set `AI_GATEWAY_API_KEY` to a Gateway API key. Configure the OpenCode Go fallback:

```dotenv
OPENCODE_API_KEY=...
OPENCODE_BASE_URL=https://opencode.ai/zen/go/v1
OPENCODE_MODEL=deepseek-v4.1-flash
```

If no fallback key is present, quota errors surface as a German error instead of switching providers.

### 4. Vercel Blob

Create a private Blob store and connect it to the project:

```bash
vercel blob create-store notebooklm-clone-blob --access private
vercel env pull .env.local
```

`BLOB_READ_WRITE_TOKEN` must be available both locally and in the Vercel project. Uploads and generated audio are stored as private blobs; downloads and playback are proxied through authenticated routes.

### 5. Database

```bash
npm run db:generate
npm run db:deploy
```

`db:deploy` applies the committed migration. No seeding step is required: the first visit creates an anonymous account and its sample notebook. For schema changes during development use `npm run db:migrate` and commit the new migration.

### 6. Run

```bash
npm run dev
```

Open `http://localhost:3000`. The app prepares an anonymous workspace with five sample sources (tea, bananas, cola, spaghetti and flammkuchen), then opens the workspace.

## Scripts

| Command               | Purpose                                             |
| --------------------- | --------------------------------------------------- |
| `npm run dev`         | Start Next.js development server                    |
| `npm run build`       | Regenerate ZenStack client and build for production |
| `npm run start`       | Start the production server                         |
| `npm run check`       | Biome lint + format check                           |
| `npm run check:write` | Biome auto-fix                                      |
| `npm run typecheck`   | TypeScript strict check                             |
| `npm test`            | Vitest unit tests                                   |
| `npm run db:generate` | Regenerate the ZenStack client                      |
| `npm run db:migrate`  | Create and apply a development migration            |
| `npm run db:deploy`   | Apply pending migrations (production-safe)          |
| `npm run db:reset`    | Drop and recreate the database, local only          |
| `npm run db:studio`   | Open ZenStack Studio                                |

## Deployment to Vercel

1. Create a new GitHub repository and push this project.
2. Import the repository in Vercel, or run `vercel link` and `vercel --prod`.
3. Set these environment variables for Production, Preview and Development:
   - `DATABASE_URL`
   - `DATABASE_URL_UNPOOLED`
   - `SESSION_SECRET`
   - `BLOB_READ_WRITE_TOKEN`
   - `OPENCODE_API_KEY`, `OPENCODE_BASE_URL`, `OPENCODE_MODEL`
   - optionally `AI_GATEWAY_API_KEY` and `NEXT_PUBLIC_APP_URL`
4. Connect a private Vercel Blob store. The Gateway uses the automatically injected OIDC token.
5. Apply migrations against the production database:

   ```bash
   DATABASE_URL_UNPOOLED="..." npm run db:deploy
   ```
6. Deploy:

   ```bash
   vercel --prod
   ```

The first visit creates the anonymous account and its sample notebook automatically.

The default build command (`zen generate && next build`) regenerates the ZenStack client. The committed generated types keep type-checking fast and allow CI to run without a database.

### CI

`.github/workflows/ci.yml` runs on every push and pull request:

```bash
npm ci
npm run check
npm run typecheck
npm test
npm run build
```

The workflow uses disposable placeholder database values; no live Neon connection is required for linting, type-checking, tests or the production build.

## Operational notes

- **Upload limit:** 4 MB per file to stay within Vercel's serverless request body limit. The limit is enforced in the UI and API with German error messages.
- **YouTube:** the extractor reads the watch page's caption tracks directly; if captions are unavailable it falls back to the video description. Sources that still cannot be read show error details with a retry action.
- **Audio rate limits:** the free Gateway TTS tier allows five requests per minute. Audio Overview makes one full-dialogue request and falls back to browser voices if the request is denied.
- **Private blobs:** uploaded files and generated MP3s are never public. The source viewer and `/api/audio/[id]/full` require an authenticated owner session.
- **Share links:** tokens are 24 random bytes encoded as base64url. They can be revoked at any time from the share dialog. The public share page can copy the notebook, its sources and its shared Studio outputs into the visitor's own anonymous account.
- **Sample workspace:** every new anonymous account receives an "Essen & Trinken" notebook with five sources of different types: a PDF file, pasted text, a website, a YouTube video and an audio file. They are created as pending rows and processed by the same ingestion pipeline as manual sources. All sources start selected.
- **Anonymous cleanup:** anonymous accounts keep their data only through the signed session cookie. Add a scheduled cleanup job if you need to remove inactive accounts after a retention period.

## Validation and error handling

- Every request body, form field, URL, file and server-action argument is validated with Zod.
- ORM interactions use policy-enforced clients bound to the current session or share token.
- AI responses are treated as untrusted text. Markdown is rendered with `react-markdown`; links are sanitized, and only `cite:` links are converted to citation chips.
- URLs submitted as sources are fetched through an SSRF guard that rejects private IP ranges, localhost names and unsafe redirects.
