# user_chat

Chat backend built with **Express.js**, **TypeScript**, **PostgreSQL**, and **Firebase Firestore**.

- **PostgreSQL (`pg`)** — Stores `users`, `chats`, and `chat_members` ([sql/schema.sql](sql/schema.sql))
- **Firebase Firestore (`firebase-admin`)** — Stores `messages`, `readReceipts`, and `lastSeen` under `chats/{chatId}`

## Prerequisites

- Node.js (v20+)
- PostgreSQL
- Firebase project with Firestore enabled and a Service Account key

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure `.env` (see `.env.example`):
   ```env
   NODE_ENV=development
   PORT=3000
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/user_chat

   # Firebase (choose either service account JSON path or inline credentials)
   # FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
   FIREBASE_PROJECT_ID=
   FIREBASE_CLIENT_EMAIL=
   FIREBASE_PRIVATE_KEY=
   ```

3. Create the PostgreSQL database (`sql/schema.sql` is applied automatically on startup when PostgreSQL is reachable):
   ```sql
   CREATE DATABASE user_chat;
   ```

4. Scripts:
   - Development: `npm run dev`
   - Typecheck: `npm run typecheck`
   - Build: `npm run build`
   - Production: `npm start`
   - Tests: `npm test`

## API Endpoints

- `GET /api/health` — PostgreSQL and Firestore health check
- `POST /chat/create` — Create or get a 1:1 chat (`{ userAId, userBId }`) -> `{ chatId, created, memberIds }`
- `POST /chat/:chatId/message/send` — Send a message (`{ senderId, text }`) -> `{ message }`
- `GET /chat/:chatId/messages?limit=50` — Get messages ordered by timestamp (`{ chatId, messages }`)
- `POST /chat/:chatId/message/:messageId/read` — Mark a message read (`{ userId }`) -> `{ chatId, messageId, userId, readAt }`
- `POST /chat/:chatId/lastseen` — Update last seen message per user (`{ userId, messageId }`) -> `{ chatId, userId, messageId, updatedAt }`
- `GET /user/:userId/chats` — List user chats with member IDs from PostgreSQL (`{ userId, chats }`)
