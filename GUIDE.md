# COMPLETE GUIDE (Roman English)

Yeh guide step-by-step batata hai ke `frontend` ko Vercel par aur `backend` ko Render par kaise deploy karo, aur code GitHub par kaise push karo. Sab cheezein roman English (Urdu in Latin letters) mein likhi gayi hain.

**Summary**
- Repo: mono-repo (recommended) ya do alag repos — dono methods discuss ki gayi hain.
- Frontend: Vite app → deploy to Vercel (build: `vite build`, output: `dist`).
- Backend: Express/TS app → deploy to Render (build & start commands provided).
- Env vars / cookies / CORS kaise set karein.

---

**Step 0 — Decide repo structure**
- Mono-repo: project root mein `frontend/` aur `backend/` dono honge. Aasan: single GitHub repo se dono deploy ho sakte.
- Alag repos: `frontend` aur `backend` alag rakh sakte ho agar alag teams ya owners hain.

Main examples yahan mono-repo assume karenge.

---

**Step 1 — Local repo prepare karna & git push**

1) Project root par jao aur git init karo (agar pehle se nahi hai):

```bash
cd C:\Users\Administrator\Downloads\jwt-authentication-system
git init
git add .
git commit -m "Initial commit: JWT auth demo"
```

2) GitHub par naya repo banao (UI se) ya `gh` CLI use karo:

```bash
# agar GH CLI installed hai
gh repo create your-username/jwt-auth-system --public --source=. --remote=origin
git push -u origin main
```

3) Agar aap alag repos chahte hain to `cd frontend` aur `cd backend` mein alag repo create kar ke push karo.

Note: `.env` files commit na karo. Use `.gitignore` mein add karo.

**.gitignore (recommended)**

```
node_modules/
dist/
.env
.env.*
.vscode/
.DS_Store
npm-debug.log
```

---

**Step 2 — Frontend checks (local fixes before deploy)**

1) `package.json` scripts (frontend) ko confirm karo. Humney yeh set kia:

```json
"scripts": {
  "dev": "vite",
  "build": "vite build",
  "start": "vite preview"
}
```

2) Ensure fetch calls `credentials: 'include'` jab backend httpOnly cookie set karta hai (login/register/refresh). Humne `frontend/src/components/LoginForm.tsx` mein add kar diya.

3) API base: production mein aap backend ka URL denge. Best approach:

- Use `VITE_API_BASE` env var and helper `apiFetch()`.

Example helper create karo: `frontend/src/utils/api.ts`

```ts
export const API_BASE = import.meta.env.VITE_API_BASE || '';
export async function apiFetch(path: string, opts: RequestInit = {}) {
  return fetch(`${API_BASE}${path}`, { credentials: 'include', ...opts });
}
```

Phir app mein `fetch('/api/...')` ko `apiFetch('/api/...')` se replace kar do.

4) `vite.config.ts` proxy option optional hai (local dev ke liye). Production mein Vercel se backend ko direct call karo ya Vercel rewrites karo.

---

**Step 3 — Backend checks (local fixes before deploy)**

1) Check `backend/.env.example` aur production ke liye strong secrets generate karo. Do not commit `.env`.

Required env vars:
- `ACCESS_TOKEN_SECRET`
- `REFRESH_TOKEN_SECRET`
- `APP_URL` (frontend origin, e.g. https://your-app.vercel.app)
- `NODE_ENV=production`

Generate secrets (node):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

2) `package.json` (backend) scripts:

```json
"scripts": {
  "dev": "tsx server.ts",
  "build": "vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs",
  "start": "node dist/server.cjs"
}
```

Render pe aap `Build Command` mein `npm install && npm run build` aur `Start Command` mein `npm run start` rakhen.

3) CORS: `backend/server.ts` mein origin list `APP_URL` aur `http://localhost:5173` (dev) hona chahiye. Production mein `APP_URL` ko Vercel domain set karo.

---

**Step 4 — Vercel (Frontend) setup**

