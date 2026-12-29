<?php
declare(strict_types=1);

/**
 * Public website managed from the CRM (permission website.manage).
 * Public routes: page data, website pictures, approved order photos, the enquiry form (creates a lead).
 */
final class WebsiteController
{
    private const IMG_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    private const VIDEO_TYPES = ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov', 'video/x-m4v' => 'mp4'];
    private const PLACES = ['hero' => 'Top of the page', 'reel' => 'Reels', 'film' => 'Full-length video'];

    // ================================================================== public

    public static function publicSite(): array
    {
        return Site::publicData(self::apiBase());
    }

    /** A picture uploaded for the website. */
    public static function publicImg(int $id): never
    {
        $i = Db::one('SELECT file_path, mime FROM site_images WHERE id = ?', [$id]) ?? Http::fail(404, 'Not found');
        FileStore::send($i['file_path'], (string) $i['mime'], "reejh-closet-$id." . (self::IMG_TYPES[$i['mime']] ?? 'jpg'), true);
    }

    /** An order photo, only while the Owner shows it in the gallery. */
    public static function publicPhoto(int $id): never
    {
        $a = Db::one("SELECT file_path, mime FROM lead_attachments WHERE id = ? AND mime LIKE 'image/%'", [$id]);
        if (!$a || !Site::attachmentIsPublic($id)) Http::fail(404, 'Not found');
        FileStore::send($a['file_path'], (string) $a['mime'], "reejh-closet-work-$id." . (self::IMG_TYPES[$a['mime']] ?? 'jpg'), true);
    }

    /** An uploaded website video, only while it is shown. Supports byte ranges (seeking, iPhone). */
    public static function publicVideo(int $id): never
    {
        $v = Db::one("SELECT file_path, mime FROM site_videos WHERE id = ? AND is_live = 1 AND kind = 'upload'", [$id]);
        if (!$v || !$v['file_path']) Http::fail(404, 'Not found');
        $mime = $v['mime'] === 'video/webm' ? 'video/webm' : 'video/mp4';               // .mov (H.264) plays as mp4 in browsers
        FileStore::send($v['file_path'], $mime, "reejh-closet-video-$id." . self::VIDEO_TYPES[$mime], true);
    }

    /** Website enquiry form: adds the customer (if new) and an enquiry lead. */
    public static function enquiry(): array
    {
        $b = Http::body();
        $s = Site::texts();
        if (($s['enquiry_on'] ?? '1') !== '1') Http::fail(403, 'Enquiries are closed right now. Please call or WhatsApp us.');
        // bots: hidden field filled, or sent faster than a person can type
        if (trim((string) ($b['website'] ?? '')) !== '' || (int) ($b['ms'] ?? 0) < 2500) return ['ok' => true];

        $name = mb_substr(trim((string) ($b['name'] ?? '')), 0, 120);
        $phone = CustomerController::normalizePhone((string) ($b['phone'] ?? ''));
        if ($name === '') Http::fail(422, 'Please enter your name', ['fields' => ['name']]);
        if (!$phone || strlen(preg_replace('/\D/', '', $phone)) < 10) Http::fail(422, 'Please enter a 10-digit phone number', ['fields' => ['phone']]);
        $email = trim((string) ($b['email'] ?? ''));
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) Http::fail(422, 'Please check the email address', ['fields' => ['email']]);
        $col = ($b['collection'] ?? '') === 'kids' ? 'kids' : 'adult';
        $msg = mb_substr(trim((string) ($b['message'] ?? '')), 0, 2000);
        $needed = trim((string) ($b['needed_by'] ?? ''));
        $needed = preg_match('/^\d{4}-\d{2}-\d{2}$/', $needed) && $needed >= date('Y-m-d') ? $needed : null;
        $ip = Http::ip();

        $recent = (int) Db::val('SELECT COUNT(*) FROM site_enquiries WHERE ip = ? AND created_at > ?', [$ip, date('Y-m-d H:i:s', time() - 3600)]);
        if ($recent >= 5) Http::fail(429, 'We have your enquiries already. We will call you soon.');

        $collectionId = (int) Db::val('SELECT id FROM collections WHERE code = ?', [$col]);
        $catId = (int) ($b['category_id'] ?? 0);
        $catName = $catId ? Db::val('SELECT name FROM product_categories WHERE id = ? AND collection_id = ? AND is_active = 1 AND deleted_at IS NULL', [$catId, $collectionId]) : null;
        if (!$catName) {
            // outfit not chosen yet: file it under the first category of the collection and say so
            $first = Db::one('SELECT id, name FROM product_categories WHERE collection_id = ? AND is_active = 1 AND deleted_at IS NULL ORDER BY sort, name LIMIT 1', [$collectionId]);
            if (!$first) Http::fail(500, 'Please call or WhatsApp us.');
            $catId = (int) $first['id'];
        }

