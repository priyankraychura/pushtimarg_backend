# pushtimarg_backend

NestJS backend starter with MongoDB Atlas, JWT auth, registration, login, and non-blocking email verification.

## Setup

```bash
npm install
cp .env.example .env
npm run start:dev
```

Set `MONGODB_URI` to your MongoDB Atlas connection string.

## Auth Endpoints

- `POST /api/v1/auth/register`
  - body: `{ "name": "Priya", "email": "priya@example.com", "password": "secret123" }`
- `POST /api/v1/auth/login`
  - body: `{ "email": "priya@example.com", "password": "secret123" }`
- `GET /api/v1/auth/verify-email?token=...`
  - marks the user email as verified when the token is valid
- `GET /api/v1/auth/me`
  - requires `Authorization: Bearer <accessToken>`

Verification email delivery is best-effort. Registration still succeeds if email sending fails, and login does not require email verification.
