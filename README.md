# Nuvora

**Live:** https://nuvora.baen.io  
**Repository:** https://github.com/baenio/nuvora

Nuvora is a source-grounded AI research workspace. Bring documents, web pages, videos and notes together, ask questions with citations, and turn the selected material into audio, slides, quizzes, reports and more.

## What it does

- **Start instantly.** No login screen. Visiting the app creates an anonymous workspace with a signed httpOnly session; the empty state creates your first notebook when you want one.
- **Collect sources.** Upload PDF, DOCX, TXT and Markdown files, paste text, add websites, YouTube videos and audio.
- **Process everything.** Files are stored privately in Neon Object Storage, extracted, chunked, embedded and indexed by the same ingestion pipeline used for manual sources.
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
- **Configure before generating.** Each Studio type opens a focused setup dialog with three source-based topic suggestions plus format, length, counts and difficulty.
- **Make real short videos.** Kurzvideo uses a selectable Gateway video model (Grok, Veo, Seedance, Wan or Kling) for a vertical 9:16 AI clip. If the Gateway video balance is below the required $10, Nuvora falls back to a vertical 1080×1920 MP4 (H.264/AAC) rendered behind a progress screen, then plays the finished video directly.
- **Hear two speakers.** Audio-Dialog uses separate moderation and expert voices via OpenAI TTS. Speaker labels stay in the transcript and are never read aloud.
- **Choose models where you use them.** Chat has a model picker in its composer; each Studio tool exposes its generation model (plus video and fallback speech where relevant); source dialogs expose YouTube and transcription models. Free/cheap defaults are used; changes reset on refresh.
- **See progress.** Artifacts appear immediately with a generating state and open in dedicated viewers once ready.
- **Share and copy.** Publish a read-only notebook link, or copy a shared notebook into your own account.
- **Work anywhere.** Responsive layout, dark mode and a floating account-free header.

## Stack

| Layer      | Tooling                                                   |
| ---------- | --------------------------------------------------------- |
| Framework  | Next.js App Router, React, TypeScript strict              |
| UI         | Tailwind CSS, shadcn/ui primitives, Base UI, lucide-react |
| Database   | Neon Postgres                                             |
| Data layer | ZenStack v3 schema, access policies and CRUD API          |
| AI         | Vercel AI SDK and Vercel AI Gateway                       |
| Storage    | Neon Object Storage (private, S3-compatible)              |
| Validation | Zod on every route and server action                      |
| Quality    | Biome, Vitest, GitHub Actions                             |
| Hosting    | Vercel                                                    |

## Architecture

```text
app/
  page.tsx                  anonymous workspace bootstrap
  (app)/notebooks/...       notebook overview and workspace
  share/[token]/            public read-only notebook
  api/chat/                 streaming chat + follow-ups
  api/sources/              uploads and ingestion trigger
  api/sources/upload-url/   presigned audio uploads
  api/studio/               artifact creation and media
  api/model/[...path]/      policy-enforced ZenStack RPC API
  actions/                  CRUD server actions
components/                 workspace, sources, notes, chat, Studio, viewers
lib/
  auth/                     sessions and anonymous bootstrap
  ai/                       Gateway routing, prompts, artifacts, retrieval
  ingestion/                extraction and ingestion pipeline
  storage.ts                Neon Object Storage client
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

Chat defaults to the free `nvidia/nemotron-3.5-lightning-free`. Studio artifacts use `google/gemini-2.5-flash`, YouTube transcription uses Gemini video understanding, audio transcription uses Whisper, and short videos default to the cheap `spacexai/grok-imagine-video-1.5-lite` with Veo, Seedance, Wan and Kling alternatives. Audio-Dialog uses `openai/tts-1` with separate `nova` and `onyx` voices; video fallback speech uses the selectable Fish/OpenAI/Gemini speech model. Embeddings use `alibaba/qwen3-embedding-0.6b` with a deterministic local fallback. Models can be switched per session in the relevant composer, Studio dialog or source dialog; selections are not persisted. Gateway video generation requires at least $10 in AI Gateway credit; below that threshold the Studio renders its MP4 fallback.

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

### 4. Neon Object Storage

Link the Neon project, create the private `nuvora` bucket, and pull the S3 credentials:

```bash
neon link --project-id <project-id>
neon bucket create nuvora
neon env pull -s object-storage
```

Add `NEON_STORAGE_BUCKET=nuvora` alongside the pulled `AWS_*` variables.

### 5. Database and run

```bash
npm run db:generate
npm run db:deploy
npm run dev
```

Open `http://localhost:3000`. The first visit creates an empty anonymous workspace and shows the first-notebook empty state.

## Deploying

1. Push the repository to GitHub.
2. Import it in Vercel or run `vercel link` and `vercel --prod`.
3. Set `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SESSION_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` and `NEON_STORAGE_BUCKET` for Production, Preview and Development.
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

- **Uploads:** document uploads are limited to 4 MB. Audio files up to 25 MB use a presigned direct upload to Neon Object Storage, avoiding the serverless request body limit.
- **Private media:** uploads and generated audio/video are served from Neon Object Storage through authenticated routes.
- **YouTube:** full transcription through Gemini video understanding, with caption and description fallbacks when the Gateway cannot process the video.
- **Audio limits:** the free Gateway TTS tier allows five speech requests per minute.
- **No default notebook:** new accounts start empty, and only the empty state offers notebook creation.
- **Database cleanup:** inactive anonymous accounts can be removed with a scheduled retention job.
