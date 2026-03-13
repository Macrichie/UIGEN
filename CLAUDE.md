# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Code Style

Use comments sparingly. Only comment complex or non-obvious code.

## Commands

```bash
# Install dependencies and set up database
npm run setup

# Development server (Turbopack)
npm run dev

# Build for production
npm run build

# Run tests
npm run test

# Lint
npm run lint

# Reset database
npm run db:reset
```

## Environment

Requires `ANTHROPIC_API_KEY` in `.env` for real AI generation. Without it, the app uses a `MockLanguageModel` that returns hardcoded example components — useful for UI development without API costs.

## Architecture

UIGen is a Next.js 15 app where users chat with Claude to generate React components and see them live in a preview pane.

### Data flow

1. User sends a chat message → `POST /api/chat` (streaming)
2. The API route streams responses from Claude using Vercel AI SDK
3. Claude calls tools (`str_replace_editor`, `file_manager`) to create/modify files in the virtual file system
4. Tool results update `FileSystemContext`, triggering a re-render of `PreviewFrame`
5. On stream completion, project state (messages + files) is persisted to SQLite via Prisma

### Virtual file system

All generated code lives in memory — no disk writes. `src/lib/file-system.ts` implements the file tree with serialization/deserialization for database persistence. The AI always targets `/App.jsx` as the entry point with `@/` import aliases for other files.

### Live preview

`PreviewFrame` renders generated code in an `<iframe>`. `src/lib/transform/jsx-transformer.ts` converts the virtual file system into preview HTML using Babel (browser-side JSX compilation) and an import map for React/libraries.

### AI tools

- `str_replace_editor` (`src/lib/tools/str-replace.ts`) — targeted string replacement in files
- `file_manager` (`src/lib/tools/file-manager.ts`) — file creation and deletion

The system prompt (`src/lib/prompts/generation.tsx`) instructs Claude to build Tailwind-styled React components using these tools.

### State management

Two main React contexts:
- `FileSystemContext` — virtual file tree, selected file, tool call processing
- `ChatContext` — wraps Vercel AI SDK's `useChat`, manages message history and anonymous session tracking

### Auth

JWT-based sessions (jose) with bcrypt password hashing. Server actions in `src/actions/` handle sign-up/sign-in. Anonymous users can generate components; signing in associates anonymous work with the new account.

### Database

SQLite via Prisma. Two models: `User` and `Project`. Projects store `messages` and `data` (file system snapshot) as JSON blobs. Anonymous projects have no `userId`.

### LLM provider

`src/lib/provider.ts` returns `claude-haiku-4-5-20251001` when `ANTHROPIC_API_KEY` is set, otherwise `MockLanguageModel`. The mock returns a hardcoded streaming response — useful for testing the UI pipeline without hitting the API.
