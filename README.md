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

## Updating an existing database

New columns come as files in `database/migrations/` (one `.mysql.sql` and one `.pg.sql` each). Run the one for your database once, before deploying the code that needs it:

- `2026-12-20-photo-type` — order photos get a type: final design, final fabric or reference.
- `2026-12-21-photo-lace` — adds the "final lace" photo type (PostgreSQL only; MySQL needs nothing).
- `2026-12-21-photo-finished` (PostgreSQL) — adds the "Finished look" photo type and the stock item photo columns. Complete on its own: safe to run even if the two above were skipped.
- `2026-12-21-stock-photo` (MySQL) — adds the stock item photo columns.
- `2026-12-21-payments` — Payments & Finance: advance / part / final payments (cash or online), closing a lead after the final payment, and two owner-only permissions (Payments & Finance page, undo a completed stage). Safe to run twice.
- `2026-12-22-stage-alerts` — step alerts: an order that has not moved to the next step for 24 hours (changeable in Settings) shows in the bell and is emailed every morning. Safe to run twice (PostgreSQL).
- `2026-12-24-lead-checks` — "Checked" ticks on every note, measurement section and colour; each stage needs the "verified all comments / notes" tick (Final Check also "carefully checked every detail"). Adds the permission "See all leads" (Owner + Manager): everyone else only sees the leads and customers assigned to them. Safe to run twice (PostgreSQL).
- `2026-12-24-lead-assign` — permission "Assign leads to a tailor / staff member" (Owner + Manager): only they choose who a lead is assigned to (lead page → 👤 Assign, or Edit). Safe to run twice (PostgreSQL).

- `2026-12-25-website` — the public website managed from the CRM (left menu → **Website**): pictures, page text, contact info, the creations gallery (Owner approves each finished order) and the enquiry form (each enquiry becomes a lead). Adds the permission "Manage the public website" (Owner). Safe to run twice.
- `2026-12-25-material-overall` — fabric / lace on an order can be for the whole outfit (**Overall**), not only one piece. Safe to run twice.
- `2026-12-28-site-categories` — website shop categories (left menu → **Website → Categories**): main categories Suits, Jutti, Accessories with their subcategories. Safe to run twice.
- `2026-12-29-site-products` — website products with prices (left menu → **Website → Products**). Safe to run twice.
- `2026-12-30-site-videos` — website videos: top-of-page video, reels and full-length films (left menu → **Website → Videos**). Safe to run twice.
In Supabase, paste the `.pg.sql` file into the SQL editor and run it (each is safe to run twice).

## Sample data (for trying things out)

In the app: **Settings → Sample data** (owner only) has Load and Remove buttons. From a terminal, `tools/sample-data.mjs` does the same. It loads a realistic set of stock items, customers and orders (with design and fabric photos) through the API, and then checks the results, so it doubles as an end-to-end test. It asks for the owner's username and password.

```
node tools/sample-data.mjs load   https://reejh.vercel.app
node tools/sample-data.mjs remove https://reejh.vercel.app
```

Everything it creates is marked (stock variant "Sample", phone numbers 90000 001xx, note "SAMPLE DATA"). `remove` deletes the sample photos and moves the sample records to Deleted Items; it leaves your own records alone.

## Folders

| Path | What it is |
|---|---|
| `api/` | REST API (`index.php` front controller, `routes.php`, `controllers/`, `lib/`) |
| `app/` | The web app: `index.html`, `css/app.css`, `js/app.js` (shell + router), `js/pages/*` |
| `database/` | `schema.sql` (tables, views, triggers), `seed.sql` (roles, permissions, categories, stages, fields), `migrations/` (changes for existing databases) |
| `tools/` | `sample-data.mjs`: load / remove sample data and test the system end to end |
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

## Public website

The website lives in `site/` and reads everything from the CRM (left menu → **Website**). It opens at `/crm/site/`.
To show it at **reejhcloset.com/website** on Hostinger, create the folder `public_html/website` and in it a file
`index.php` with this one line:

```php
<?php require dirname(__DIR__) . '/crm/site/index.php';
```

`site/assets/img/` holds the starting photos (free Pexels photos, plus two of our own). Each one is replaced as soon
as the Owner uploads a picture for that place in Website → Pictures.