        $leadNo = Db::tx(static function () use ($name, $phone, $email, $collectionId, $catId, $catName, $msg, $needed, $ip, $col) {
            $cust = Db::one('SELECT id, deleted_at FROM customers WHERE phone = ?', [$phone]);
            if ($cust && $cust['deleted_at'] === null) $custId = (int) $cust['id'];
            elseif ($cust) { Db::update('customers', ['deleted_at' => null], 'id = ?', [(int) $cust['id']]); $custId = (int) $cust['id']; }
            else {
                $custId = Db::insert('customers', ['name' => $name, 'phone' => $phone, 'email' => $email ?: null, 'notes' => 'Came from the website enquiry form']);
                Audit::log('customer', $custId, 'create', "Website enquiry: added customer $name");
            }
            $desc = 'Website enquiry' . ($catName ? '' : ' (outfit not decided yet)') . ($msg !== '' ? ":\n$msg" : '');
            $leadId = Db::insert('leads', [
                'customer_id' => $custId, 'collection_id' => $collectionId, 'category_id' => $catId, 'description' => $desc,
                'enquiry_date' => date('Y-m-d'), 'delivery_date' => $needed, 'status' => 'enquiry',
                'notes' => $email !== '' ? "Email: $email" : null,
            ]);
            $no = (string) Db::val('SELECT lead_no FROM leads WHERE id = ?', [$leadId]);
            Db::insert('site_enquiries', ['name' => $name, 'phone' => $phone, 'email' => $email ?: null, 'collection' => $col,
                'category_id' => $catName ? $catId : null, 'needed_by' => $needed, 'message' => $msg ?: null, 'ip' => $ip,
                'lead_id' => $leadId, 'customer_id' => $custId]);
            Audit::log('lead', $leadId, 'create', "Website enquiry from $name → lead $no");
            return $no;
        });
        self::notifyOwner($name, $phone, $msg, $leadNo);
        return ['ok' => true];
    }

    private static function notifyOwner(string $name, string $phone, string $msg, string $leadNo): void
    {
        try {
            if (!Mailer::ready()) return;
            $to = array_values(array_filter(Db::col("SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'owner' AND u.is_active = 1 AND u.email IS NOT NULL AND u.email <> ''")));
            if (!$to) return;
            $e = static fn($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
            Mailer::send($to, "New website enquiry: $name ($leadNo)",
                '<p><b>' . $e($name) . '</b> · ' . $e($phone) . '</p><p>' . nl2br($e($msg ?: 'No message')) . '</p><p>Lead ' . $e($leadNo) . ' is in the CRM under Leads → Enquiry.</p>');
        } catch (Throwable $t) { error_log('enquiry mail: ' . $t->getMessage()); }
    }

    // ================================================================== admin (Owner)

    /** Everything for the CRM Website pages. */
    public static function admin(): array
    {
        Auth::need('website.manage');
        $slots = [];
        $img = Site::slotImages();
        foreach (Site::SLOTS as $k => [$label, $where, $hint]) $slots[] = ['key' => $k, 'label' => $label, 'where' => $where, 'hint' => $hint, 'image_id' => $img[$k] ?? null, 'default_url' => Site::defaultImage($k, self::apiBase())];
        $saved = array_column(Db::all("SELECT skey, value FROM site_settings WHERE skey NOT LIKE 'img_%'"), 'value', 'skey');
        return [
            'texts' => Site::texts(), 'defaults' => Site::TEXT, 'saved' => array_keys($saved), 'slots' => $slots,
            'gallery' => self::galleryRows(),
            'starter_count' => count(Site::STARTER),
            'new_enquiries' => (int) Db::val("SELECT COUNT(*) FROM site_enquiries WHERE status = 'new'"),
            'categories' => Db::all("SELECT pc.name, c.code AS collection FROM product_categories pc JOIN collections c ON c.id = pc.collection_id WHERE pc.is_active = 1 AND pc.deleted_at IS NULL ORDER BY c.sort, pc.sort, pc.name"),
        ];
    }

    public static function saveTexts(): array
    {
        Auth::need('website.manage');
        $b = Http::body();
        $changed = [];
        Db::tx(static function () use ($b, &$changed) {
            foreach ($b as $k => $v) {
                if (!array_key_exists($k, Site::TEXT) || is_array($v)) continue;
                $v = mb_substr(str_replace("\r\n", "\n", trim((string) $v)), 0, 4000);
                if ($k === 'enquiry_on') $v = $v === '0' ? '0' : '1';
                Db::upsert('site_settings', ['skey' => $k, 'value' => $v, 'updated_by' => Auth::id()], ['skey'], ['value', 'updated_by']);
                $changed[] = $k;
            }
        });
        if ($changed) Audit::log('website', null, 'update', 'Website text updated: ' . implode(', ', array_slice($changed, 0, 12)) . (count($changed) > 12 ? ' …' : ''));
        return self::admin();
    }

    /** Upload a picture. Form field "slot" puts it in that place on the page. */
    public static function uploadImage(): array
    {
        Auth::need('website.manage');
        $id = self::storeUpload();
        $slot = (string) ($_POST['slot'] ?? '');
        if ($slot !== '') self::setSlot($slot, $id);
        return ['id' => $id, 'url' => self::apiBase() . '/public/img/' . $id];
    }

    /** Remove the picture from a slot (the page shows a soft placeholder). */
    public static function clearSlot(string $slot): array
    {
        Auth::need('website.manage');
        if (!isset(Site::SLOTS[$slot])) Http::fail(404, 'Unknown picture place');
        $old = Db::val('SELECT value FROM site_settings WHERE skey = ?', ["img_$slot"]);
        Db::q('DELETE FROM site_settings WHERE skey = ?', ["img_$slot"]);
        if ($old) self::dropImageIfUnused((int) $old);
        Audit::log('website', null, 'update', 'Website picture removed: ' . Site::SLOTS[$slot][0]);
        return self::admin();
    }

    // ---- gallery

    /** Finished orders (delivered / closed / with a finished-look photo) that are not in the gallery yet. */
    public static function candidates(): array
    {
        Auth::need('website.manage');
        $rows = Db::all("SELECT l.id, l.lead_no, l.status, l.closed_at, pc.name AS category, c.code AS collection, l.description, l.updated_at
                           FROM leads l JOIN product_categories pc ON pc.id = l.category_id JOIN collections c ON c.id = l.collection_id
                          WHERE l.deleted_at IS NULL AND l.id NOT IN (SELECT lead_id FROM site_gallery WHERE lead_id IS NOT NULL)
                            AND (l.status IN ('delivered', 'shipped', 'ready') OR l.closed_at IS NOT NULL
                                 OR EXISTS (SELECT 1 FROM lead_attachments a WHERE a.lead_id = l.id AND a.kind = 'finished'))
                          ORDER BY l.updated_at DESC LIMIT 100");
        return self::withPhotos($rows);
    }

    public static function addGallery(): array
    {
        Auth::need('website.manage');
        $b = Http::body();
        $leadId = (int) ($b['lead_id'] ?? 0) ?: null;
        if ($leadId) {
            if (!Db::val('SELECT id FROM leads WHERE id = ? AND deleted_at IS NULL', [$leadId])) Http::fail(404, 'Order not found');
            if (Db::val('SELECT id FROM site_gallery WHERE lead_id = ?', [$leadId])) Http::fail(409, 'This order is already in the gallery');
        }
        $row = self::galleryInput($b, $leadId, true);
        $row += ['lead_id' => $leadId, 'is_live' => 1, 'sort' => 0, 'approved_by' => Auth::id(), 'approved_at' => date('Y-m-d H:i:s'), 'created_by' => Auth::id()];
        $id = Db::insert('site_gallery', $row);
        Audit::log('website', $id, 'create', "Approved for the website gallery: {$row['title']}" . ($leadId ? ' (lead ' . Db::val('SELECT lead_no FROM leads WHERE id = ?', [$leadId]) . ')' : ''));
        return self::galleryRows();
    }

    public static function updateGallery(int $id): array
    {
        Auth::need('website.manage');
        $g = Db::one('SELECT * FROM site_gallery WHERE id = ?', [$id]) ?? Http::fail(404, 'Not found');
        $b = Http::body();
        $row = self::galleryInput($b, $g['lead_id'] ? (int) $g['lead_id'] : null, false);
        if (array_key_exists('is_live', $b)) $row['is_live'] = $b['is_live'] ? 1 : 0;
        if (array_key_exists('sort', $b)) $row['sort'] = max(-999, min(999, (int) $b['sort']));
        if ($row) Db::update('site_gallery', $row, 'id = ?', [$id]);
        if (isset($row['photos'])) foreach (array_diff(Site::tokens($g['photos']), Site::tokens($row['photos'])) as $t) if ($t[0] === 's') self::dropImageIfUnused((int) substr($t, 1));
        $what = isset($row['is_live']) && count($row) === 1 ? ($row['is_live'] ? 'shown on' : 'hidden from') . ' the website' : 'updated';
        Audit::log('website', $id, 'update', "Gallery item {$g['title']} $what");
        return self::galleryRows();
    }

    public static function deleteGallery(int $id): array
    {
        Auth::need('website.manage');
        $g = Db::one('SELECT * FROM site_gallery WHERE id = ?', [$id]) ?? Http::fail(404, 'Not found');
        Db::q('DELETE FROM site_gallery WHERE id = ?', [$id]);
        foreach (Site::tokens($g['photos']) as $t) if ($t[0] === 's') self::dropImageIfUnused((int) substr($t, 1));
        Audit::log('website', $id, 'delete', "Removed from the website gallery: {$g['title']}");
        return self::galleryRows();
    }

    // ---- shop categories: main (Suits, Jutti, Accessories) → subcategories

    /** Main categories, each with its subcategories, in page order. */
    public static function categories(): array
    {
        Auth::need('website.manage');
        return self::categoryTree(false);
    }

    public static function categoryTree(bool $liveOnly): array
    {
        $rows = Db::all('SELECT id, parent_id, name, description, image_id, sort, is_active FROM site_categories'
            . ($liveOnly ? ' WHERE is_active = 1' : '') . ' ORDER BY sort, id');
        $main = [];
        foreach ($rows as $r) if ($r['parent_id'] === null) $main[(int) $r['id']] = self::catRow($r) + ['subs' => []];
        foreach ($rows as $r) if ($r['parent_id'] !== null && isset($main[(int) $r['parent_id']])) $main[(int) $r['parent_id']]['subs'][] = self::catRow($r);
        return array_values($main);
    }

    private static function catRow(array $r): array
    {
        return ['id' => (int) $r['id'], 'parent_id' => $r['parent_id'] === null ? null : (int) $r['parent_id'], 'name' => $r['name'],
            'description' => $r['description'], 'image_id' => $r['image_id'] ? (int) $r['image_id'] : null, 'sort' => (int) $r['sort'], 'is_active' => (int) $r['is_active']];
    }

    public static function addCategory(): array
    {
        Auth::need('website.manage');
        $b = Http::body();
        $parent = (int) ($b['parent_id'] ?? 0) ?: null;
        $name = self::catName($b);
        if ($parent && !Db::val('SELECT id FROM site_categories WHERE id = ? AND parent_id IS NULL', [$parent])) Http::fail(404, 'Main category not found');
        self::catUnique($name, $parent, 0);
        $sort = (int) Db::val('SELECT COALESCE(MAX(sort), 0) FROM site_categories WHERE ' . ($parent ? 'parent_id = ?' : 'parent_id IS NULL'), $parent ? [$parent] : []) + 1;
        $id = Db::insert('site_categories', ['parent_id' => $parent, 'name' => $name, 'description' => self::catDesc($b), 'sort' => $sort, 'is_active' => 1]);
        Audit::log('website', $id, 'create', ($parent ? 'Website subcategory added: ' . Db::val('SELECT name FROM site_categories WHERE id = ?', [$parent]) . ' → ' : 'Website category added: ') . $name);
        return self::categoryTree(false);
    }

    public static function updateCategory(int $id): array
    {
        Auth::need('website.manage');
        $c = Db::one('SELECT * FROM site_categories WHERE id = ?', [$id]) ?? Http::fail(404, 'Category not found');
        $b = Http::body();
        $row = [];
        if (array_key_exists('name', $b)) { $row['name'] = self::catName($b); self::catUnique($row['name'], $c['parent_id'] === null ? null : (int) $c['parent_id'], $id); }
        if (array_key_exists('description', $b)) $row['description'] = self::catDesc($b);
        if (array_key_exists('is_active', $b)) $row['is_active'] = $b['is_active'] ? 1 : 0;
        if ($row) Db::update('site_categories', $row, 'id = ?', [$id]);
        $what = isset($row['is_active']) && count($row) === 1 ? ($row['is_active'] ? 'shown' : 'hidden') : 'updated';
        Audit::log('website', $id, 'update', "Website category {$c['name']} $what");
        return self::categoryTree(false);
    }

    public static function deleteCategory(int $id): array
    {
        Auth::need('website.manage');
        $c = Db::one('SELECT * FROM site_categories WHERE id = ?', [$id]) ?? Http::fail(404, 'Category not found');
        $subs = (int) Db::val('SELECT COUNT(*) FROM site_categories WHERE parent_id = ?', [$id]);
        if ($subs) Http::fail(409, "Delete or move the $subs subcategor" . ($subs === 1 ? 'y' : 'ies') . " of {$c['name']} first");
        try { $used = (int) Db::val('SELECT COUNT(*) FROM site_products WHERE category_id = ? OR sub_id = ?', [$id, $id]); } catch (PDOException) { $used = 0; }
        if ($used) Http::fail(409, "$used product" . ($used === 1 ? ' uses' : 's use') . " {$c['name']}. Move or delete them first (Website → Products)");
        Db::q('DELETE FROM site_categories WHERE id = ?', [$id]);
        if ($c['image_id']) self::dropImageIfUnused((int) $c['image_id']);
        Audit::log('website', $id, 'delete', "Website category deleted: {$c['name']}");
        return self::categoryTree(false);
    }

    /** up / down: move in the list · image: upload the tile photo (form field "file") · noimage: remove it */
    public static function categoryAction(int $id, string $action): array
    {
        Auth::need('website.manage');
        $c = Db::one('SELECT * FROM site_categories WHERE id = ?', [$id]) ?? Http::fail(404, 'Category not found');
        if ($action === 'up' || $action === 'down') {
            Db::tx(static function () use ($c, $action) {
                $ids = Db::col('SELECT id FROM site_categories WHERE ' . ($c['parent_id'] === null ? 'parent_id IS NULL' : 'parent_id = ?') . ' ORDER BY sort, id',
                    $c['parent_id'] === null ? [] : [(int) $c['parent_id']]);
                $ids = array_map('intval', $ids);
                $i = array_search((int) $c['id'], $ids, true);
                $j = $action === 'up' ? $i - 1 : $i + 1;
                if ($j < 0 || $j >= count($ids)) return;
                [$ids[$i], $ids[$j]] = [$ids[$j], $ids[$i]];
                foreach ($ids as $k => $cid) Db::update('site_categories', ['sort' => $k + 1], 'id = ?', [$cid]);
            });
        } elseif ($action === 'image' || $action === 'noimage') {
            if ($c['parent_id'] !== null) Http::fail(422, 'Only main categories have a photo');
            $new = $action === 'image' ? self::storeUpload() : null;
            Db::update('site_categories', ['image_id' => $new], 'id = ?', [$id]);
            if ($c['image_id'] && (int) $c['image_id'] !== $new) self::dropImageIfUnused((int) $c['image_id']);
            Audit::log('website', $id, 'update', "Website category photo " . ($new ? 'changed' : 'removed') . ": {$c['name']}");
        } else {
            Http::fail(404, 'Unknown action');
        }
        return self::categoryTree(false);
    }

    private static function catName(array $b): string
    {
        $n = trim(preg_replace('/\s+/u', ' ', (string) ($b['name'] ?? '')));
        if ($n === '') Http::fail(422, 'Please enter a name', ['fields' => ['name']]);
        return mb_substr($n, 0, 80);
    }

    private static function catDesc(array $b): ?string
    {
        $d = trim((string) ($b['description'] ?? ''));
        return $d === '' ? null : mb_substr($d, 0, 255);
    }

    private static function catUnique(string $name, ?int $parent, int $exceptId): void
    {
        $dupe = Db::val('SELECT id FROM site_categories WHERE LOWER(name) = LOWER(?) AND ' . ($parent ? 'parent_id = ?' : 'parent_id IS NULL') . ' AND id <> ?',
            $parent ? [$name, $parent, $exceptId] : [$name, $exceptId]);
        if ($dupe) Http::fail(409, "“{$name}” is already there", ['fields' => ['name']]);
    }

    // ---- products (with prices)

    /** Products with their photos, plus what the form needs (categories, occasions). */
    public static function products(): array
    {
        Auth::need('website.manage');
        return ['products' => self::productRows(), 'categories' => self::categoryTree(false),
            'occasions' => array_map(static fn($k, $v) => ['key' => $k, 'name' => $v[0]], array_keys(Site::COLLECTIONS), Site::COLLECTIONS),
            'starter_count' => count(Site::SHOP_STARTER)];
    }

    public static function addProduct(): array
    {
        Auth::need('website.manage');
        $row = self::productInput(Http::body(), true);
        $row += ['is_live' => 1, 'sort' => (int) Db::val('SELECT COALESCE(MIN(sort), 0) FROM site_products') - 1, 'created_by' => Auth::id()];
        $id = Db::insert('site_products', $row);
        Audit::log('website', $id, 'create', "Website product added: {$row['name']} · " . self::rupees((float) $row['price']));
        return self::products();
    }

    /** Any of: name, category_id, sub_id, occasion, price, was_price, badge, description, photos, is_live, sort. */
    public static function updateProduct(int $id): array
    {
        Auth::need('website.manage');
        $p = Db::one('SELECT * FROM site_products WHERE id = ?', [$id]) ?? Http::fail(404, 'Product not found');
        $b = Http::body();
        $row = self::productInput($b, false);
        $price = $row['price'] ?? (float) $p['price'];
        $was = array_key_exists('was_price', $row) ? $row['was_price'] : ($p['was_price'] !== null ? (float) $p['was_price'] : null);
        if ($was !== null && $was <= $price) Http::fail(422, 'The original (before sale) price must be more than the price', ['fields' => ['was_price']]);
        if (array_key_exists('is_live', $b)) $row['is_live'] = $b['is_live'] ? 1 : 0;
        if (array_key_exists('sort', $b)) $row['sort'] = max(-9999, min(9999, (int) $b['sort']));
        if ($row) Db::update('site_products', $row, 'id = ?', [$id]);
        if (isset($row['photos'])) foreach (array_diff(self::ids($p['photos']), self::ids($row['photos'])) as $gone) self::dropImageIfUnused($gone);
        $what = [];
        if (isset($row['price']) && (float) $row['price'] !== (float) $p['price']) $what[] = 'price ' . self::rupees((float) $p['price']) . ' → ' . self::rupees((float) $row['price']);
        if (array_key_exists('was_price', $row) && (float) $row['was_price'] !== (float) $p['was_price']) $what[] = $row['was_price'] ? 'sale (was ' . self::rupees((float) $row['was_price']) . ')' : 'sale removed';
        if (isset($row['is_live'])) $what[] = $row['is_live'] ? 'shown' : 'hidden';
        Audit::log('website', $id, 'update', "Website product {$p['name']} " . ($what ? implode(', ', $what) : 'updated'));
        return self::products();
    }

    public static function deleteProduct(int $id): array
    {
        Auth::need('website.manage');
        $p = Db::one('SELECT * FROM site_products WHERE id = ?', [$id]) ?? Http::fail(404, 'Product not found');
        Db::q('DELETE FROM site_products WHERE id = ?', [$id]);
        foreach (self::ids($p['photos']) as $img) self::dropImageIfUnused($img);
        Audit::log('website', $id, 'delete', "Website product deleted: {$p['name']}");
        return self::products();
    }

    /** Copy the sample products (and their photos) in as real, editable products. Skips names already there. */
    public static function importStarter(): array
    {
        Auth::need('website.manage');
        $have = array_map('mb_strtolower', Db::col('SELECT name FROM site_products'));
        $cats = self::categoryTree(false);
        $main = []; foreach ($cats as $c) $main[mb_strtolower($c['name'])] = $c;
        $n = 0; $sort = (int) Db::val('SELECT COALESCE(MAX(sort), 0) FROM site_products');
        foreach (Site::SHOP_STARTER as [$name, $m, $sub, $occ, $price, $was, $badge, $desc, $file]) {
            if (in_array(mb_strtolower($name), $have, true)) continue;
            $src = APP_ROOT . "/site/assets/img/shop/$file.jpg";
            $photos = [];
            if (is_file($src)) {
                $tmp = tempnam(sys_get_temp_dir(), 'rcp');
                copy($src, $tmp);
                $path = 'site/' . bin2hex(random_bytes(12)) . '.jpg';
                FileStore::put($path, $tmp, 'image/jpeg');
                @unlink($tmp);
                $dim = @getimagesize($src) ?: [null, null];
                $photos[] = Db::insert('site_images', ['file_path' => $path, 'mime' => 'image/jpeg', 'width' => $dim[0], 'height' => $dim[1],
                    'size_bytes' => (int) filesize($src), 'original_name' => "$file.jpg", 'created_by' => Auth::id()]);
            }
            $mc = $main[mb_strtolower($m)] ?? null;
            $sc = null;
            if ($mc) foreach ($mc['subs'] as $s) if (mb_strtolower($s['name']) === mb_strtolower($sub)) $sc = $s;
            Db::insert('site_products', ['name' => $name, 'category_id' => $mc['id'] ?? null, 'sub_id' => $sc['id'] ?? null, 'occasion' => $occ,
                'price' => $price, 'was_price' => $was ?: null, 'badge' => $badge ?: null, 'description' => $desc, 'photos' => json_encode($photos),
                'is_live' => 1, 'sort' => ++$sort, 'created_by' => Auth::id()]);
            $n++;
        }
        if ($n) Audit::log('website', null, 'create', "Added $n sample products to the website");
        return self::products();
    }

    // ------------------------------------------------------------------ videos: top of the page, reels, full-length films

    public static function videos(): array
    {
        Auth::need('website.manage');
        try { $rows = Db::all('SELECT v.*, p.name AS product FROM site_videos v LEFT JOIN site_products p ON p.id = v.product_id ORDER BY v.sort, v.id'); }
        catch (PDOException) { Http::fail(409, 'Videos need a one-time database update: run database/migrations/2026-12-30-site-videos.mysql.sql in phpMyAdmin, then open this page again.'); }
        $own = $rows || Db::val("SELECT value FROM site_settings WHERE skey = 'videos_own'");
        $pmax = min(self::iniBytes('upload_max_filesize'), self::iniBytes('post_max_size'));
        return ['videos' => array_map(static fn($r) => ['id' => (int) $r['id'], 'kind' => $r['kind'], 'placement' => $r['placement'], 'title' => (string) ($r['title'] ?? ''),
                'url' => $r['url'], 'size' => $r['size_bytes'] ? (int) $r['size_bytes'] : null, 'poster_id' => $r['poster_id'] ? (int) $r['poster_id'] : null,
                'product_id' => $r['product_id'] ? (int) $r['product_id'] : null, 'product' => $r['product'], 'is_live' => (bool) $r['is_live'],
                'youtube' => $r['kind'] === 'youtube' ? Site::youtubeId((string) $r['url']) : null], $rows),
            'places' => self::PLACES,
            'products' => array_map(static fn($p) => ['id' => (int) $p['id'], 'name' => $p['name']], Db::all('SELECT id, name FROM site_products ORDER BY name')),
            'samples' => $own ? 0 : count(Site::VIDEO_STARTER), 'sample_count' => count(Site::VIDEO_STARTER),
            'max_mb' => (int) floor(min((int) Env::get('VIDEO_MAX_MB', '100') * 1048576, $pmax ?: PHP_INT_MAX) / 1048576)];
    }

    /** Body: kind (upload|instagram|youtube), placement, title, url, poster_id, product_id. For an upload: multipart with "file" (and the same fields). */
    public static function addVideo(): array
    {
        Auth::need('website.manage');
        $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        if (!$_FILES && $len > 1048576 && ($pm = self::iniBytes('post_max_size')) && $len > $pm)
            Http::fail(422, 'This video is larger than the server allows (' . ini_get('post_max_size') . '). Shorten it, or put it on YouTube and paste the link.');
        $b = $_FILES ? $_POST : Http::body();
        $kind = (string) ($b['kind'] ?? '');
        if (!in_array($kind, ['upload', 'instagram', 'youtube'], true)) Http::fail(422, 'Choose: upload a video, an Instagram link or a YouTube link');
        $row = self::videoInput($b, $kind, true);
        $row['kind'] = $kind;
        if ($kind === 'upload') $row += self::storeVideo();
        $row += ['is_live' => 1, 'sort' => (int) Db::val('SELECT COALESCE(MAX(sort), 0) FROM site_videos') + 1, 'created_by' => Auth::id()];
        $id = Db::insert('site_videos', $row);
        self::markVideosOwn();
        Audit::log('website', $id, 'create', 'Website video added (' . self::PLACES[$row['placement']] . '): ' . ($row['title'] ?: $kind));
        return self::videos();
    }

    /** Any of: title, placement, url, poster_id, product_id, is_live. */
    public static function updateVideo(int $id): array
    {
        Auth::need('website.manage');
        $v = Db::one('SELECT * FROM site_videos WHERE id = ?', [$id]) ?? Http::fail(404, 'Video not found');
        $b = Http::body();
        $row = self::videoInput($b, (string) $v['kind'], false);
        if (array_key_exists('is_live', $b)) $row['is_live'] = $b['is_live'] ? 1 : 0;
        if ($row) Db::update('site_videos', $row, 'id = ?', [$id]);
        if (array_key_exists('poster_id', $row) && $v['poster_id'] && (int) $v['poster_id'] !== (int) $row['poster_id']) self::dropImageIfUnused((int) $v['poster_id']);
        Audit::log('website', $id, 'update', 'Website video ' . ($v['title'] ?: '#' . $id) . (isset($row['is_live']) ? ($row['is_live'] ? ' shown' : ' hidden') : ' updated'));
        return self::videos();
    }

    public static function deleteVideo(int $id): array
    {
        Auth::need('website.manage');
        $v = Db::one('SELECT * FROM site_videos WHERE id = ?', [$id]) ?? Http::fail(404, 'Video not found');
        Db::q('DELETE FROM site_videos WHERE id = ?', [$id]);
        if ($v['file_path']) FileStore::delete((string) $v['file_path']);
        if ($v['poster_id']) self::dropImageIfUnused((int) $v['poster_id']);
        Audit::log('website', $id, 'delete', 'Website video deleted: ' . ($v['title'] ?: '#' . $id));
        return self::videos();
    }

    /** up | down: move within its place on the page. */
    public static function videoAction(int $id, string $action): array
    {
        Auth::need('website.manage');
        $v = Db::one('SELECT id, placement FROM site_videos WHERE id = ?', [$id]) ?? Http::fail(404, 'Video not found');
        if (!in_array($action, ['up', 'down'], true)) Http::fail(404, 'Unknown action');
        Db::tx(static function () use ($v, $action) {
            $ids = array_map('intval', Db::col('SELECT id FROM site_videos WHERE placement = ? ORDER BY sort, id', [$v['placement']]));
            $i = array_search((int) $v['id'], $ids, true);
            $j = $action === 'up' ? $i - 1 : $i + 1;
            if ($j < 0 || $j >= count($ids)) return;
            [$ids[$i], $ids[$j]] = [$ids[$j], $ids[$i]];
            foreach ($ids as $k => $vid) Db::q('UPDATE site_videos SET sort = ? WHERE id = ?', [$k + 1, $vid]);
        });
        return self::videos();
    }

    /** Copy the sample clips (and their cover photos) in as real, editable videos. */
    public static function importStarterVideos(): array
    {
        Auth::need('website.manage');
        $have = array_map('mb_strtolower', array_map('strval', Db::col('SELECT title FROM site_videos')));
        $prods = [];
        foreach (Db::all('SELECT id, name FROM site_products') as $p) $prods[mb_strtolower($p['name'])] = (int) $p['id'];
        $sort = (int) Db::val('SELECT COALESCE(MAX(sort), 0) FROM site_videos');
        $n = 0;
        foreach (Site::VIDEO_STARTER as [$where, $title, $file, $prod]) {
            $src = APP_ROOT . "/site/assets/video/$file.mp4";
            if (in_array(mb_strtolower($title), $have, true) || !is_file($src)) continue;
            $path = 'site/video/' . bin2hex(random_bytes(12)) . '.mp4';
            $tmp = tempnam(sys_get_temp_dir(), 'rcv');
            copy($src, $tmp);
            FileStore::put($path, $tmp, 'video/mp4');
            @unlink($tmp);
            $poster = null;
            if (is_file($jpg = APP_ROOT . "/site/assets/video/$file.jpg")) {
                $tmp = tempnam(sys_get_temp_dir(), 'rcp');
                copy($jpg, $tmp);
                $ppath = 'site/' . bin2hex(random_bytes(12)) . '.jpg';
                FileStore::put($ppath, $tmp, 'image/jpeg');
                @unlink($tmp);
                $dim = @getimagesize($jpg) ?: [null, null];
                $poster = Db::insert('site_images', ['file_path' => $ppath, 'mime' => 'image/jpeg', 'width' => $dim[0], 'height' => $dim[1],
                    'size_bytes' => (int) filesize($jpg), 'original_name' => "$file.jpg", 'created_by' => Auth::id()]);
            }
            Db::insert('site_videos', ['kind' => 'upload', 'placement' => $where, 'title' => $title, 'file_path' => $path, 'mime' => 'video/mp4',
                'size_bytes' => (int) filesize($src), 'poster_id' => $poster, 'product_id' => $prods[mb_strtolower($prod)] ?? null,
                'is_live' => 1, 'sort' => ++$sort, 'created_by' => Auth::id()]);
            $n++;
        }
        self::markVideosOwn();
        if ($n) Audit::log('website', null, 'create', "Added $n sample videos to the website");
        return self::videos();
    }

    private static function videoInput(array $b, string $kind, bool $creating): array
    {
        $row = [];
        if ($creating || array_key_exists('placement', $b)) {
            $p = (string) ($b['placement'] ?? 'reel');
            if (!isset(self::PLACES[$p])) Http::fail(422, 'Choose where the video shows');
            if ($p === 'hero' && $kind !== 'upload') Http::fail(422, 'The top of the page can only play a video file you upload. Put Instagram and YouTube videos in Reels or Full-length.', ['fields' => ['placement']]);
            $row['placement'] = $p;
        }
        if ($creating || array_key_exists('title', $b)) $row['title'] = mb_substr(trim((string) ($b['title'] ?? '')), 0, 150) ?: null;
        if ($kind !== 'upload' && ($creating || array_key_exists('url', $b))) {
            $url = trim((string) ($b['url'] ?? ''));
            if ($kind === 'youtube' && !Site::youtubeId($url)) Http::fail(422, 'Please paste a YouTube link, e.g. https://www.youtube.com/watch?v=… or https://youtu.be/…', ['fields' => ['url']]);
            if ($kind === 'instagram' && !Site::instagramCode($url)) Http::fail(422, 'Please paste the link of an Instagram reel or post, e.g. https://www.instagram.com/reel/…', ['fields' => ['url']]);
            $row['url'] = mb_substr($url, 0, 500);
        }
        if (array_key_exists('poster_id', $b)) {
            $pid = (int) $b['poster_id'];
            $row['poster_id'] = $pid && Db::val('SELECT id FROM site_images WHERE id = ?', [$pid]) ? $pid : null;
        }
        if (array_key_exists('product_id', $b)) {
            $pid = (int) $b['product_id'];
            $row['product_id'] = $pid && Db::val('SELECT id FROM site_products WHERE id = ?', [$pid]) ? $pid : null;
        }
        return $row;
    }

    /** The uploaded video file ("file"): checked, then saved. */
    private static function storeVideo(): array
    {
        $f = $_FILES['file'] ?? null;
        $err = $f['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) Http::fail(422, 'This video is larger than the server allows (' . ini_get('upload_max_filesize') . '). Shorten it, or put it on YouTube and paste the link.');
        if ($err !== UPLOAD_ERR_OK) Http::fail(422, 'Please choose a video file to upload');
        $max = (int) Env::get('VIDEO_MAX_MB', '100') * 1048576;
        if ($f['size'] > $max) Http::fail(422, 'Video is too large (max ' . Env::get('VIDEO_MAX_MB', '100') . ' MB). For long videos, use a YouTube link.');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
        if ($mime === 'application/octet-stream' && preg_match('/\.(mp4|m4v|mov)$/i', (string) $f['name'])) $mime = 'video/mp4';
        if (!isset(self::VIDEO_TYPES[$mime])) Http::fail(422, 'Only MP4, MOV or WEBM videos');
        $path = 'site/video/' . bin2hex(random_bytes(12)) . '.' . self::VIDEO_TYPES[$mime];
        FileStore::put($path, $f['tmp_name'], $mime);
        return ['file_path' => $path, 'mime' => $mime, 'size_bytes' => (int) $f['size']];
    }

    /** After the first own video (or the samples copied in), the sample clips stop showing. */
    private static function markVideosOwn(): void
    {
        Db::upsert('site_settings', ['skey' => 'videos_own', 'value' => '1', 'updated_by' => Auth::id()], ['skey'], ['value', 'updated_by']);
    }

    private static function iniBytes(string $key): int
    {
        $v = trim((string) ini_get($key));
        if ($v === '' || $v === '0' || $v === '-1') return 0;
        $n = (int) $v;
        return match (strtolower(substr($v, -1))) { 'g' => $n * 1073741824, 'm' => $n * 1048576, 'k' => $n * 1024, default => $n };
    }

    private static function productRows(): array
    {
        $rows = Db::all('SELECT p.*, c.name AS category, s.name AS sub FROM site_products p
                           LEFT JOIN site_categories c ON c.id = p.category_id LEFT JOIN site_categories s ON s.id = p.sub_id
                          ORDER BY p.sort, p.id DESC');
        return array_map(static fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'category_id' => $r['category_id'] ? (int) $r['category_id'] : null,
            'sub_id' => $r['sub_id'] ? (int) $r['sub_id'] : null, 'category' => $r['category'], 'sub' => $r['sub'], 'occasion' => $r['occasion'],
            'price' => (float) $r['price'], 'was_price' => $r['was_price'] !== null ? (float) $r['was_price'] : null, 'badge' => $r['badge'],
            'description' => $r['description'], 'photos' => self::ids($r['photos']), 'is_live' => (int) $r['is_live'], 'sort' => (int) $r['sort']], $rows);
    }

    /** Checked fields from the form; $creating requires the name. */
    private static function productInput(array $b, bool $creating): array
    {
        $row = [];
        if ($creating || array_key_exists('name', $b)) {
            $n = trim(preg_replace('/\s+/u', ' ', (string) ($b['name'] ?? '')));
            if ($n === '') Http::fail(422, 'Please enter the product name', ['fields' => ['name']]);
            $row['name'] = mb_substr($n, 0, 150);
        }
        if (array_key_exists('category_id', $b) || array_key_exists('sub_id', $b)) {
            $cat = (int) ($b['category_id'] ?? 0) ?: null;
            $sub = (int) ($b['sub_id'] ?? 0) ?: null;
            if ($cat && !Db::val('SELECT id FROM site_categories WHERE id = ? AND parent_id IS NULL', [$cat])) Http::fail(422, 'Choose a main category', ['fields' => ['category_id']]);
            if ($sub && (!$cat || !Db::val('SELECT id FROM site_categories WHERE id = ? AND parent_id = ?', [$sub, $cat]))) Http::fail(422, 'That subcategory is not under the chosen category', ['fields' => ['sub_id']]);
            $row['category_id'] = $cat; $row['sub_id'] = $sub;
        }
        if (array_key_exists('occasion', $b)) {
            $o = (string) ($b['occasion'] ?? '');
            $row['occasion'] = isset(Site::COLLECTIONS[$o]) ? $o : null;
        }
        foreach (['price', 'was_price'] as $k) {
            if (!array_key_exists($k, $b) && !($creating && $k === 'price')) continue;
            $v = trim(str_replace([',', '₹', ' '], '', (string) ($b[$k] ?? '')));
            if ($v !== '' && (!is_numeric($v) || (float) $v < 0 || (float) $v > 99999999)) Http::fail(422, 'Please enter the price in rupees, e.g. 4850', ['fields' => [$k]]);
            $row[$k] = $k === 'price' ? round((float) $v, 2) : ($v === '' || (float) $v <= 0 ? null : round((float) $v, 2));
        }
        if (array_key_exists('badge', $b)) { $x = trim((string) $b['badge']); $row['badge'] = $x === '' ? null : mb_substr($x, 0, 30); }
        if (array_key_exists('description', $b)) { $x = trim((string) $b['description']); $row['description'] = $x === '' ? null : mb_substr($x, 0, 2000); }
        if ($creating || array_key_exists('photos', $b)) {
            $ids = array_values(array_unique(array_filter(array_map('intval', is_array($b['photos'] ?? null) ? $b['photos'] : []))));
            if ($ids) {
                $ok = array_map('intval', Db::col('SELECT id FROM site_images WHERE id IN (' . implode(',', $ids) . ')'));
                $ids = array_values(array_filter($ids, static fn($i) => in_array($i, $ok, true)));
            }
            $row['photos'] = json_encode(array_slice($ids, 0, 12));
        }
        $price = $row['price'] ?? null; $was = $row['was_price'] ?? null;
        if ($price !== null && $was !== null && $was <= $price) Http::fail(422, 'The original (before sale) price must be more than the price', ['fields' => ['was_price']]);
        return $row;
    }

    /** site_images ids in a product's photo list. */
    private static function ids(mixed $json): array
    {
        $v = is_string($json) ? json_decode($json, true) : $json;
        return is_array($v) ? array_values(array_filter(array_map('intval', $v))) : [];
    }

    private static function rupees(float $n): string { return '₹' . number_format($n, $n == floor($n) ? 0 : 2); }

    // ---- enquiries

    public static function enquiries(): array
    {
        Auth::need('website.manage');
        return Db::all("SELECT e.id, e.name, e.phone, e.email, e.collection, e.needed_by, e.message, e.status, e.created_at, e.lead_id,
                               l.lead_no, l.status AS lead_status, pc.name AS category
                          FROM site_enquiries e LEFT JOIN leads l ON l.id = e.lead_id LEFT JOIN product_categories pc ON pc.id = e.category_id
                         ORDER BY e.id DESC LIMIT 300");
    }

    public static function markEnquiry(int $id): array
    {
        Auth::need('website.manage');
        $st = (Http::body()['status'] ?? 'seen') === 'new' ? 'new' : 'seen';
        Db::update('site_enquiries', ['status' => $st], 'id = ?', [$id]);
        return ['ok' => true];
    }

    // ================================================================== helpers

    /** The API's own address (works at /api and in a folder such as /crm/api). */
    public static function apiBase(): string
    {
        $env = rtrim((string) Env::get('SITE_API_BASE', ''), '/');
        if ($env !== '') return $env;
        $doc = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? '')) ?: '';
        $app = realpath(APP_ROOT) ?: APP_ROOT;
        if ($doc !== '' && str_starts_with(str_replace('\\', '/', $app), str_replace('\\', '/', $doc))) {
            return rtrim(str_replace('\\', '/', substr($app, strlen($doc))), '/') . '/api';
        }
        return '/api';
    }

    private static function galleryInput(array $b, ?int $leadId, bool $creating): array
    {
        $row = [];
        if ($creating || array_key_exists('title', $b)) {
            $row['title'] = mb_substr(trim((string) ($b['title'] ?? '')), 0, 150);
            if ($row['title'] === '') Http::fail(422, 'Please give it a title', ['fields' => ['title']]);
        }
        if ($creating || array_key_exists('description', $b)) $row['description'] = mb_substr(trim((string) ($b['description'] ?? '')), 0, 1500) ?: null;
        if ($creating || array_key_exists('collection', $b)) $row['collection'] = ($b['collection'] ?? '') === 'kids' ? 'kids' : 'adult';
        if ($creating || array_key_exists('category', $b)) $row['category'] = mb_substr(trim((string) ($b['category'] ?? '')), 0, 80) ?: null;
        if ($creating || array_key_exists('photos', $b)) {
            $tokens = Site::tokens($b['photos'] ?? []);
            // a lead's photos may only come from that lead; website pictures must exist
            $ok = [];
            foreach ($tokens as $t) {
                $n = (int) substr($t, 1);
                if ($t[0] === 'a') { if ($leadId && Db::val("SELECT id FROM lead_attachments WHERE id = ? AND lead_id = ? AND mime LIKE 'image/%'", [$n, $leadId])) $ok[] = $t; }
                elseif (Db::val('SELECT id FROM site_images WHERE id = ?', [$n])) $ok[] = $t;
            }
            if (!$ok) Http::fail(422, 'Please choose at least one photo', ['fields' => ['photos']]);
            $row['photos'] = json_encode(array_slice($ok, 0, 12));
        }
        return $row;
    }

    private static function galleryRows(): array
    {
        $rows = Db::all('SELECT g.id, g.lead_id, g.title, g.description, g.collection, g.category, g.photos, g.is_live, g.sort, g.approved_at, l.lead_no
                           FROM site_gallery g LEFT JOIN leads l ON l.id = g.lead_id ORDER BY g.sort, g.id DESC');
        foreach ($rows as &$r) { $r['photos'] = Site::tokens($r['photos']); $r['is_live'] = (int) $r['is_live']; }
        $leads = array_values(array_filter(array_map(fn($r) => $r['lead_id'] ? ['id' => (int) $r['lead_id']] : null, $rows)));
        $withPh = $leads ? array_column(self::withPhotos($leads), 'photos', 'id') : [];
        foreach ($rows as &$r) $r['lead_photos'] = $r['lead_id'] ? ($withPh[(int) $r['lead_id']] ?? []) : [];
        return $rows;
    }

    /** Adds each lead's image attachments: [{id, kind, caption}] */
    private static function withPhotos(array $rows): array
    {
        if (!$rows) return [];
        $ids = implode(',', array_map(fn($r) => (int) $r['id'], $rows));
        $ph = [];
        foreach (Db::all("SELECT id, lead_id, kind, caption FROM lead_attachments WHERE lead_id IN ($ids) AND mime LIKE 'image/%' ORDER BY (kind = 'finished') DESC, id") as $a) {
            $ph[(int) $a['lead_id']][] = ['id' => (int) $a['id'], 'kind' => $a['kind'], 'caption' => $a['caption']];
        }
        foreach ($rows as &$r) $r['photos'] = $ph[(int) $r['id']] ?? [];
        return $rows;
    }

    private static function storeUpload(): int
    {
        $f = $_FILES['file'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) Http::fail(422, 'Please choose a photo to upload');
        $max = (int) Env::get('UPLOAD_MAX_MB', '8') * 1024 * 1024;
        if ($f['size'] > $max) Http::fail(422, 'Photo is too large (max ' . Env::get('UPLOAD_MAX_MB', '8') . ' MB)');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
        if (!isset(self::IMG_TYPES[$mime])) Http::fail(422, 'Only JPG, PNG or WEBP photos');
        $dim = @getimagesize($f['tmp_name']) ?: [null, null];
        $path = 'site/' . bin2hex(random_bytes(12)) . '.' . self::IMG_TYPES[$mime];
        FileStore::put($path, $f['tmp_name'], $mime);
        return Db::insert('site_images', ['file_path' => $path, 'mime' => $mime, 'width' => $dim[0], 'height' => $dim[1], 'size_bytes' => (int) $f['size'],
            'original_name' => mb_substr(basename((string) $f['name']), 0, 255), 'created_by' => Auth::id()]);
    }

    private static function setSlot(string $slot, int $imageId): void
    {
        if (!isset(Site::SLOTS[$slot])) Http::fail(422, 'Unknown picture place');
        $old = Db::val('SELECT value FROM site_settings WHERE skey = ?', ["img_$slot"]);
        Db::upsert('site_settings', ['skey' => "img_$slot", 'value' => (string) $imageId, 'updated_by' => Auth::id()], ['skey'], ['value', 'updated_by']);
        if ($old && (int) $old !== $imageId) self::dropImageIfUnused((int) $old);
        Audit::log('website', null, 'update', 'Website picture changed: ' . Site::SLOTS[$slot][0]);
    }

    /** Delete a website picture that no slot and no gallery item uses any more. */
    private static function dropImageIfUnused(int $id): void
    {
        if (Db::val("SELECT skey FROM site_settings WHERE skey LIKE 'img_%' AND value = ?", [(string) $id])) return;
        if (Db::val('SELECT id FROM site_categories WHERE image_id = ?', [$id])) return;
        try { if (Db::val('SELECT id FROM site_videos WHERE poster_id = ?', [$id])) return; } catch (PDOException) { /* table not there yet */ }
        try { foreach (Db::col('SELECT photos FROM site_products') as $p) if (in_array($id, self::ids($p), true)) return; } catch (PDOException) { /* table not there yet */ }
        foreach (Db::col('SELECT photos FROM site_gallery') as $p) if (in_array("s$id", Site::tokens($p), true)) return;
        $path = Db::val('SELECT file_path FROM site_images WHERE id = ?', [$id]);
        if (!$path) return;
        Db::q('DELETE FROM site_images WHERE id = ?', [$id]);
        FileStore::delete((string) $path);
    }
}
