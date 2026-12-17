# KAAMLY — Your Skill, Your Hustle, Your Earning

KAAMLY is a service marketplace connecting customers with local service providers.

## Technology

- Frontend: one `index.html` using HTML, CSS and vanilla JavaScript
- Backend: TypeScript Vercel Functions in `api/`
- Database and authentication: Supabase
- Hosting: Vercel
- Source control: GitHub

## Repository structure

```text
/
├── index.html
├── package.json
├── vercel.json
├── database.sql
├── README.md
├── api/
│   ├── register.ts
│   ├── login.ts
│   ├── logout.ts
│   ├── workers.ts
│   ├── bookings.ts
│   ├── reviews.ts
│   ├── categories.ts
│   ├── profile.ts
│   ├── contact.ts
│   └── admin.ts
└── lib/
    ├── supabase.ts
    ├── auth.ts
    ├── response.ts
    └── validation.ts
```

## 1. Create Supabase project

1. Open https://supabase.com/dashboard.
2. Create a new project.
3. Open **SQL Editor**.
4. Create a new query, paste all of `database.sql`, and run it.
5. Open **Project Settings → API** (or the API keys page).
6. Copy the Project URL and the publishable/anon key.
7. Keep the service-role/secret key private. It must only be used by server-side functions.

## 2. Configure Vercel environment variables

1. Open https://vercel.com and import this GitHub repository.
2. In the Vercel project, open **Settings → Environment Variables**.
3. Add these variables exactly:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role/secret key |

Apply them to the Production environment (and Preview if needed), then redeploy after adding or changing variables.

Never put `SUPABASE_SERVICE_ROLE_KEY` in `index.html`, public GitHub files, or any browser-side JavaScript. Do not commit `.env` files.

## 3. Deploy through GitHub and Vercel

1. Create a GitHub repository named `kaamly`.
2. Add the files and folders using **Add file → Create new file** or **Upload files**.
3. Preserve the exact folder paths, especially `api/` and `lib/`.
4. Open https://vercel.com/new.
5. Import the `kaamly` repository.
6. Keep the project root as the repository root.
7. Vercel should detect the TypeScript functions in `api/` automatically.
8. Add the Supabase environment variables.
9. Deploy.

The static frontend is served from `index.html`; serverless API endpoints are served under `/api/...`.

## 4. Update the website

Edit a file directly in GitHub and commit the change. Vercel can automatically build and deploy the new commit.

## 5. Security checklist

- Enable and retain Row Level Security on all user data tables.
- Never expose the Supabase service-role key to the browser.
- Enforce role and ownership checks in backend endpoints, not only in the UI.
- Use HTTPS (provided by Vercel).
- Do not collect full Aadhaar numbers or Aadhaar card images. If identity checks are needed, integrate an authorised verification provider and retain only the minimum verification result/reference.
- Configure Supabase Auth email confirmation and password reset settings before production use.
- Review the database policies and API authorization before inviting real users.

## Important compatibility note

The database schema is a starting schema for the KAAMLY feature set. The API files and frontend must use the same table names, column names, request payloads, and response shapes. If your existing Batch 2 backend code uses different names or fields, reconcile those differences before deploying.

This repository is not considered production-ready merely because Vercel reports a successful build. Test registration, login, role permissions, worker search, booking transitions, contact visibility, reviews, and admin access with separate test accounts before public launch.