1) Vercel dashboard open karo → New Project → Import GitHub repo.
2) Agar mono-repo hai, `Root Directory` set karo `frontend/`.
3) Build settings:
- Framework: Vite (auto detect)
- Install Command: `npm install`
- Build Command: `npm run build`
- Output Directory: `dist`
4) Environment Variables (Vercel → Project → Settings → Environment Variables):
- `VITE_API_BASE` = `https://<your-backend>.onrender.com` (agar direct backend URL use kar rahe ho)
- `VITE_GEMINI_API_KEY` (agar required)
5) Deploy — Vercel URL mil jayega (e.g. `https://jwt-auth-system.vercel.app`).

Note: Agar aap chahte ho ke frontend relative `/api` use kare aur Vercel se proxy kare, to Vercel Rewrites add karo:

- Vercel Dashboard → Project → Settings → Rewrites: `/api/(.*)` -> `https://<your-backend>.onrender.com/api/$1`

---

**Step 5 — Render (Backend) setup**

1) Render dashboard → New → Web Service → Connect GitHub repo.
2) Root Directory: `backend/` (agar mono-repo)
3) Build Command: `npm install && npm run build`
4) Start Command: `npm run start`
5) Environment (Render → Service → Environment): add these:
- `ACCESS_TOKEN_SECRET` = <strong secret>
- `REFRESH_TOKEN_SECRET` = <strong secret>
- `APP_URL` = `https://<your-vercel-app>.vercel.app`
- `NODE_ENV` = `production`
- `GEMINI_API_KEY` if needed
6) Deploy — Render aapko ek URL dega like `https://jwt-backend.onrender.com`.

Important: Render sets a dynamic `PORT` env var. `backend/server.ts` already uses `process.env.PORT` so fine.

---

**Step 6 — Cookies, SameSite, Secure, and credentials**

1) Backend sets refresh token as HttpOnly cookie. Jab frontend aur backend different domains ho (Vercel vs Render), cookie cross-site hone ki wajeh se `SameSite=None; Secure` required hai.
2) Ensure `NODE_ENV=production` on Render so cookie options set `secure: true` and `sameSite: 'none'` in `backend/server.ts`.
3) Frontend fetch requests must use `credentials: 'include'` to send/receive cookies (humne yeh add kia hai).

Example login flow test in browser:

1. Open DevTools → Network → Preserve log.
2. Click Login (Quick Login Admin).
3. Check `/api/auth/login` response: status 200 and JSON `accessToken` + `user`.
4. Check Response headers: `set-cookie: refreshToken=...; HttpOnly; Secure; SameSite=None` must be present.

If cookie missing: check `APP_URL` and `secure/sameSite` settings.

---

**Step 7 — Local smoke tests & useful commands**

- Test backend locally:
```bash
cd backend
npm install
npm run dev   # starts server at localhost:3000
# then test login with curl or Postman
curl -i -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@system.com","password":"admin123","devMode":true}' -c cookies.txt
```

- Test frontend build locally:
```bash
cd frontend
npm install
npm run build
npx serve dist   # or `npx http-server ./dist` to serve static
```

---

**Step 8 — Troubleshooting common problems**

- 1) "Unexpected end of JSON input": Backend ne empty response bheja tha; frontend mein ab `response.text()` + safe JSON parse use kar rahe hain. Agar problem fir bhi aaye, DevTools Network tab ka response paste karo.
- 2) CORS error: Check `APP_URL` in backend env and Render settings. Make sure backend CORS origin list includes Vercel URL.
- 3) Cookie not set: Ensure `SameSite=None` and `Secure` for cross-site cookies, and requests use `credentials: 'include'`.
- 4) Port conflicts during local dev: kill processes using `netstat` or change `PORT` in `.env`.

---

**Step 9 — Example: Quick sequence to push and deploy (mono-repo)**

1) Push code to GitHub (see Step 1).  
2) On Render: create backend service, set envs, deploy. Wait until Render URL available.
3) On Vercel: create frontend project, set `VITE_API_BASE` to Render URL, deploy.
4) Open Vercel URL, try Quick Login.

---

**Extras: If you want mujhe karne ko bolo**
- Main aapke liye GitHub repo create karke remote set kar sakta hoon aur push kar sakta hoon (agar aap `gh` CLI ya token allow karo).  
- Ya main `VITE_API_BASE` helper file banake aur code mein places replace kar doon.  

---

If you chaho, ab main yeh `GUIDE.md` file repo root mein daal diya hai. Agla step batayein: kya main GitHub pe push karu ya `VITE_API_BASE` helper auto-add karun?
