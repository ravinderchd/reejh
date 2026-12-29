<?php
declare(strict_types=1);

/**
 * The public website: its texts (site_settings), its pictures (site_images, one per slot) and
 * the creations gallery (site_gallery, approved by the Owner). Nothing here shows customer names.
 */
final class Site
{
    /** Picture slots: key => [label, where it shows, shape hint]. Keys are letters and _ only (they appear in addresses). */
    public const SLOTS = [
        'hero_main'     => ['Main photo', 'Top of the page, large', 'Tall (portrait) photo works best'],
        'hero_side'     => ['Second photo', 'Top of the page, small photo over the corner', 'Portrait or square'],
        'hero_round'    => ['Round detail', 'Top of the page, the round close-up', 'Square close-up (lace, embroidery)'],
        'col_bridal'    => ['Bridal card', 'Collections: Bridal', 'Tall (portrait) photo'],
        'col_women'     => ['Women card', 'Collections: Women', 'Tall (portrait) photo'],
        'col_kids'      => ['Kids card', 'Collections: Kids', 'Tall (portrait) photo'],
        'studio'        => ['Studio photo', 'How it is made, next to the steps', 'Wide (landscape) photo of the work'],
        'detail_fabric' => ['Detail: fabric', 'The three details row, first', 'Square close-up'],
        'detail_hand'   => ['Detail: hand work', 'The three details row, second', 'Square close-up'],
        'detail_finish' => ['Detail: finishing', 'The three details row, third', 'Square close-up'],
        'about'         => ['About photo', 'About the boutique', 'Portrait photo of the studio or the owner'],
    ];

    /** Starting creations (free Pexels photos in site/assets/img/works/), shown only while the gallery is empty. */
    public const STARTER = [
        ['Maroon zardozi bridal lehenga', 'Raw silk with zardozi and sequin work, paired with a heavy border dupatta.', 'Lehenga', 'adult', ['maroon-lehenga']],
        ['Classic red bridal set', 'Hand-embroidered red bridal lehenga with a gold dupatta.', 'Lehenga', 'adult', ['red-bridal-1', 'red-bridal-2']],
        ['Little festive pavadai', 'Silk brocade skirt and puff-sleeve blouse for a little one.', 'Lehenga', 'kids', ['kids-pavadai']],
        ['Ivory mirror-work lehenga', 'Ivory georgette with scattered mirror work and a scalloped net dupatta.', 'Lehenga', 'adult', ['ivory-lehenga']],
        ['Mirror-work choli for kids', 'Bright kutch-work choli with a matching dupatta.', 'Choli', 'kids', ['kids-choli']],
        ['Pastel layered lehenga', 'Blush and teal layered lehenga with gota detailing.', 'Lehenga', 'adult', ['pastel-lehenga']],
        ['Checked party frock', 'Cotton checks with a gold tissue skirt, light for summer functions.', 'Frock', 'kids', ['kids-frock']],
    ];

