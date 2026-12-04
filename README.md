# Nuvora

**Live:** https://nuvora.baen.io  
**Repository:** https://github.com/baenio/nuvora

Nuvora is a source-grounded AI research workspace. Bring documents, web pages, videos and notes together, ask questions with citations, and turn the selected material into audio, slides, quizzes, reports and more.

## What it does

- **Start instantly.** No login screen. Visiting the app creates an anonymous workspace with a signed httpOnly session and a sample notebook.
- **Collect sources.** Upload PDF, DOCX, TXT and Markdown files, paste text, add websites, YouTube videos and audio.
- **Process everything.** Files are stored privately in Vercel Blob, extracted, chunked, embedded and indexed by the same ingestion pipeline used for manual sources.
- **Chat with citations.** Streaming answers are grounded in the selected sources, with inline citation chips that open the exact passage.
- **Keep notes close.** Create, pin, edit and select notes below the source list. Notes feed Studio generation.
- **Create with Studio.** A single creation menu produces:
  - Audio-Dialog
  - Folien
  - Kurzvideo
  - Mindmap
  - Bericht
  - Karten
  - Quiz
  - Infografik
- **Configure before generating.** Each Studio type opens a focused setup dialog for topic, format, length, counts and difficulty.
- **Download real short videos.** Kurzvideo exports a vertical 1080×1920 MP4 (H.264/AAC) with narration and animated slides, ready for Shorts, TikTok or Reels.
- **Choose models.** A header dialog switches chat, Studio, speech, YouTube and transcription models. Free/cheap defaults are used; changes reset on refresh.
- **See progress.** Artifacts appear immediately with a generating state and open in dedicated viewers once ready.
- **Share and copy.** Publish a read-only notebook link, or copy a shared notebook into your own account.
- **Work anywhere.** Responsive layout, dark mode and a floating account-free header.

## Stack

| Layer      | Tooling                                                    |
| ---------- | ---------------------------------------------------------- |
| Framework  | Next.js App Router, React, TypeScript strict               |
| UI         | Tailwind CSS, shadcn/ui primitives, Radix UI, lucide-react |
| Database   | Neon Postgres                                              |
| Data layer | ZenStack v3 schema, access policies and CRUD API           |
| AI         | Vercel AI SDK and Vercel AI Gateway                        |
| Storage    | Vercel Blob (private)                                      |
| Validation | Zod on every route and server action                       |
| Quality    | Biome, Vitest, GitHub Actions                              |
| Hosting    | Vercel                                                     |

## Architecture

```text
app/
  page.tsx                  anonymous workspace bootstrap
  (app)/notebooks/...       notebook overview and workspace
  share/[token]/            public read-only notebook
  api/chat/                 streaming chat + follow-ups
  api/sources/              uploads and ingestion trigger
  api/studio/               artifact creation and media
  api/model/[...path]/      policy-enforced ZenStack RPC API
  actions/                  CRUD server actions
components/                 workspace, sources, notes, chat, Studio, viewers
lib/
  auth/                     sessions and anonymous bootstrap
  ai/                       Gateway routing, prompts, artifacts, retrieval
  ingestion/                extraction and ingestion pipeline
  sample-workspace.ts       seeded food/drink sample notebook
zenstack/
  schema.zmodel             models, validation and access policies
  migrations/               committed migrations
tests/                      Vitest unit tests
```

### Sessions and access

- Anonymous accounts are created on first visit.
- Session cookies are HMAC-signed and stored only as token hashes in Postgres.
- Tokens rotate after 15 minutes; sessions expire after 30 days.
- ZenStack policies scope every row to its owner.
- Public share links are opaque, read-only, and can be revoked.
- The RPC API never exposes `User` or `Session` rows.

### AI routing

Chat defaults to the free `nvidia/nemotron-3.5-lightning-free`. Studio artifacts use `google/gemini-2.5-flash`, YouTube transcription uses Gemini video understanding, speech uses the free `fish-audio/s3-pro-free` with OpenAI TTS as fallback, and audio transcription uses Whisper. Embeddings use `alibaba/qwen3-embedding-0.6b` with a deterministic local fallback. Models can be switched per session from the header dialog; selections are not persisted.

Authentication on Vercel uses the automatically injected project OIDC token. There is no secondary AI provider and no Gateway key is stored in the browser.

## Local setup

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Neon

Create a Neon project and add both connection strings:

```dotenv
DATABASE_URL=postgresql://...-pooler.../neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://.../neondb?sslmode=require
```

`DATABASE_URL` is used by the app. `DATABASE_URL_UNPOOLED` is used by ZenStack migrations.

Generate a session secret:

```bash
openssl rand -base64 48
```

### 3. AI Gateway

On Vercel, the Gateway uses OIDC automatically. For local development:

```bash
vercel link
vercel env pull .env.local
```

Alternatively set `AI_GATEWAY_API_KEY`.

### 4. Vercel Blob

Create a private Blob store and connect it to the project, then pull the environment:

```bash
vercel blob create-store nuvora-blob --access private
vercel env pull .env.local
```

### 5. Database and run

```bash
npm run db:generate
npm run db:deploy
npm run dev
```

Open `http://localhost:3000`. The first visit creates the anonymous workspace and its sample notebook.

## Deploying

1. Push the repository to GitHub.
2. Import it in Vercel or run `vercel link` and `vercel --prod`.
3. Set `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SESSION_SECRET` and `BLOB_READ_WRITE_TOKEN` for Production, Preview and Development.
4. Apply migrations:

   ```bash
   DATABASE_URL_UNPOOLED="..." npm run db:deploy
   ```

5. Deploy:

   ```bash
   vercel --prod
   ```

The custom production domain is `https://nuvora.baen.io`.

## Scripts

| Command               | Purpose                                  |
| --------------------- | ---------------------------------------- |
| `npm run dev`         | Start the development server             |
| `npm run build`       | Generate the ZenStack client and build   |
| `npm run start`       | Start the production server              |
| `npm run check`       | Biome lint and format check              |
| `npm run check:write` | Apply Biome fixes                        |
| `npm run typecheck`   | TypeScript strict check                  |
| `npm test`            | Run Vitest                               |
| `npm run db:generate` | Regenerate the ZenStack client           |
| `npm run db:migrate`  | Create and apply a development migration |
| `npm run db:deploy`   | Apply pending migrations                 |
| `npm run db:reset`    | Reset the local database                 |
| `npm run db:studio`   | Open ZenStack Studio                     |

## Operational notes

- **Uploads:** 4 MB per file, enforced in the UI and API.
- **Private media:** uploads and generated MP3s are served through authenticated routes.
- **YouTube:** full transcription through Gemini video understanding, with caption and description fallbacks when the Gateway cannot process the video.
- **Audio limits:** the free Gateway TTS tier allows five speech requests per minute.
- **Sample workspace:** every new anonymous account receives a notebook with a PDF, pasted text, website, YouTube video and audio source.
- **Database cleanup:** inactive anonymous accounts can be removed with a scheduled retention job.
