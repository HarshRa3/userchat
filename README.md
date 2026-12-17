# user_chat

Express.js + PostgreSQL + Firebase Firestore starter project written in **TypeScript**.

- **Express.js** — HTTP server & REST API
- **PostgreSQL (`pg`)** — Relational database
- **Firebase Firestore (`firebase-admin`)** — Messages and read receipts (`messages`, `read_receipts`)

## Prerequisites

- Node.js (v20+)
- PostgreSQL
- Firebase project with Firestore enabled and a Service Account key

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables in `.env` (see `.env.example`):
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

3. Create the PostgreSQL database (if it doesn't exist yet):
   ```sql
   CREATE DATABASE user_chat;
   ```

4. Scripts:
   - Development (TypeScript watch mode via `tsx`):
     ```bash
     npm run dev
     ```
   - Typecheck:
     ```bash
     npm run typecheck
     ```
   - Build (`dist/`):
     ```bash
     npm run build
     ```
   - Production (runs compiled `dist/server.js`):
     ```bash
     npm start
     ```

## Endpoints

- `GET /` — API status
- `GET /api/health` — Server, PostgreSQL, and Firebase Firestore connection health check