    /** Stand-in products (site/assets/img/shop/), shown until products are added in the CRM:
     *  [name, main category, subcategory, collection, price ₹, was ₹ (0 = no sale), badge, description, photo] */
    public const SHOP_STARTER = [
        ['Maroon Bridal Lehenga', 'Suits', 'Lehenga', 'bridal', 38000, 0, 'New', 'Raw silk lehenga with zardozi border and a heavy net dupatta.', 'maroon-bridal-lehenga'],
        ['Bandhani Anarkali Suit', 'Suits', 'Anarkali', 'festive', 4850, 0, '', 'Red flared anarkali with a hand-tied bandhani dupatta.', 'bandhani-anarkali'],
        ['Rani Pink Suit Set', 'Suits', 'Suit sets', 'wedding', 5200, 5900, '', 'Straight-cut rani pink suit with a sheer sequinned dupatta.', 'rani-pink-suit'],
        ['Phulkari Punjabi Jutti', 'Jutti', 'Punjabi Jutti', 'festive', 1450, 0, 'Bestseller', 'Hand-embroidered leather jutti with colourful thread work.', 'phulkari-jutti'],
        ['Kundan Bridal Jewellery Set', 'Accessories', 'Jewellery', 'bridal', 7800, 0, '', 'Necklace, earrings, maang tikka and bangles in antique gold finish.', 'kundan-set'],
        ['Powder Blue Organza Suit', 'Suits', 'Suit sets', 'summer', 4400, 0, '', 'Light cotton suit with a floaty organza dupatta.', 'blue-organza-suit'],
        ['Peach Mirror-work Jutti', 'Jutti', 'Bridal Jutti', 'wedding', 1650, 0, '', 'Soft peach jutti with mirror and bead embroidery.', 'peach-jutti'],
        ['Rajwadi Bangle Set', 'Accessories', 'Bangles', 'wedding', 2250, 2600, '', 'Stone-studded bangle set in gold and ivory, for both hands.', 'rajwadi-bangles'],
        ['Emerald Velvet Suit', 'Suits', 'Suit sets', 'winter', 6500, 0, 'New', 'Deep green velvet kurta with a bright bandhani dupatta.', 'emerald-velvet-suit'],
        ['Coral Sequin Mojari', 'Jutti', 'Mojari', 'summer', 1550, 0, '', 'Coral mojari with sequin and mirror detail.', 'coral-mojari'],
        ['Velvet Chooda Bangles', 'Accessories', 'Bangles', 'bridal', 1850, 0, '', 'Red velvet bangles with kundan flowers.', 'velvet-chooda'],
        ['Ivory Gota Lehenga', 'Suits', 'Lehenga', 'wedding', 24500, 0, '', 'Ivory georgette lehenga with gota and mirror work.', 'ivory-gota-lehenga'],
        ['Mustard Angrakha Co-ord', 'Suits', 'Co-ord sets', 'summer', 2950, 0, '', 'Printed angrakha top with lace trims and palazzos.', 'mustard-coord'],
        ['Gold Tilla Jutti', 'Jutti', 'Bridal Jutti', 'wedding', 1890, 0, '', 'Metallic gold jutti with tilla embroidery.', 'gold-tilla-jutti'],
        ['Festive Bangle Stack', 'Accessories', 'Bangles', 'festive', 1250, 0, '', 'Mix-and-match bangle stack in purple, gold and maroon.', 'bangle-stack'],
        ['Floral Dupatta Suit', 'Suits', 'Suit sets', 'summer', 3950, 4500, '', 'Red suit with a navy floral printed dupatta.', 'floral-dupatta-suit'],
    ];

    /** Occasions: key => [name, short line, starting photo] */
    public const COLLECTIONS = [
        'bridal'  => ['Bridal', 'For your big day', 'col-bridal'],
        'wedding' => ['Wedding', 'Guests & family', 'col-wedding'],
        'festive' => ['Festive', 'Teej, Diwali, Eid', 'col-festive'],
        'summer'  => ['Summer', 'Light & breezy', 'col-summer'],
        'winter'  => ['Winter', 'Velvet & warm silks', 'col-winter'],
    ];

    /** Sample videos (free Pexels clips in site/assets/video/), shown until the Owner adds her own in the CRM:
     *  [placement hero|reel|film, title, file (mp4 + jpg poster), sample product it links to ('' = none)] */
    public const VIDEO_STARTER = [
        ['hero', 'Inside the boutique', 'hero-boutique', ''],
        ['reel', 'A walk through the boutique', 'reel-boutique', ''],
        ['reel', 'Powder blue printed suit', 'reel-blue-suit', 'Powder Blue Organza Suit'],
        ['reel', 'Bridal look, head to toe', 'reel-bridal', 'Kundan Bridal Jewellery Set'],
        ['reel', 'Charcoal embroidered suit', 'reel-black-suit', ''],
        ['reel', 'Rust lehenga twirl', 'reel-rust-lehenga', 'Maroon Bridal Lehenga'],
        ['reel', 'Beige tissue suit with dupatta', 'reel-beige-suit', 'Floral Dupatta Suit'],
        ['film', 'Haldi morning: a celebration in colour', 'film-haldi', ''],
    ];

