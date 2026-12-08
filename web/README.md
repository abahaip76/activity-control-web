# Aplikasi web Activity Control

React + TypeScript + Vite + Tailwind, data dari Supabase (ac-dev). Daftar layar dan keputusan tampilan ada di `../docs/rancangan-tampilan.md`.

```
cp .env.example .env.local
npm install
npm run dev
```

- `src/lib/database.types.ts` dibuat dari skema ac-dev. Buat ulang setiap kali ada migrasi baru.
- Login memakai kode 6 digit lewat email. Template email "Magic Link" di Supabase Auth harus memuat `{{ .Token }}`, dan SMTP harus memakai domain sendiri.
- Netlify: base directory `web`, build `npm run build`, publish `web/dist`. `public/_redirects` mengarahkan semua rute ke `index.html`.
- Tema warna ada di `src/index.css` (`@theme`).
