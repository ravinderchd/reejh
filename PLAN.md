# Reejh Closet — Boutique Management System: Build Plan

**Domain:** reejhcloset.com (registered, active, expires 2027-12-18; hosting not purchased yet)
**Product:** Private staff system (lead / order tracking, measurements, fabric & lace stock) — a CRM, not a public shop.
**Sources reviewed:** `docs/Reejh closet Software and CRM.txt`, `docs/Reejh_Closet_Software_Development_Requirements.pdf`,
the client chat notes, the three screenshots in `docs/`.
**Not reviewed:** the three WhatsApp voice notes (`.ogg`). They could not be transcribed on this machine and still need to be listened to.

---

## 1. What the boutique needs (consolidated)

| Area | Requirement summary |
|---|---|
| Access | Owner (full), Manager (operational, no permanent deletes), User/Staff (view + update leads, **no stock visibility**) |
| Search | By Lead Number (LS-xxxx) or Customer Name / phone; result → customer + all their leads |
| Leads / Orders | Auto LS number, customer, phone, city, enquiry / confirmation / delivery dates, order type, package items, notes, assigned manager |
| Order types | Lehenga, Salwar suit, Sharara, Garara, Anarkali, Co-ord set, Pant Palazzo, Kurti, Others (custom type), Special items (custom type); **Adult** and **Kids** collections; Owner can add more |
| Measurements (inches) | Boutique's own fields for Shirt / Bottom / Dupatta (see §4.3), Yes/No toggles, style text, long free-text "Specifications" per piece; Owner can add custom fields |
| Colours | Name + code for Shirt, Bottom, Dupatta (3-piece), plus contrast colour and notes |
| Fabric/lining on order | Fabric type + metres, lining type + metres, laces — linked to stock |
| Production stages | 1 Fabric Selection → 2 Dye → 3 Hand/Machine Work → 4 Lining & Laces → 5 Stitching (Tailor) → 6 Final Check → 7 Shipping (tracking ID); **date stamped on each stage** |
| Stock | Fabric and Lace masters (Owner adds/removes types & categories), metres or pieces, opening / added / used / returned / adjusted → auto available stock; daily record; totals; low-stock alert |
| History | Customer order history; **"Re-use as new lead"** copies measurements/colours/design into an editable new lead (Owner + Manager) |
| Print / Export | Lead sheet (with measurements), order details, measurement sheet, design sheet, fabric sheet, lace sheet, daily & full stock report — PDF + print; stock sheets in **Excel** |
| Audit | Who changed what & when; soft delete (only Owner can permanently delete); every stock transaction logged |
| Alerts | Low stock; delivery date approaching / overdue |

### Conflicts between the documents (need client confirmation — see §9)
1. **Roles:** the TXT lists 3 roles (Owner / Manager / User); the PDF lists 2. → Plan builds **3 roles**; the permission matrix makes "User" easy to drop.
2. **Manager scope:** PDF says "assigned leads"; TXT says "any lead". → Default: Manager sees all leads, with an "assigned to" filter.
3. **Measurement list:** the PDF has a generic list; the TXT and phone notes have the boutique's real terms (teera, ghera, kamar, silaye, assan, ponche…). → The **boutique's list is primary**. PDF-only fields (armhole, salwar/pant/palazzo length) are seeded as optional fields.
4. **Bottom type options:** TXT = Heavy / Simple / Straight; phone note = Heavy, Medium, Straight, Farshi, Pant Palazzo, Sharara, Garara. → Make it an Owner-editable dropdown, seeded with the union of both.

---

## 2. Tech stack (matches the existing yourdiningclub setup)