    /** Used until the site_categories table exists (migration 2026-12-28-site-categories not run yet). */
    private const DEFAULT_CATS = [
        'Suits' => ['Suit sets', 'Anarkali', 'Sharara & Gharara', 'Lehenga', 'Co-ord sets'],
        'Jutti' => ['Punjabi Jutti', 'Bridal Jutti', 'Mojari'],
        'Accessories' => ['Jewellery', 'Bangles', 'Dupattas', 'Potli bags'],
    ];

    /** Starting photo of a main category tile, by its name (lower case). */
    private const CAT_PHOTO = ['suits' => 'floral-dupatta-suit', 'jutti' => 'peach-jutti', 'juttis' => 'peach-jutti', 'shoes' => 'peach-jutti', 'accessories' => 'kundan-set'];

    /** Text settings with their defaults (used until the Owner saves her own). */
    public const TEXT = [
        // top strip & brand
        'site_name'        => 'Reejh Closet',
        'tagline'          => 'Bespoke ethnic wear',
        'announcement'     => 'Order easily on WhatsApp or Instagram · Delivery across India',
        // hero
        'hero_kicker'      => 'New · Wedding season',
        'hero_title'       => 'Dressed for every celebration',
        'hero_text'        => 'Suits, juttis, jewellery and bangles, chosen and made with love. See something you like? Send us a message and we will take it from there.',
        'hero_cta'         => 'Shop the collection',
        'hero_badge'       => 'Made to measure · Hand finished ·',
        'ribbon'           => 'Bridal lehengas, Party wear, Suits & anarkalis, Kids outfits, Custom dyeing, Hand embroidery',
        // shop
        'cats_title'       => 'Shop by category',
        'coll_title'       => 'Something for every occasion',
        'shop_title'       => 'Shop the latest',
        'shop_text'        => 'Prices are in Indian Rupees. Tap “Order” to send us the design on WhatsApp. We will confirm your size, colour and delivery.',
        'how_title'        => 'Simple as sending a message',
        'how_text'         => 'No sign-up, no cart. Most of our customers order this way.',
        'how1_title' => 'Pick your favourite',   'how1_text' => 'Browse suits, juttis and accessories and tap “Order” on the one you love.',
        'how2_title' => 'Chat with us',          'how2_text' => 'WhatsApp or Instagram opens with the design and price already written in. Tell us your size and colour.',
        'how3_title' => 'We confirm & deliver',  'how3_text' => 'We confirm the details and the payment with you directly, then pack and ship your order.',
        'insta_title'      => 'Follow us on Instagram',
        'reels_cap'        => 'Watch & shop',
        'reels_title'      => 'See the outfits move',
        'reels_text'       => 'Short videos from our boutique and our Instagram. Tap one to watch it with sound.',
        'film_cap'         => 'Our story',
        'film_title'       => 'A closer look at our craft',
        'film_text'        => 'From choosing the fabric to the final fitting: see how a Reejh Closet outfit comes together.',
        // collections (earlier design)
        'col_title'        => 'Collections',
        'col_text'         => 'Every outfit is made for one person. Choose where to begin.',
        'col_bridal_title' => 'Bridal',          'col_bridal_text' => 'Lehengas and bridal sets, made for your day.',
        'col_women_title'  => 'Women',           'col_women_text'  => 'Suits, anarkalis, shararas and co-ords.',
        'col_kids_title'   => 'Kids',            'col_kids_text'   => 'Little outfits for big celebrations.',
        // creations
        'gallery_title'    => 'Recent creations',
        'gallery_text'     => 'Finished pieces from our studio. Tap any outfit to see it closer, then ask us for something like it.',
        // studio
        'studio_kicker'    => 'Our studio',
        'studio_title'     => 'How your outfit is made',
        'step1_title' => 'Consult',       'step1_text' => 'Share your occasion, colours and ideas. We sketch options and suggest fabrics.',
        'step2_title' => 'Measure',       'step2_text' => 'Detailed measurements, so the fit is right the first time.',
        'step3_title' => 'Craft',         'step3_text' => 'Dyeing, hand work and stitching by our own artisans.',
        'step4_title' => 'Fit & deliver', 'step4_text' => 'A final check of every detail, a trial, and it is yours.',
        // details
        'details_title'    => 'In the details',
        'detail_fabric_title' => 'Fabrics we love', 'detail_fabric_text' => 'Silks, georgettes, velvets and cottons, dyed to your shade.',
        'detail_hand_title'   => 'Hand work',       'detail_hand_text'   => 'Zardozi, gota, mirror and thread work done by hand.',
        'detail_finish_title' => 'Finishing',       'detail_finish_text' => 'Laces, latkans and linings chosen to match.',
        // about
        'about_kicker'     => 'About us',
        'about_title'      => 'A small studio with a big love for detail',
        'about_text'       => "Reejh Closet began with one idea: an outfit should feel like it was made for you, because it was.\n\nWe design, dye, embroider and stitch in-house, so every colour, every motif and every seam is chosen with you. Brides, mothers, little ones: we dress the whole celebration.",
        'about_sign'       => 'The Reejh Closet team',
        // enquiry & contact
        'enquiry_title'    => 'Tell us what you have in mind',
        'enquiry_text'     => 'Leave your details and our team will call you back, usually the same day.',
        'enquiry_on'       => '1',
        'enquiry_thanks'   => 'Thank you! We have your details and will call you soon.',
        'phone'            => '',
        'whatsapp'         => '',
        'email'            => '',
        'address'          => '',
        'hours'            => "Mon – Sat · 11 am – 8 pm\nSunday by appointment",
        'instagram'        => '',
        'facebook'         => '',
        'map_query'        => '',
        // search engines & footer
        'seo_title'        => 'Reejh Closet · Suits, juttis & accessories',
        'seo_description'  => 'Suits, lehengas, Punjabi juttis, jewellery and bangles for weddings and festivals. Order on WhatsApp or Instagram, delivery across India.',
        'footer_text'      => 'Suits, juttis, jewellery and bangles for every celebration. Order on WhatsApp or Instagram.',
        'footer_cta'       => 'Let’s create your outfit together',
    ];

