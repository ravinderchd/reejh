<?php
declare(strict_types=1);

/**
 * The public website (reejhcloset.com/website): a simple shop. Customers browse, then order on WhatsApp or Instagram
 * (no cart, no payment on the site). site_render() is pure: it only turns $data into HTML, so it can be rendered for a preview.
 *
 * $data = [
 *   's'     => texts (Site::texts()),
 *   'items' => approved gallery items [title, photos => [url…]] (used for the Instagram-style photo grid),
 *   'shop'  => Site::shopData(): cats [key, name, line, img, subs, count], products [n, m, sub, c, p, was, b, d, img],
 *              collections [key, name, line, img], slides [img, video?, n, sub, p], logo,
 *              reels / films [t title, k file|instagram|youtube, src, poster, embed, link, prod (index in products)],
 * ]
 * $opt = ['css' => href or inline css, 'js' => src or inline js, 'inline' => bool, 'crm' => '/crm/', 'note' => preview note]
 */

function site_e(?string $s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** Headline with its last word in italics (last two words when the last one is short). */
function site_title(string $t): string
{
    $w = preg_split('/\s+/', trim($t));
    if (count($w) < 3) return site_e($t);
    $n = mb_strlen(end($w)) <= 3 ? 2 : 1;
    return site_e(implode(' ', array_slice($w, 0, -$n))) . ' <em>' . site_e(implode(' ', array_slice($w, -$n))) . '</em>';
}

function site_rs(int|float $n): string { return '₹' . preg_replace('/(\d)(?=(\d\d)+\d$)/', '$1,', (string) (int) round($n)); }

function site_render(array $data, array $opt): string
{
    $s = $data['s']; $shop = $data['shop']; $items = $data['items'] ?? [];
    $cats = $shop['cats']; $products = $shop['products']; $colls = $shop['collections']; $slides = $shop['slides'];
    $reels = $shop['reels'] ?? []; $films = $shop['films'] ?? [];
    $name = $s['site_name'] ?: 'Reejh Closet';
    $phone = trim((string) ($s['phone'] ?? ''));
    $wa = preg_replace('/\D+/', '', (string) (($s['whatsapp'] ?? '') ?: $phone));
    if ($wa !== '' && strlen($wa) === 10) $wa = '91' . $wa;
    $waLink = $wa !== '' ? 'https://wa.me/' . $wa . '?text=' . rawurlencode("Hello $name, I would like to order ") : '';
    $ig = trim((string) ($s['instagram'] ?? ''));
    $igHandle = $ig !== '' && preg_match('#instagram\.com/([A-Za-z0-9._]+)#', $ig, $m) ? '@' . $m[1] : ($ig !== '' ? 'Instagram' : '');
    $fb = trim((string) ($s['facebook'] ?? ''));
    $email = trim((string) ($s['email'] ?? ''));
    $tel = preg_replace('/[^\d+]/', '', $phone);
    $year = date('Y');
    $lazy = empty($opt['inline']) ? ' loading="lazy" decoding="async"' : '';
    $crm = $opt['crm'] ?? '/crm/';
    $orderHref = $waLink ?: ($ig ?: '#contact');      // where "Order" goes when there is no WhatsApp number
    $logo = $shop['logo'] ?? null;

    $icon = static fn(string $id) => '<svg aria-hidden="true"><use href="#i-' . $id . '"/></svg>';
    $ext = static fn(string $href) => str_starts_with($href, 'http') ? ' target="_blank" rel="noopener"' : '';

    // header menu: main categories, then occasions
    $menu = '';
    foreach ($cats as $c) $menu .= '<a href="#shop" data-tab="' . site_e($c['key']) . '">' . site_e($c['name']) . '</a>';
    $collMenu = '';
    foreach ($colls as $c) $collMenu .= '<a href="#shop" data-col="' . $c['key'] . '">' . site_e($c['name']) . '</a>';

    // category tiles + subcategory links
    $tiles = $subs = '';
    foreach ($cats as $c) {
        $tiles .= '<a class="cat" href="#shop" data-tab="' . site_e($c['key']) . '">'
            . ($c['img'] ? '<img src="' . site_e($c['img']) . '" alt=""' . $lazy . '>' : '<span class="nopic">' . site_e(mb_substr($c['name'], 0, 1)) . '</span>')
            . '<span class="t">' . ($c['count'] ? '<span class="cap">' . $c['count'] . ' design' . ($c['count'] === 1 ? '' : 's') . '</span>' : '')
            . '<h3>' . site_e($c['name']) . '</h3>' . ($c['line'] !== '' ? '<p>' . site_e($c['line']) . '</p>' : '') . '<i>Shop ' . site_e(mb_strtolower($c['name'])) . '</i></span></a>';
        foreach ($c['subs'] as $sub) $subs .= '<a href="#shop" data-tab="' . site_e($c['key']) . '" data-sub="' . site_e($sub) . '">' . site_e($sub) . '</a>';
    }
    $nCats = max(1, min(4, count($cats)));

    $collTiles = '';
    foreach ($colls as $c) {
        $collTiles .= '<button class="coll" type="button" data-col="' . $c['key'] . '"><span class="pic">' . ($c['img'] ? '<img src="' . site_e($c['img']) . '" alt=""' . $lazy . '>' : '') . '</span>'
            . '<h3>' . site_e($c['name']) . '</h3><small>' . site_e($c['line']) . '</small></button>';
    }

    $tabs = '<button class="on" data-v="all">All</button>';
    foreach ($cats as $c) $tabs .= '<button data-v="' . site_e($c['key']) . '">' . site_e($c['name']) . '</button>';
    $chips = '<button class="on" data-v="all">All occasions</button>';
    foreach ($colls as $c) $chips .= '<button data-v="' . $c['key'] . '">' . site_e($c['name']) . '</button>';

    // hero slides
    $sl = '';
    foreach ($slides as $i => $x) {
        $media = !empty($x['video'])        // a video plays through once, then the photos carry on (it loops when it is the only slide)
            ? '<video src="' . site_e($x['video']) . '"' . ($x['img'] ? ' poster="' . site_e($x['img']) . '"' : '') . ' muted playsinline' . ($i ? ' preload="none"' : ' autoplay preload="auto"') . (count($slides) === 1 ? ' loop' : '') . '></video>'
            : '<img src="' . site_e($x['img']) . '" alt=""' . ($i ? $lazy : '') . '>';
        $sl .= '<div class="sl' . ($i ? '' : ' on') . (!empty($x['video']) ? ' vid' : '') . '" data-n="' . site_e($x['n']) . '" data-s="' . site_e($x['sub']) . '" data-p="' . ($x['p'] ? site_e(site_rs($x['p'])) : '') . '">' . $media . '</div>';
    }
    $first = $slides[0] ?? null;
    $ogImg = null;
    foreach ($slides as $x) if ($x['img']) { $ogImg = $x['img']; break; }

    // reels: short vertical videos (uploads, Instagram, YouTube Shorts); "Shop this look" opens the product
    $kindIcon = static fn(array $v) => $v['k'] === 'instagram' ? 'ig' : ($v['k'] === 'youtube' ? 'yt' : 'play');
    $reelHtml = '';
    foreach ($reels as $i => $v) {
        $p = $v['prod'] !== null ? ($products[$v['prod']] ?? null) : null;
        $pic = $v['k'] === 'file'
            ? '<video muted playsinline loop preload="none" data-src="' . site_e($v['src']) . '"' . ($v['poster'] ? ' poster="' . site_e($v['poster']) . '"' : '') . '></video>'
            : ($v['poster'] ? '<img src="' . site_e($v['poster']) . '" alt=""' . $lazy . '>' : '<span class="blank">' . $icon($kindIcon($v)) . '</span>');
        $reelHtml .= '<article class="reel"><button class="rp" type="button" data-reel="' . $i . '" aria-label="Play ' . site_e($v['t'] ?: 'video') . '">' . $pic
            . '<span class="k k-' . $v['k'] . '">' . $icon($kindIcon($v)) . '</span><span class="pl">' . $icon('play') . '</span>'
            . ($v['t'] !== '' ? '<span class="rt">' . site_e($v['t']) . '</span>' : '') . '</button>'
            . ($p ? '<button class="shop" type="button" data-prod="' . $v['prod'] . '"><span>Shop this look</span><b>' . ($p['p'] ? site_e(site_rs($p['p'])) : 'Ask price') . '</b></button>' : '')
            . '</article>';
    }

    // full-length video: the first one large, the others in a list next to it
    $filmList = '';
    foreach ($films as $i => $v) {
        $filmList .= '<button type="button" class="fl' . ($i ? '' : ' on') . '" data-film="' . $i . '"><span class="ft">' . ($v['poster'] ? '<img src="' . site_e($v['poster']) . '" alt=""' . $lazy . '>' : '') . $icon('play') . '</span>'
            . '<span><b>' . site_e($v['t'] ?: 'Watch the video') . '</b><small>' . ($v['k'] === 'youtube' ? 'YouTube' : ($v['k'] === 'instagram' ? 'Instagram' : 'Video')) . '</small></span></button>';
    }
    $f0 = $films[0] ?? null;
    $filmPlayer = !$f0 ? '' : ($f0['k'] === 'file'
        ? '<video controls playsinline preload="metadata" src="' . site_e($f0['src']) . '"' . ($f0['poster'] ? ' poster="' . site_e($f0['poster']) . '"' : '') . '></video>'
        : '<button class="fstart" type="button" data-film-play="0" aria-label="Play ' . site_e($f0['t'] ?: 'video') . '">' . ($f0['poster'] ? '<img src="' . site_e($f0['poster']) . '" alt=""' . $lazy . '>' : '') . '<span class="pl">' . $icon('play') . '</span></button>');

    $steps = '';
    for ($k = 1; $k <= 3; $k++) $steps .= '<div class="step"><b>0' . $k . '</b><h3>' . site_e($s["how{$k}_title"]) . '</h3><p>' . site_e($s["how{$k}_text"]) . '</p></div>';

    // photo grid: approved creations (or the starting ones)
    $grid = '';
    foreach (array_slice($items, 0, 6) as $it) {
        $grid .= '<a href="' . site_e($ig ?: '#shop') . '"' . $ext($ig ?: '#') . '><img src="' . site_e($it['photos'][0]) . '" alt="' . site_e($it['title']) . '"' . $lazy . '>' . $icon('ig') . '</a>';
    }

    $talk = '';
    if ($waLink) $talk .= '<a href="' . site_e($waLink) . '" target="_blank" rel="noopener">WhatsApp' . ($phone !== '' ? ' ' . site_e($phone) : '') . '</a>';
    elseif ($phone !== '') $talk .= '<a href="tel:' . site_e($tel) . '">' . site_e($phone) . '</a>';
    if ($ig) $talk .= '<a href="' . site_e($ig) . '" target="_blank" rel="noopener">Instagram ' . site_e($igHandle) . '</a>';
    if ($email !== '') $talk .= '<a href="mailto:' . site_e($email) . '">' . site_e($email) . '</a>';
    if (!empty($s['address'])) $talk .= '<p>' . nl2br(site_e($s['address'])) . '</p>';
    if (!empty($s['hours'])) $talk .= '<p class="sm">' . nl2br(site_e($s['hours'])) . '</p>';
    $soc = '';
    if ($ig) $soc .= '<a class="ic" href="' . site_e($ig) . '" target="_blank" rel="noopener" aria-label="Instagram">' . $icon('ig') . '</a>';
    if ($waLink) $soc .= '<a class="ic" href="' . site_e($waLink) . '" target="_blank" rel="noopener" aria-label="WhatsApp">' . $icon('wa') . '</a>';
    if ($fb) $soc .= '<a class="ic" href="' . site_e($fb) . '" target="_blank" rel="noopener" aria-label="Facebook">' . $icon('fb') . '</a>';
    if ($email !== '') $soc .= '<a class="ic" href="mailto:' . site_e($email) . '" aria-label="Email">' . $icon('mail') . '</a>';

    $ld = ['@context' => 'https://schema.org', '@type' => 'ClothingStore', 'name' => $name, 'description' => $s['seo_description'], 'priceRange' => '₹₹'];
    if ($phone !== '') $ld['telephone'] = $phone;
    if ($email !== '') $ld['email'] = $email;
    if (!empty($s['address'])) $ld['address'] = preg_replace('/\s*\n\s*/', ', ', trim($s['address']));
    if ($sameAs = array_values(array_filter([$ig, $fb]))) $ld['sameAs'] = $sameAs;

    $css = !empty($opt['inline']) ? '<style>' . $opt['css'] . '</style>' : '<link rel="stylesheet" href="' . site_e($opt['css']) . '">';
    $js = !empty($opt['inline']) ? '<script>' . $opt['js'] . '</script>' : '<script src="' . site_e($opt['js']) . '" defer></script>';
    $json = json_encode(['p' => $products, 'cats' => array_map(static fn($c) => ['key' => $c['key'], 'name' => $c['name'], 'subs' => $c['subs']], $cats),
        'colls' => array_column($colls, 'name', 'key'), 'wa' => $wa, 'ig' => $ig, 'name' => $name, 'reels' => $reels, 'films' => $films],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
    $note = !empty($opt['note']) ? '<p class="note">' . site_e($opt['note']) . '</p>' : '';
    $logoImg = static fn(string $cls = '') => $logo ? '<img class="' . $cls . '" src="' . site_e($logo) . '" alt="' . site_e($name) . '">' : '<span class="wordmark">' . site_e($name) . '</span>';

    ob_start(); ?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= site_e($s['seo_title']) ?></title>
<meta name="description" content="<?= site_e($s['seo_description']) ?>">
<meta property="og:title" content="<?= site_e($s['seo_title']) ?>">
<meta property="og:description" content="<?= site_e($s['seo_description']) ?>">
<meta property="og:type" content="website">
<?php if ($ogImg && empty($opt['inline'])): ?><meta property="og:image" content="<?= site_e($ogImg) ?>">
<?php endif; ?>
<meta name="theme-color" content="#4b0717">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">
<?= $css ?>
<script type="application/ld+json"><?= json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) ?></script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="i-wa" viewBox="0 0 32 32"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.2 3.4 1.4 3.6c.2.2 2.4 3.7 5.9 5.2 2.2.9 3 1 4.1.8.7-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></symbol>
  <symbol id="i-ig" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor"/></symbol>
  <symbol id="i-fb" viewBox="0 0 24 24"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.5V21z"/></symbol>
  <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.6"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.3-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z"/></symbol>
  <symbol id="i-yt" viewBox="0 0 24 24"><path fill="currentColor" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M3 7h18M3 12h18M3 17h18" stroke="currentColor" stroke-width="1.6" fill="none"/></symbol>
</svg>
<?= $note ?>
<?php if (trim((string) $s['announcement']) !== ''): ?>
<div class="strip"><div class="wrap"><span>✦ <?= site_e($s['announcement']) ?></span><span class="soc"><?php if ($waLink && $phone !== ''): ?><a class="hide-s" href="<?= site_e($waLink) ?>" target="_blank" rel="noopener"><?= $icon('wa') ?> <?= site_e($phone) ?></a><?php endif; ?><?php if ($ig): ?><a href="<?= site_e($ig) ?>" target="_blank" rel="noopener"><?= $icon('ig') ?> <?= site_e($igHandle) ?></a><?php endif; ?></span></div></div>
<?php endif; ?>

<header class="hd"><div class="wrap">
  <button class="menu-b" id="menu" type="button" aria-label="Menu" aria-expanded="false"><?= $icon('menu') ?></button>
  <nav class="left" aria-label="Shop"><?= $menu ?><span class="drop"><a href="#collections">Occasions ▾</a><span class="dd"><?= $collMenu ?></span></span></nav>
  <a class="logo" href="#top" aria-label="<?= site_e($name) ?> home"><?= $logoImg() ?></a>
  <nav class="right" aria-label="More"><a class="txt" href="#how">How to order</a><a class="txt" href="#contact">Contact</a><?php if ($ig): ?><a class="ic" href="<?= site_e($ig) ?>" target="_blank" rel="noopener" aria-label="Instagram"><?= $icon('ig') ?></a><?php endif; ?><?php if ($waLink): ?><a class="ic" href="<?= site_e($waLink) ?>" target="_blank" rel="noopener" aria-label="WhatsApp"><?= $icon('wa') ?></a><?php endif; ?></nav>
</div></header>
<nav class="drawer" id="drawer" aria-label="Menu"><?= $menu ?><a href="#collections">Occasions</a><a href="#how">How to order</a><a href="#contact">Contact</a></nav>

<main id="top">
<section class="hero">
  <div class="h-copy">
    <span class="cap"><?= site_e($s['hero_kicker']) ?></span>
    <h1><?= site_title($s['hero_title']) ?></h1>
    <p><?= site_e($s['hero_text']) ?></p>
    <div class="acts"><a class="btn gold" href="#shop"><?= site_e($s['hero_cta']) ?></a><?php if ($waLink): ?><a class="btn line" href="<?= site_e($waLink) ?>" target="_blank" rel="noopener"><?= $icon('wa') ?> Order on WhatsApp</a><?php elseif ($ig): ?><a class="btn line" href="<?= site_e($ig) ?>" target="_blank" rel="noopener"><?= $icon('ig') ?> Message on Instagram</a><?php endif; ?></div>
    <?php if (count($slides) > 1): ?><div class="slide-t"><div class="dots" id="dots"></div><span class="h-count" id="hcount"></span></div><?php endif; ?>
  </div>
  <div class="h-media" id="hmedia">
    <?= $sl ?>
    <?php if ($first): ?><div class="h-tag<?= $first['n'] === '' ? ' hidden' : '' ?>" id="htag"><div><b id="tn"><?= site_e($first['n']) ?></b><span id="ts"><?= site_e($first['sub']) ?></span></div><span class="pr" id="tp"><?= $first['p'] ? site_e(site_rs($first['p'])) : '' ?></span></div><?php endif; ?>
  </div>
</section>

<div class="trust"><div class="wrap">
  <div><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#i-wa"/></svg><span><b>Order on WhatsApp</b>Chat, choose and confirm</span></div>
  <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 7h16v13H4zM4 7l2-3h12l2 3M9 11a3 3 0 0 0 6 0"/></svg><span><b>Made to your size</b>Stitched to your measurements</span></div>
  <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.1M17 19a2 2 0 1 0 0-.1"/></svg><span><b>Delivery across India</b>Packed with care</span></div>
  <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z"/></svg><span><b>Handpicked quality</b>Fabrics we would wear ourselves</span></div>
</div></div>

<?php if ($cats): ?>
<section class="sec" id="categories"><div class="wrap">
  <div class="sec-h rv"><div><span class="cap"><?= site_e($s['cats_title']) ?></span><h2><?= site_title(implode(', ', array_map(static fn($c) => $c['name'], array_slice($cats, 0, -1))) . (count($cats) > 1 ? ' & ' : '') . end($cats)['name']) ?></h2></div><a class="link" href="#shop">View all products</a></div>
  <div class="cats n<?= $nCats ?> rv"><?= $tiles ?></div>
  <?php if ($subs): ?><div class="subs rv"><?= $subs ?></div><?php endif; ?>
</div></section>
<?php endif; ?>

<section class="sec colls" id="collections"><div class="wrap">
  <div class="sec-h rv"><div><span class="cap">Occasions</span><h2><?= site_title($s['coll_title']) ?></h2></div></div>
  <div class="coll-row rv"><?= $collTiles ?></div>
</div></section>

<section class="sec" id="shop"><div class="wrap">
  <div class="sec-h rv"><div><span class="cap">New arrivals</span><h2><?= site_title($s['shop_title']) ?></h2><p><?= site_e($s['shop_text']) ?></p></div></div>
  <div class="bar">
    <div class="tabs" id="tabs"><?= $tabs ?></div>
    <div class="chips" id="chips"><?= $chips ?></div>
  </div>
  <div class="subchips" id="subchips"></div>
  <div class="grid" id="grid"></div>
  <p class="none" id="none">Nothing here yet. <a href="<?= site_e($orderHref) ?>"<?= $ext($orderHref) ?>>Message us</a> and we will show you what is coming.</p>
</div></section>

<?php if ($reelHtml): ?>
<section class="sec reels" id="videos"><div class="wrap">
  <div class="sec-h rv"><div><span class="cap"><?= site_e($s['reels_cap']) ?></span><h2><?= site_title($s['reels_title']) ?></h2><p><?= site_e($s['reels_text']) ?></p></div><?php if ($ig): ?><a class="link" href="<?= site_e($ig) ?>" target="_blank" rel="noopener">More on Instagram</a><?php endif; ?></div>
  <div class="reel-row rv" id="reels"><?= $reelHtml ?></div>
</div></section>
<?php endif; ?>

<?php if ($f0): ?>
<section class="film" id="film"><div class="wrap film-g">
  <div class="film-main rv" id="fmain"><?= $filmPlayer ?></div>
  <div class="film-copy rv"><span class="cap"><?= site_e($s['film_cap']) ?></span><h2><?= site_title($s['film_title']) ?></h2><p><?= site_e($s['film_text']) ?></p>
    <?php if (count($films) > 1): ?><div class="film-list" id="flist"><?= $filmList ?></div><?php endif; ?>
    <div class="acts"><a class="btn gold" href="#shop"><?= site_e($s['hero_cta']) ?></a></div></div>
</div></section>
<?php endif; ?>

<section class="sec how" id="how"><div class="wrap">
  <div class="sec-h rv"><div><span class="cap">How to order</span><h2><?= site_title($s['how_title']) ?></h2><p><?= site_e($s['how_text']) ?></p></div></div>
  <div class="steps rv"><?= $steps ?></div>
  <div class="acts rv"><?php if ($waLink): ?><a class="btn gold" href="<?= site_e($waLink) ?>" target="_blank" rel="noopener"><?= $icon('wa') ?> Chat on WhatsApp</a><?php endif; ?><?php if ($ig): ?><a class="btn line" href="<?= site_e($ig) ?>" target="_blank" rel="noopener"><?= $icon('ig') ?> Message on Instagram</a><?php endif; ?></div>
</div></section>

<?php if ($grid): ?>
<section class="sec" id="insta"><div class="wrap">
  <div class="sec-h rv"><div><?php if ($igHandle): ?><span class="cap"><?= site_e($igHandle) ?></span><?php endif; ?><h2><?= site_title($s['insta_title']) ?></h2></div><?php if ($ig): ?><a class="link" href="<?= site_e($ig) ?>" target="_blank" rel="noopener">Open Instagram</a><?php endif; ?></div>
  <div class="ig rv"><?= $grid ?></div>
</div></section>
<?php endif; ?>
</main>

<footer class="foot" id="contact"><div class="wrap">
  <div class="top">
    <div><?= $logoImg('flogo') ?><p><?= site_e($s['footer_text']) ?></p><?php if ($soc): ?><div class="soc"><?= $soc ?></div><?php endif; ?></div>
    <div class="col"><h4>Shop</h4><?= $menu ?><a href="#collections">Occasions</a></div>
    <div class="col"><h4>Occasions</h4><?= $collMenu ?></div>
    <div class="col"><h4>Talk to us</h4><?= $talk ?: '<p>Contact details coming soon.</p>' ?></div>
  </div>
  <div class="bot"><span>© <?= $year ?> <?= site_e($name) ?></span><span><a href="<?= site_e($crm) ?>">Staff sign in</a><a href="#top">Back to top ↑</a></span></div>
</div></footer>

<?php if ($waLink): ?><a class="wa" href="<?= site_e($waLink) ?>" target="_blank" rel="noopener" aria-label="Chat on WhatsApp"><?= $icon('wa') ?></a><?php endif; ?>

<dialog id="qv" aria-label="Product"><button class="x" type="button" data-x aria-label="Close">×</button><div class="qv"><img id="qimg" alt=""><div class="tx">
  <span class="cap" id="qsub"></span><h3 id="qname"></h3><div class="price" id="qprice"></div>
  <p id="qdesc"></p>
  <div class="qthumbs" id="qthumbs"></div>
  <a class="btn" id="qorder" href="#contact"><?= $icon($waLink ? 'wa' : ($ig ? 'ig' : 'mail')) ?> <?= $waLink ? 'Order on WhatsApp' : ($ig ? 'Ask on Instagram' : 'Contact us to order') ?></a>
  <?php if ($waLink && $ig): ?><a class="btn ig-b" href="<?= site_e($ig) ?>" target="_blank" rel="noopener"><?= $icon('ig') ?> Ask on Instagram</a><?php endif; ?>
  <ul><li>Made to your measurements</li><li>Colour changes on request</li><li>Payment confirmed with you directly</li></ul>
</div></div></dialog>

<dialog id="vv" class="vv" aria-label="Video"><button class="x" type="button" data-vx aria-label="Close">×</button>
  <button class="nav prev" type="button" data-vstep="-1" aria-label="Previous video">‹</button><button class="nav next" type="button" data-vstep="1" aria-label="Next video">›</button>
  <div class="vv-in" id="vvin"></div><div class="vv-m" id="vvm"></div></dialog>

<script type="application/json" id="shopdata"><?= $json ?></script>
<?= $js ?>
</body>
</html>
<?php
    return (string) ob_get_clean();
}