| Layer | Choice | Why |
|---|---|---|
| Backend | PHP 8.2 REST API (same controller + `JwtAuth` + `Response` pattern) | Team already knows it; cheap shared/VPS hosting |
| DB | MySQL 8 / MariaDB (InnoDB, utf8mb4) | Relational data + transactions for stock and LS numbering |
| Frontend | Installable PWA (vanilla JS, mobile-first) | Staff will use phones/tablets in the workshop; works on desktop at the counter |
| PDF | mPDF or Dompdf (server) + print CSS (`@media print`) | Branded lead sheets and reports |
| Excel | PhpSpreadsheet (`.xlsx`), CSV fallback | Stock sheets are required in Excel |
| Hosting | `app.reejhcloset.com` for the system; root `reejhcloset.com` → simple branded landing / later shop | Keeps the CRM separate from any public site |
| Security | HTTPS (Let's Encrypt), bcrypt passwords, JWT with short expiry + refresh, server-side role checks on every endpoint, daily DB backup | |

---

## 3. Theme — "women's boutique" palette

Soft, feminine, premium; picks up the wine/blush already used in the requirements PDF.

| Token | Hex | Use |
|---|---|---|
| `--plum` (primary) | `#7B2D4F` | Header, primary buttons, headings (9:1 on white) |
| `--plum-dark` | `#5A1F3A` | Hover / active states, sidebar |
| `--rose` (accent) | `#C2577A` | Highlights, active tab, badges (large text / icons only) |
| `--dusty-rose` | `#E7B4C3` | Borders, chips, chart secondary |
| `--blush` | `#F8E8EE` | Cards, info panels, table zebra rows |
| `--ivory` (background) | `#FFF9F7` | Page background |
| `--gold` | `#C9A24B` | Logo detail, "Delivered" / premium accents |
| `--ink` | `#3A2530` | Body text |
| `--sage` | `#6F9E84` | Success / stage complete |
| `--amber` | `#D98C2B` | Warning (low stock, delivery soon) |
| `--danger` | `#B3261E` | Overdue, delete |

- **Fonts:** *Playfair Display* (or *Cormorant Garamond*) for headings and the logo wordmark; *Poppins* / *Inter* for UI text. Use Gurmukhi-capable fallback fonts in case staff type in Punjabi.
- **Feel:** rounded cards (12px), soft shadows, thin rose dividers, a subtle floral/paisley watermark on the login and print headers, and the Reejh Closet logo (pink floral avatar seen in WhatsApp).
- **Stage pipeline UI:** 7 coloured steps (blush → plum as they complete, sage tick when done).
- **Print sheets:** mostly white with plum headings so they stay ink-friendly.

---

## 4. Data model (core tables)

### 4.1 People & access
- `users` (id, name, phone, email, password_hash, role_id, is_active, last_login)
- `roles` (owner / manager / staff) + `role_permissions` (role_id, permission_key) — the Owner can toggle Manager/Staff permissions
- `audit_log` (user_id, entity, entity_id, action, old_json, new_json, ip, created_at)

### 4.2 Customers & leads
- `customers` (id, name, phone **unique**, alt_phone, city, address, notes, created_by, deleted_at) — duplicate check on phone
- `collections` (Adult, Kids) and `product_categories` (collection_id, name, sort, is_active) — Owner-editable; seeded with the 10 categories
- `leads` (id, **lead_no** `LS-0001`, customer_id, collection_id, category_id, custom_type, package_items, enquiry_date, order_date, delivery_date, shipping_city, status, current_stage_id, assigned_to, description, notes, copied_from_lead_id, created_by, deleted_at)
  - `lead_no` is generated inside a transaction from a `counters` table, so numbers never repeat
  - `status`: Enquiry → Confirmed → In Production → Ready → Shipped/Delivered, or Cancelled
- `lead_materials` (lead_id, material_id, qty, unit, purpose: fabric/lining/lace, piece: shirt/bottom/dupatta) → creates stock reservations
- `lead_colors` (lead_id, piece: shirt/bottom/dupatta/contrast, color_name, color_code, description)
- `lead_design` (lead_id, outfit, neck, sleeve, bottom style, dupatta, embroidery, lace, fabric specs, stitching instructions, additional customization). The long per-piece "Specifications" text is stored as long-text measurement fields.
- `lead_attachments` (lead_id, file, caption) — reference photos/designs (recommended extra)

### 4.3 Measurements (flexible, Owner-editable)
- `measurement_fields` (id, section: shirt/bottom/dupatta/other, label, input_type: number/yesno/text/select/longtext, options_json, unit "in", sort, is_active)
- `lead_measurements` (lead_id, field_id, value)

Seeded fields:
- **Shirt:** Length, Teera, Ghera, Chest, Kamar, Hip, Silaye, Shoulder, Bicep, Arm Length, Arm Width, Arm Style (text), Front Neck, Front Neck Style (text), Back Neck, Back Neck Style (text), Zip Y/N, Plates Y/N, Finishing Patti/Piping Y/N, Lace Y/N, Latkan Y/N, Shirt Specifications (long text)
- **Bottom:** Bottom Type (select), Length, Belt, Assan, Thigh, Garara Frills, Lehenga/Sharara Flair, Ponche Style (text), Ponche Length, Ponche Width, Attachment (Elastic / Nala), Lace Y/N, Finishing Patti Y/N, Bottom Specifications (long text)
- **Dupatta:** Length, Dye Style (text), Lace Y/N, Finishing Patti Y/N, Latkan Y/N, Dupatta Specifications (long text)
- **Optional (from the PDF):** Armhole, Salwar Length, Pant Length, Palazzo Length

This design gives the Owner custom fields without code changes, supports Kids orders with the same form, and makes "copy from previous order" a simple row copy.

### 4.4 Production stages
- `stages` (id, name, sort) — the 7 stages, Owner-editable
- `lead_stages` (lead_id, stage_id, status: pending/in_progress/done, started_at, completed_at, updated_by, note, tracking_no — used for Shipping)

### 4.5 Inventory (fabric + lace in one engine)
- `material_categories` (kind: fabric/lace, name)
- `materials` (id, kind, name/type, category_id, unit: metre/piece, min_qty (low-stock level), notes, is_active, deleted_at) — seeded fabrics: Crepe Silk, Georgette, Cotton, Raw Silk, Gabardine Silk, Pashmina, Velvet
- `stock_transactions` (id, material_id, type: OPENING/PURCHASE/RESERVE/UNRESERVE/USE/RETURN/ADJUST/REMOVE, qty, lead_id NULL, note, user_id, created_at) — **append-only ledger**
- Available stock = Opening + Added + Returned − Used − Removed (± Adjust); Reserved is shown separately ("Free = Available − Reserved")
- `stock_daily` snapshot (material_id, date, opening, in, out, closing), filled by a nightly cron and computed on demand for today

---

## 5. Permission matrix

| Action | Owner | Manager | Staff |
|---|:-:|:-:|:-:|
| View / search leads & customers | ✅ | ✅ | ✅ |
| Create lead / customer | ✅ | ✅ | ❓ (confirm) |
| Update lead, measurements, stages, delivery date | ✅ | ✅ | ✅ |
| Re-use old order as new lead | ✅ | ✅ | ❌ |
| Soft-delete / cancel lead | ✅ | ❌ | ❌ |
| Permanently delete anything / restore | ✅ | ❌ | ❌ |
| View stock sheets | ✅ | ✅ | ❌ |
| Record stock use / add stock | ✅ | ✅ | ❌ |
| Add/edit/delete fabric & lace types, categories, product categories, measurement fields, stages | ✅ | ❌ | ❌ |
| Stock adjustment / edit history | ✅ | ❌ | ❌ |
| Reports & exports | ✅ | ✅ (permitted ones) | Lead print only |
| Manage users & permissions, audit log | ✅ | ❌ | ❌ |

Stock data is hidden in the **API** as well as the UI for Staff.

---

## 6. Screens

1. **Login**, branded, with "remember device"
2. **Dashboard:** today's / this week's deliveries, overdue orders, leads per stage (pipeline), low-stock list, quick search, "New Lead" button. Owner also sees stock totals (metres, pieces, consumed, today's in/out).
3. **Global search bar** (always visible): LS number / name / phone → customer card + their leads
4. **Leads list:** filters (stage, status, category, Adult/Kids, delivery date range, assigned to); colour-coded delivery urgency
5. **Lead form / detail:** tabs for Order Info · Measurements (Shirt / Bottom / Dupatta) · Colours · Fabric & Lace (pick from stock) · Specifications & Photos · Stages timeline · History. Large touch inputs and a numeric keypad for inches.
6. **Customer profile:** contact details, all previous orders, last measurements, a **"Create new lead from this order"** button
7. **Fabric stock and Lace stock:** stock sheet table (name, category, unit, total, used, reserved, remaining, last updated), Add Stock / Use / Return / Adjust actions, per-item ledger, **Export Excel / PDF / Print**
8. **Reports:** daily stock report, full stock report, deliveries by date, orders by category/stage
9. **Settings (Owner):** product categories (Adult/Kids), measurement fields, stages, fabric/lace categories, users & permissions, low-stock levels, lead-number prefix
10. **Recycle bin + Audit log (Owner)**

**Print templates:** a Lead Sheet for the tailor/karigar (logo, LS no., customer, delivery date, category, all measurements, colours, fabric/lace, specifications, QR code linking back to the lead). An option hides customer phone and price on workshop copies. Plus the measurement sheet, design sheet, and stock sheets.

---

## 7. Delivery phases

**Phase 0 — Setup**
- Buy hosting (PHP 8.2 + MySQL + SSL + cron); point `app.reejhcloset.com` DNS
- Repo, environment config, DB migrations, seed data, JWT auth, roles, base theme / layout, PWA manifest + icons from the logo

**Phase 1 — Leads core (MVP the boutique can start using)**
- Customers (with duplicate check), Leads with auto LS number, order types (Adult/Kids + custom type)
- Measurements form (seeded fields), colours, specifications
- 7-stage tracker with dates + shipping tracking ID
- Search bar, leads list & filters
- Print / PDF Lead Sheet

**Phase 2 — Inventory**
- Fabric & lace masters + categories (Owner CRUD)
- Stock ledger: opening, purchase, use, return, adjust, remove; auto available stock
- Order-to-stock link (reserve on lead → convert to "use" at stage 1 or 4 → unreserve on cancel)
- Stock sheets + Excel/PDF export, inventory dashboard totals, low-stock alerts

**Phase 3 — History, reports, control**
- Customer order history + "reuse as new lead"
- Delivery-approaching / overdue alerts (dashboard + optional WhatsApp/SMS reminder later)
- Daily stock snapshot cron, daily/full stock reports, other reports
- Audit log, recycle bin, Owner permission editor, custom measurement fields UI

**Phase 4 — Go-live**
- Import existing customers / stock (Excel template)
- UAT with the Owner and Manager on real orders, fixes
- Staff training (short Punjabi/Hindi walkthrough), backups verified, launch

Possible later additions: WhatsApp order-status messages to customers, payment/advance tracking, a karigar/tailor assignment and wages report, Punjabi UI language, and a public catalogue on `reejhcloset.com`.

---

## 8. Non-functional checklist
- All permission checks server-side; Staff API responses exclude stock
- DB transactions for LS numbering and stock movements; no negative stock without an Owner override
- Soft delete everywhere (`deleted_at`); permanent delete only for the Owner, and logged
- `created_by` / `updated_by` / timestamps on every table; IST timezone (`Asia/Kolkata`)
- Mobile-first, works on low-end Android; offline read of recent leads (PWA cache) is optional
- Nightly DB backup off-server; uploaded photos backed up as well

---

## 9. Open questions for the client 
1. Keep the 3rd **Staff/User** role? Can Staff create leads, or only update them?
2. Should Managers see **all** leads or only those assigned to them?
3. Lead number format: `LS-0001`, or `LS-2026-0001` (resets yearly)?
4. Should **price / advance / balance** be tracked? (Not in the docs, but usually needed.)
5. At which stage does reserved fabric become "used": Fabric Selection (1) or Lining & Laces (4)?
6. Lace unit: metres only, or also pieces/bundles?
7. Is a Kids order a separate measurement template or the same fields?
8. Final list of fabric and lace types and categories, plus the low-stock level for each
9. Existing data to import (old register / Excel)?
10. What do the three WhatsApp voice notes (18 Dec 2026) say? They were not transcribed, so any requirements in them are missing from this plan.
11. Logo files (high-resolution) and preferred hosting provider

---

## 10. App layout & 11. Database
The folder structure, screen wireframes and API endpoints are in **PLAN.html §10**.
The database is built from `database/schema.sql` and `database/seed.sql` and loaded locally as `reejhcloset` (MySQL 8.3, port 3399). Details are in **PLAN.html §11**.