    /** Texts merged over the defaults. */
    public static function texts(): array
    {
        $s = self::TEXT;
        foreach (Db::all('SELECT skey, value FROM site_settings') as $r) {
            if (array_key_exists($r['skey'], $s) && $r['value'] !== null) $s[$r['skey']] = (string) $r['value'];
        }
        return $s;
    }

    /** slot => site image id (only slots that have a picture). */
    public static function slotImages(): array
    {
        $out = [];
        foreach (Db::all("SELECT skey, value FROM site_settings WHERE skey LIKE 'img_%'") as $r) {
            $slot = substr($r['skey'], 4);
            if (isset(self::SLOTS[$slot]) && ctype_digit((string) $r['value'])) $out[$slot] = (int) $r['value'];
        }
        return $out;
    }

    /** The starting creations whose photos exist, as gallery items. */
    public static function starterItems(string $base): array
    {
        $root = substr($base, 0, -strlen('/api')) . '/site/assets/img/works/';
        $out = [];
        foreach (self::STARTER as $n => [$title, $desc, $cat, $col, $files]) {
            $photos = [];
            foreach ($files as $f) if (is_file(APP_ROOT . "/site/assets/img/works/$f.jpg")) $photos[] = $root . "$f.jpg";
            if ($photos) $out[] = ['id' => -1 - $n, 'title' => $title, 'description' => $desc, 'collection' => $col, 'category' => $cat, 'photos' => $photos];
        }
        return $out;
    }

    /** Starting photo for a place (site/assets/img/<slot>.jpg), or null. $base = API base address. */
    public static function defaultImage(string $slot, string $base): ?string
    {
        $f = APP_ROOT . "/site/assets/img/$slot.jpg";
        if (!isset(self::SLOTS[$slot]) || !is_file($f)) return null;
        return substr($base, 0, -strlen('/api')) . "/site/assets/img/$slot.jpg?v=" . substr(md5((string) filemtime($f)), 0, 6);
    }

    /** Gallery photos are "a12" (a lead's photo) or "s5" (a picture uploaded for the website). */
    public static function tokens(mixed $v): array
    {
        $list = is_array($v) ? $v : (json_decode((string) $v, true) ?: []);
        $out = [];
        foreach ($list as $t) if (is_string($t) && preg_match('/^[as]\d{1,10}$/', $t)) $out[] = $t;
        return array_values(array_unique($out));
    }

