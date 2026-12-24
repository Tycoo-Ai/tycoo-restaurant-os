# Deploying Tycoo Dining to Vercel (Production)

1. **Rotate the Supabase DB password** (`Supabase → Project Settings → Database → Reset database password`).
2. **Import repo in Vercel**: Go to https://vercel.com/new → select **`Tycoo-Ai/tycoo-restaurant-os`**.
3. **Add Environment Variables** in Vercel Project Settings (never commit `.env`):
   - `DATABASE_URL`: Supabase **Transaction Pooler** (`port 6543`, append `?pgbouncer=true&connection_limit=1`)
   - `DIRECT_URL`: Supabase **Session Pooler** (`port 5432`)
   - `SESSION_SECRET`: Generate a fresh 64-char hex string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `NEXT_PUBLIC_APP_URL`: Your production URL (e.g., `https://dining.tycoo.ai`)
4. **Deploy**: Vercel runs `prisma generate` + `next build` automatically (or set Build Command to `npx prisma generate && npm run build`).
5. **Verify**: Open `https://<your-domain>/api/v1/health` and confirm `"runtime": "supabase-postgres-connected"`.
