# IT Task Tracker - Supabase Setup

## 1) Create Supabase tables
1. Open Supabase project
2. Go to SQL Editor
3. Copy all SQL from `supabase/schema.sql`
4. Click Run

This creates:
- `app_users`
- `tickets`

## 2) Local development
Create a file named `.env` in the project root:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

Then run:

```bash
npm install
npm run dev
```

## 3) Vercel environment variables
In Vercel > Project > Settings > Environment Variables, add:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Then redeploy.

## 4) Important note
This version keeps the existing UI and stores full ticket/user objects in Supabase.
It uses MVP public anon policies so the frontend can read/write data. For production, replace this with Supabase Auth and stricter RLS policies.