    /** Address of a gallery photo token, relative to the API base. */
    public static function tokenPath(string $t): string
    {
        return ($t[0] === 'a' ? '/public/photo/' : '/public/img/') . substr($t, 1);
    }

    /** Is this lead photo shown in a live gallery entry? (only those are public) */
    public static function attachmentIsPublic(int $attId): bool
    {
        foreach (Db::col('SELECT photos FROM site_gallery WHERE is_live = 1') as $p) {
            if (in_array('a' . $attId, self::tokens($p), true)) return true;
        }
        return false;
    }

    /** Everything the public page needs. $base = API base address (e.g. /crm/api). */
    /** The shop: live categories (main → subs), products, occasions and hero slides. */
    public static function shopData(string $base): array
    {
        $root = substr($base, 0, -strlen('/api')) . '/site/assets/img/shop/';
        $pic = static fn(string $f) => is_file(APP_ROOT . "/site/assets/img/shop/$f.jpg") ? $root . "$f.jpg" : null;
        $cats = [];
        try { $tree = WebsiteController::categoryTree(true); }
        catch (Throwable) {                                         // before the migration: the starting categories
            $tree = []; $i = 0;
            foreach (self::DEFAULT_CATS as $main => $subs) $tree[] = ['id' => --$i, 'name' => $main, 'description' => null, 'image_id' => null, 'subs' => array_map(static fn($s) => ['name' => $s], $subs)];
        }
        foreach ($tree as $m) {
            $key = mb_strtolower($m['name']);
            $cats[] = ['id' => $m['id'], 'key' => $key, 'name' => $m['name'], 'line' => (string) ($m['description'] ?? ''),
                'img' => $m['image_id'] ? $base . '/public/img/' . $m['image_id'] : null,
                'subs' => array_map(static fn($s) => $s['name'], $m['subs'])];
        }
        $byKey = array_column($cats, null, 'key');
        $byId = array_column($cats, null, 'id');
        $products = [];
        // real products from the CRM (Website → Products); the samples below show only while there are none
        try { $rows = Db::all('SELECT p.*, s.name AS sub FROM site_products p LEFT JOIN site_categories s ON s.id = p.sub_id WHERE p.is_live = 1 ORDER BY p.sort, p.id DESC'); }
        catch (Throwable) { $rows = []; }
        foreach ($rows as $r) {
            $cid = $r['category_id'] ? (int) $r['category_id'] : null;
            if ($cid && !isset($byId[$cid])) continue;                                   // its category is hidden
            $imgs = [];
            foreach (json_decode((string) $r['photos'], true) ?: [] as $i) $imgs[] = $base . '/public/img/' . (int) $i;
            if (!$imgs) continue;
            $products[] = ['id' => (int) $r['id'], 'n' => $r['name'], 'm' => $cid ? $byId[$cid]['key'] : '', 'sub' => (string) ($r['sub'] ?? ''), 'c' => (string) ($r['occasion'] ?? ''),
                'p' => (float) $r['price'], 'was' => $r['was_price'] !== null ? (float) $r['was_price'] : null, 'b' => (string) ($r['badge'] ?? ''),
                'd' => (string) ($r['description'] ?? ''), 'img' => $imgs[0], 'imgs' => $imgs];
        }
        if (!$rows) foreach (self::SHOP_STARTER as [$name, $main, $sub, $col, $price, $was, $badge, $desc, $file]) {
            $k = mb_strtolower($main);
            if (!isset($byKey[$k]) || !($img = $pic($file))) continue;               // main category removed or hidden
            $products[] = ['n' => $name, 'm' => $k, 'sub' => $sub, 'c' => $col, 'p' => $price, 'was' => $was ?: null, 'b' => $badge, 'd' => $desc, 'img' => $img, 'imgs' => [$img]];
        }
        foreach ($cats as &$c) {
            $c['count'] = count(array_filter($products, static fn($p) => $p['m'] === $c['key']));
            $c['img'] ??= isset(self::CAT_PHOTO[$c['key']]) ? $pic(self::CAT_PHOTO[$c['key']]) : null;
            if (!$c['img']) foreach ($products as $p) if ($p['m'] === $c['key']) { $c['img'] = $p['img']; break; }
        }
        unset($c);
        $colls = [];
        foreach (self::COLLECTIONS as $k => [$label, $line, $file]) $colls[] = ['key' => $k, 'name' => $label, 'line' => $line, 'img' => $pic($file)];
        // hero: the Owner's main photo first (if any), then the newest products
        $slides = [];
        $own = self::slotImages()['hero_main'] ?? null;
        if ($own) $slides[] = ['img' => $base . '/public/img/' . $own, 'n' => '', 'sub' => '', 'p' => null];
        if (!$rows) foreach (['maroon bridal lehenga', 'bandhani anarkali suit', 'phulkari punjabi jutti', 'rajwadi bangle set'] as $want)
            foreach ($products as $p) if (mb_strtolower($p['n']) === $want) $slides[] = ['img' => $p['img'], 'n' => $p['n'], 'sub' => $p['sub'], 'p' => $p['p']];
        if (count($slides) < 2) foreach (array_slice($products, 0, 4) as $p) $slides[] = ['img' => $p['img'], 'n' => $p['n'], 'sub' => $p['sub'], 'p' => $p['p']];
        if (!$slides && ($j = $pic('jutti-row'))) $slides[] = ['img' => $j, 'n' => '', 'sub' => '', 'p' => null];
        $videos = self::videoData($base, $products);
        // hero: uploaded videos play first, then the photos change as before
        $slides = array_merge(array_map(static fn($v) => ['img' => $v['poster'], 'video' => $v['src'], 'n' => '', 'sub' => '', 'p' => null], $videos['hero']), $slides);
        return ['cats' => $cats, 'products' => $products, 'collections' => $colls, 'slides' => $slides, 'logo' => $pic('logo'),
            'reels' => $videos['reels'], 'films' => $videos['films']];
    }

