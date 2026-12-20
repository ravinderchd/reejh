# Reejh Closet — Boutique CRM

Leads, measurements, production stages and fabric/lace stock for **reejhcloset.com**.
PHP 8.2 REST API + MySQL 8 + a vanilla-JS installable web app (works on desktop, laptop and mobile).

## Run it locally

1. Copy `.env.example` to `.env` and fill in the database details and a long random `JWT_SECRET`.
2. Create the database:
   ```
   mysql -uroot -e "CREATE DATABASE reejhcloset CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   mysql -uroot reejhcloset < database/schema.sql
   mysql -uroot reejhcloset < database/seed.sql
   ```
3. Double-click `start-dev.bat` (or run `php -S localhost:8080 -t app router.php`).
4. Open http://localhost:8080 and sign in as **owner / Reejh@2026**. You will be asked to choose a new password.

## Using PostgreSQL / Supabase instead of MySQL

The same code runs on both. Set `DB_DRIVER=pgsql` and load the PostgreSQL files instead:

```
psql "<connection string>" -f database/schema.pg.sql -f database/seed.pg.sql
```

For Supabase use the **Session pooler** details (host `aws-0-<region>.pooler.supabase.com`, port `5432`,
user `postgres.<project-ref>`, database `postgres`) and `DB_SSLMODE=require`. The direct connection is IPv6-only
and is not reachable from Vercel. `seed.pg.sql` is generated from `seed.sql`: edit `seed.sql`, then run
`php database/make-pg-seed.php`. To move back to MySQL, set `DB_DRIVER=mysql` and load `schema.sql` / `seed.sql`.

`/api/health` shows whether the database is reachable, without revealing any secret.

## Folders

| Path | What it is |
|---|---|
| `api/` | REST API (`index.php` front controller, `routes.php`, `controllers/`, `lib/`) |
| `app/` | The web app: `index.html`, `css/app.css`, `js/app.js` (shell + router), `js/pages/*` |
| `database/` | `schema.sql` (tables, views, triggers) and `seed.sql` (roles, permissions, categories, stages, fields) |
| `uploads/` | Order photos (not in git) |
| `docs/` | Client documents |
| `PLAN.html`, `app-outline.html` | The plan and the clickable layout prototype |

## Going back to an earlier version

Every step is a git commit, so any of them can be restored:

```
git log --oneline            # list the steps
git checkout <commit> -- .   # bring back the files from a step (keeps history)
git reset --hard baseline    # throw away everything after the plan & database design
```

The `baseline` tag marks the state before any code was written (docs, plan, outline and database design).

## Deploying

Point the web root at `app/` and send `/api/*` to `api/index.php` (see `router.php` for the rules), keep `.env`
outside the web root's reach, and make `uploads/` and `storage/logs/` writable. Use HTTPS.
