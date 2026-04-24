# Agentic HR Team Operations

HR management platform with separate flows for `SUPER_ADMIN`, `HR_ADMIN`, and `EMPLOYEE`.

## Tech Stack
- Frontend: `React`, `Vite`, `TypeScript`
- Backend: `Express`, `Prisma`, `TypeScript`
- Auth / Database: `Supabase`, `Postgres`

## Prerequisites
- `Node.js`
- `npm`
- A configured `Supabase` project / database

## Project Structure
- `frontend` - React application
- `backend` - Express API and Prisma

## Environment Setup

### Backend
Create a `backend/.env` file using `backend/.env.example` as reference.

Main values to configure:
- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_SECRET`
- `SUPABASE_JWT_SECRET`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `PORT`
- `FRONTEND_URL`
- `SUPER_ADMIN_EMAIL`
- `SUPER_ADMIN_PASSWORD`
- `SUPER_ADMIN_NAME`

### Frontend
Create a `frontend/.env` file with:

```env
VITE_API_URL=http://localhost:4000
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Install Dependencies

### Backend
```bash
cd backend
npm install
```

### Frontend
```bash
cd frontend
npm install
```

## Run The Project

### Start Backend
```bash
cd backend
npm run db:generate
npm run db:push
npm run dev
```

### Start Frontend
```bash
cd frontend
npm run dev
```

## Local URLs
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`

## Super Admin Login
Use these credentials to log in as super admin:

- Email: `admin@gmail.com`
- Password: `superadmin12`

## Useful Commands

### Backend
```bash
npm run dev
npm run build
npm run lint
npm run db:generate
npm run db:push
npm run db:studio
```

### Frontend
```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## Notes
- Run backend first, then frontend.
- Make sure frontend env points to the correct backend URL.
- Make sure backend `FRONTEND_URL` matches your frontend local URL.