    /** YouTube video id from any YouTube link (watch, youtu.be, shorts, embed, live), or null. */
    public static function youtubeId(string $url): ?string
    {
        return preg_match('#(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:.*&)?v=|shorts/|embed/|live/|v/)|youtu\.be/)([A-Za-z0-9_-]{11})#', $url, $m) ? $m[1] : null;
    }

    /** [type, code] of an Instagram post / reel link, or null. */
    public static function instagramCode(string $url): ?array
    {
        if (!preg_match('#instagram\.com/(?:[A-Za-z0-9._]+/)?(p|reels?|tv)/([A-Za-z0-9_-]{5,40})#', $url, $m)) return null;
        return [$m[1] === 'p' ? 'p' : ($m[1] === 'tv' ? 'tv' : 'reel'), $m[2]];
    }

    /** One video for the page: t title, k kind (file|instagram|youtube), src (file), poster, embed (player address), link, prod (index in $products). */
    private static function videoItem(string $kind, string $title, ?string $src, ?string $poster, ?string $url, ?int $prod): ?array
    {
        $v = ['t' => $title, 'k' => $kind === 'upload' ? 'file' : $kind, 'src' => $src, 'poster' => $poster, 'embed' => null, 'link' => $url, 'prod' => $prod];
        if ($kind === 'youtube') {
            if (!($id = self::youtubeId((string) $url))) return null;
            $v['embed'] = "https://www.youtube-nocookie.com/embed/$id?autoplay=1&rel=0&playsinline=1";
            $v['poster'] ??= "https://i.ytimg.com/vi/$id/hqdefault.jpg";
        } elseif ($kind === 'instagram') {
            if (!($c = self::instagramCode((string) $url))) return null;
            $v['embed'] = "https://www.instagram.com/{$c[0]}/{$c[1]}/embed/";
        } elseif (!$src) return null;
        return $v;
    }

