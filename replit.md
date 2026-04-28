# Chatter — Realtime Chat App

A WhatsApp-style realtime messaging web app built on the workspace TS/Node stack.

## Features

- Realtime two-way chat with timestamps (WebSocket-backed live updates)
- Contact discovery by phone number (set your phone in Profile to be findable)
- Profile photo upload
- Share images, videos, PDFs, and documents
- One-tap location sharing (opens in Google Maps)
- AI moderation: text + image content scanned via OpenAI moderation
- Auto-block users after 3 strikes for repeated abuse; per-message block + per-conversation block

## Architecture

- **Monorepo**: pnpm workspaces with TypeScript project references
- **Database**: PostgreSQL via Drizzle ORM (`lib/db`)
- **API contract**: OpenAPI 3.1 in `lib/api-spec/openapi.yaml`, generated to:
  - `lib/api-zod` (Zod runtime validators for the server)
  - `lib/api-client-react` (React Query hooks for the client)
- **Backend** (`artifacts/api-server`): Express 5
  - Replit Auth (OIDC) for login (`/api/login`, `/api/callback`, `/api/logout`)
  - Cookie-based session, bound to PG `sessions` table
  - WebSocket hub at `/ws` (sid query/cookie auth) — broadcasts `message:new`, `message:read`, `conversation:read`
  - Object Storage integration for media uploads (presigned PUT)
  - OpenAI moderation for text + image content
- **Frontend** (`artifacts/chatter`): React + Vite + Wouter + shadcn/ui
  - WhatsApp-green theme
  - Pages: Login, Inbox, Conversation, Profile, Contacts, Blocked

## Database tables (Drizzle)

- `users` (extends Replit Auth user with `displayName`, `phoneNumber`, `statusMessage`, `lastSeenAt`, `isBlocked`, `strikeCount`)
- `sessions` (Replit Auth)
- `contacts` (saved phone-number contacts)
- `conversations` (1-to-1 between two users)
- `messages` (text/image/video/document/location with media metadata, read receipts)
- `blocks` (per-user block list)

## API surface

Auth, profile (`/api/me`), contacts (`/api/contacts`), conversations (`/api/conversations`),
messages (`/api/conversations/:id/messages`), blocks (`/api/blocks`),
inbox summary (`/api/summary`), storage (`/api/storage/uploads/request-url`,
`/api/storage/objects/...`).

## Realtime flow

1. Frontend opens `WebSocket` to `/ws` (cookie auth).
2. Server registers the socket against the user id.
3. When a message is sent or read, server publishes to both participants' sockets.
4. Client invalidates relevant React Query cache keys.

## Moderation flow

- Text messages: `openai.moderations.create` before persisting.
- Image messages and profile photos: object made temporarily public, OpenAI image
  moderation called, then ACL restored.
- Flagged content → 422 with `autoBlocked` flag; strike count incremented.
- After `MAX_STRIKES = 3` flagged actions, the user is auto-blocked from the platform.

## Theming

WhatsApp green palette in `artifacts/chatter/src/index.css`:
- `--primary: 168 100% 33%` (#00a884)
- Sent bubble: `hsl(143, 55%, 85%)` (light green)
- Chat background: `hsl(40, 30%, 94%)` (warm beige)

## Workflows

- `artifacts/api-server: API Server` — Express + WebSocket
- `artifacts/chatter: web` — Vite dev server
- `artifacts/mockup-sandbox: Component Preview Server` — design-only, off by default

## Recent changes

- Initial build of full chat app on the existing pnpm scaffold:
  - Wrote complete OpenAPI spec, regenerated client + zod libs
  - Added Drizzle tables for contacts/conversations/messages/blocks
  - Built Express routes, moderation lib, WebSocket hub
  - Wired Replit Auth + Object Storage + OpenAI integrations
  - Built React UI for all six screens with WhatsApp-green theme
