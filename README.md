# Uganda CBC AI

Independent online learning, exam preparation, community, and real-time voice tutoring platform aligned with Uganda's NCDC Competence-Based Curriculum (P1–P7, S1–S4, and S5–S6).

## Key Features

- **Student AI, Mathematics Tutor & Answering Coach**: Step-by-step tutoring, LaTeX math working, and CBC scenario answering guidance.
- **Voice AI Tutor (Gemini Live API)**: Real-time two-way spoken learning across four modes (*Student Tutor*, *Teacher Assistant*, *General Learning*, *Spoken Quiz*), live transcription, barge-in interruption, voice selection, playback speed controls, and optional owner-private text transcript history. Audio is never recorded or saved.
- **UNEB Exam Master, Question Bank & Exam Simulator**: Scenario items, marking guides, and offline practice bank.
- **Interactive Teaching Board, Projects & AoI Coach**: Multi-layout explanations and visual diagrams.
- **Teacher AI**: Lesson plans, schemes of work, worksheets, and assessment rubrics.
- **Community & Social Learning Ecosystem**: Discussion rooms, leaderboards, activity feed, achievements, user profiles, and progress tracking.
- **Study Guides & Legal Pages**: Open-access guides, Privacy Policy, Terms of Service, Disclaimer, About, and Contact pages.

## Stack

- **Frontend**: React 19, Vite 8, TypeScript, Tailwind CSS v4, Firebase Auth & Firestore
- **Backend**: Node.js + Express (`server.ts`), WebSocket bridge (`ws`), `@google/genai` (server-side only)

## Local Development

1. Install dependencies:
   ```bash
   bun install
   ```
2. Copy `.env.example` to `.env` and fill in your environment variables (never commit `.env`):
   - `GEMINI_API_KEY` — Gemini API key (server-side only, never exposed to browsers)
   - `APP_URL` — Hosting URL for your app
   - `ALLOWED_ORIGINS` — Optional comma-separated frontend origins allowed to call `/api/*` and `/api/voice/live` cross-origin (e.g., `https://projectict81-star.github.io`)
   - `VITE_API_BASE_URL` — Optional public URL of a separately hosted Node.js backend when deploying the static frontend on GitHub Pages
3. Run the full-stack dev server:
   ```bash
   bun run dev
   ```
4. Type-check and build:
   ```bash
   bun run lint
   bun run build
   ```

## Deployment Notes

- **Full-Stack Hosting (Recommended for live AI & Voice AI Tutor)**: Deploy the app with its Node.js server (`bun run build && NODE_ENV=production node server.ts`), such as via Google AI Studio Cloud Run publishing, with `GEMINI_API_KEY` configured in server secrets.
- **GitHub Pages (Static Frontend Only)**: The workflow in `.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages with base path `/CBC-AI/`. Static hosts cannot execute Express routes or Gemini Live WebSockets directly. To connect GitHub Pages to a separate hosted backend, set the repository variable `VITE_API_BASE_URL` in GitHub (*Settings → Secrets and variables → Actions → Variables*) and add `https://projectict81-star.github.io` to `ALLOWED_ORIGINS` on that backend.

## Security & Privacy

- API keys (`GEMINI_API_KEY`) live exclusively on the server and are never committed or bundled into browser assets.
- Firestore access is governed by `firestore.rules` (linted with `@firebase/eslint-plugin-security-rules`). Review and harden rules before broad production rollout.
- Live Voice AI Tutor sessions require a verified Firebase sign-in token and single-use short-lived session tickets.