    /** Videos from the CRM (Website → Videos); the free sample clips while the Owner has added none. */
    public static function videoData(string $base, array $products): array
    {
        $out = ['hero' => [], 'reels' => [], 'films' => []];
        $place = ['hero' => 'hero', 'reel' => 'reels', 'film' => 'films'];
        $prodAt = [];
        foreach ($products as $i => $p) { if (isset($p['id'])) $prodAt['#' . $p['id']] = $i; $prodAt[mb_strtolower($p['n'])] ??= $i; }
        try {
            $rows = Db::all('SELECT * FROM site_videos WHERE is_live = 1 ORDER BY sort, id');
            $own = $rows || Db::val("SELECT value FROM site_settings WHERE skey = 'videos_own'");
        } catch (Throwable) { $rows = []; $own = false; }                        // migration not run yet
        foreach ($rows as $r) {
            $kind = (string) $r['kind'];
            if ($r['placement'] === 'hero' && $kind !== 'upload') continue;      // the top of the page plays uploaded files only
            $v = self::videoItem($kind, (string) ($r['title'] ?? ''), $kind === 'upload' && $r['file_path'] ? $base . '/public/video/' . $r['id'] : null,
                $r['poster_id'] ? $base . '/public/img/' . $r['poster_id'] : null, $r['url'], $r['product_id'] ? ($prodAt['#' . $r['product_id']] ?? null) : null);
            if ($v && isset($place[$r['placement']])) $out[$place[$r['placement']]][] = $v;
        }
        if (!$own) {
            $root = substr($base, 0, -strlen('/api')) . '/site/assets/video/';
            foreach (self::VIDEO_STARTER as [$where, $title, $file, $prod]) {
                if (!is_file(APP_ROOT . "/site/assets/video/$file.mp4")) continue;
                $out[$place[$where]][] = self::videoItem('upload', $title, $root . "$file.mp4", is_file(APP_ROOT . "/site/assets/video/$file.jpg") ? $root . "$file.jpg" : null,
                    null, $prod !== '' ? ($prodAt[mb_strtolower($prod)] ?? null) : null);
            }
        }
        return $out;
    }

    public static function publicData(string $base): array
    {
        $images = [];
        foreach (self::slotImages() as $slot => $id) $images[$slot] = $base . '/public/img/' . $id;
        // places the Owner has not filled yet show the starting photo shipped with the site
        foreach (array_keys(self::SLOTS) as $slot) if (!isset($images[$slot]) && ($d = self::defaultImage($slot, $base))) $images[$slot] = $d;

        $rows = Db::all('SELECT id, title, description, collection, category, photos FROM site_gallery WHERE is_live = 1 ORDER BY sort, id DESC');
        // drop photos that no longer exist
        $attIds = $imgIds = [];
        foreach ($rows as $r) foreach (self::tokens($r['photos']) as $t) { if ($t[0] === 'a') $attIds[] = (int) substr($t, 1); else $imgIds[] = (int) substr($t, 1); }
        $okA = $attIds ? array_flip(array_map('intval', Db::col('SELECT id FROM lead_attachments WHERE id IN (' . implode(',', array_unique($attIds)) . ") AND mime LIKE 'image/%'"))) : [];
        $okS = $imgIds ? array_flip(array_map('intval', Db::col('SELECT id FROM site_images WHERE id IN (' . implode(',', array_unique($imgIds)) . ')'))) : [];
        $items = [];
        foreach ($rows as $r) {
            $photos = [];
            foreach (self::tokens($r['photos']) as $t) {
                $n = (int) substr($t, 1);
                if (($t[0] === 'a' && isset($okA[$n])) || ($t[0] === 's' && isset($okS[$n]))) $photos[] = $base . self::tokenPath($t);
            }
            if (!$photos) continue;
            $items[] = ['id' => (int) $r['id'], 'title' => (string) $r['title'], 'description' => (string) ($r['description'] ?? ''),
                'collection' => $r['collection'] === 'kids' ? 'kids' : 'adult', 'category' => (string) ($r['category'] ?? ''), 'photos' => $photos];
        }
        if (!$items) $items = self::starterItems($base);
        $cats = Db::all("SELECT pc.id, pc.name, c.code AS collection FROM product_categories pc JOIN collections c ON c.id = pc.collection_id
                          WHERE pc.is_active = 1 AND pc.deleted_at IS NULL ORDER BY c.sort, pc.sort, pc.name");
        return ['s' => self::texts(), 'items' => $items, 'categories' => $cats, 'images' => $images, 'shop' => self::shopData($base)];
    }
}
