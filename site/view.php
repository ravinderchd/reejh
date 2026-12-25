<?php
declare(strict_types=1);

/**
 * The public website (reejhcloset.com/website), drawn from the CRM's data.
 * site_render() is pure: it only turns $data into HTML, so the same page can be rendered for a preview.
 *
 * $data = [
 *   's'          => texts (Site::texts()),
 *   'items'      => approved gallery items: [id, title, description, category, collection (adult|kids), photos => [url…]],
 *   'categories' => [id, name, collection] for the enquiry form,
 *   'images'     => slot => url (Site::SLOTS), missing slots show a soft placeholder,
 * ]
 * $opt = ['css' => href or inline css, 'js' => src or inline js, 'inline' => bool, 'demo' => bool (form does not send),
 *         'api' => '/crm/api', 'crm' => '/crm/', 'note' => preview note, 'search' => claude:search text]
 */

function site_e(?string $s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** Text with blank lines → paragraphs, single line breaks kept. */
function site_paras(?string $s): string
{
    $out = '';
    foreach (preg_split('/\n\s*\n/', trim((string) $s)) as $p) if (trim($p) !== '') $out .= '<p>' . nl2br(site_e(trim($p))) . '</p>';
    return $out;
}

/** Headline with its last word in italics: "Wear the outfit you <em>dreamed of</em>" (last two words when short). */
function site_title(string $t): string
{
    $w = preg_split('/\s+/', trim($t));
    if (count($w) < 3) return site_e($t);
    $n = mb_strlen(end($w)) <= 3 ? 2 : 1;
    return site_e(implode(' ', array_slice($w, 0, -$n))) . ' <em>' . site_e(implode(' ', array_slice($w, -$n))) . '</em>';
}

function site_render(array $data, array $opt): string
{
    $s = $data['s']; $items = $data['items']; $cats = $data['categories']; $img = $data['images'] ?? [];
    $api = $opt['api'] ?? '/crm/api';
    $name = $s['site_name'] ?: 'Reejh Closet';
    $phone = trim((string) ($s['phone'] ?? ''));
    $wa = preg_replace('/\D+/', '', (string) (($s['whatsapp'] ?? '') ?: $phone));
    if ($wa !== '' && strlen($wa) === 10) $wa = '91' . $wa;
    $waLink = $wa !== '' ? 'https://wa.me/' . $wa . '?text=' . rawurlencode("Hello $name, I would like to know more about ") : '';
    $tel = preg_replace('/[^\d+]/', '', $phone);
    $year = date('Y');

    // a picture slot, or a soft placeholder with the monogram
    $lazyOk = empty($opt['inline']);   // a self-contained preview has its photos built in: load them all
    $pic = static function (string $slot, string $alt, string $cls = '', bool $lazy = true) use ($img, $name, $lazyOk): string {
        if (!empty($img[$slot])) return '<img class="' . $cls . '" src="' . site_e($img[$slot]) . '" alt="' . site_e($alt) . '"' . ($lazy && $lazyOk ? ' loading="lazy"' : '') . ' decoding="async">';
        return '<span class="empty-pic ' . $cls . '" role="img" aria-label="' . site_e($alt) . '"><b>' . site_e(mb_substr($name, 0, 1)) . '</b></span>';
    };

    // gallery chips: Women / Kids, then the categories that have approved work
    $chips = [['all', 'All']];
    if (array_filter($items, fn($i) => $i['collection'] === 'adult')) $chips[] = ['adult', 'Women'];
    if (array_filter($items, fn($i) => $i['collection'] === 'kids')) $chips[] = ['kids', 'Kids'];
    foreach (array_unique(array_filter(array_map(fn($i) => $i['category'], $items))) as $c) $chips[] = ['cat:' . $c, $c];

    $works = '';
    foreach ($items as $n => $i) {
        $more = count($i['photos']) > 1 ? '<span class="more">' . count($i['photos']) . ' photos</span>' : '';
        $works .= '<button class="work" type="button" data-i="' . $n . '" data-col="' . site_e($i['collection']) . '" data-cat="' . site_e($i['category']) . '" data-t="' . site_e(mb_strtolower($i['title'])) . '">'
            . '<span class="ph"><img src="' . site_e($i['photos'][0]) . '" alt="' . site_e($i['title']) . '"' . ($lazyOk ? ' loading="lazy"' : '') . ' decoding="async">' . $more . '</span>'
            . '<span class="cap"><b>' . site_e($i['title']) . '</b><small>' . site_e(($i['collection'] === 'kids' ? 'Kids · ' : '') . $i['category']) . '</small></span></button>';
    }

    $ribbon = '';
    foreach (array_filter(array_map('trim', explode(',', (string) $s['ribbon']))) as $r) $ribbon .= '<span>' . site_e($r) . '</span><i>✦</i>';

    $cols = '';
    foreach ([['bridal', 'col_bridal', 'bridal'], ['women', 'col_women', 'adult'], ['kids', 'col_kids', 'kids']] as [$k, $slot, $f]) {
        $cols .= '<a class="col-card" href="#creations" data-go="' . $f . '">' . $pic($slot, $s["col_{$k}_title"])
            . '<span class="col-txt"><b>' . site_e($s["col_{$k}_title"]) . '</b><small>' . site_e($s["col_{$k}_text"]) . '</small><i>View creations →</i></span></a>';
    }

    $steps = '';
    for ($k = 1; $k <= 4; $k++) {
        if (trim((string) ($s["step{$k}_title"] ?? '')) === '') continue;
        $steps .= '<li><span class="n">0' . $k . '</span><div><h3>' . site_e($s["step{$k}_title"]) . '</h3><p>' . site_e($s["step{$k}_text"] ?? '') . '</p></div></li>';
    }

    $details = '';
    foreach (['fabric', 'hand', 'finish'] as $k) {
        $details .= '<figure class="detail">' . $pic("detail_$k", $s["detail_{$k}_title"]) . '<figcaption><h3>' . site_e($s["detail_{$k}_title"]) . '</h3><p>' . site_e($s["detail_{$k}_text"]) . '</p></figcaption></figure>';
    }

    $catOpts = '';
    foreach (['adult' => 'Women', 'kids' => 'Kids'] as $col => $lbl) {
        $list = array_filter($cats, fn($c) => $c['collection'] === $col);
        if (!$list) continue;
        $catOpts .= '<optgroup label="' . $lbl . '" data-col="' . $col . '">';
        foreach ($list as $c) $catOpts .= '<option value="' . (int) $c['id'] . '" data-col="' . $col . '">' . site_e($c['name']) . '</option>';
        $catOpts .= '</optgroup>';
    }

    $contactRows = [];
    if ($phone !== '') $contactRows[] = ['Call', '<a href="tel:' . site_e($tel) . '">' . site_e($phone) . '</a>'];
    if ($waLink) $contactRows[] = ['WhatsApp', '<a href="' . site_e($waLink) . '" rel="noopener" target="_blank">Message us</a>'];
    if (!empty($s['email'])) $contactRows[] = ['Email', '<a href="mailto:' . site_e($s['email']) . '">' . site_e($s['email']) . '</a>'];
    if (!empty($s['address'])) $contactRows[] = ['Studio', nl2br(site_e($s['address']))];
    if (!empty($s['hours'])) $contactRows[] = ['Hours', nl2br(site_e($s['hours']))];
    $social = '';
    if (!empty($s['instagram'])) $social .= '<a href="' . site_e($s['instagram']) . '" rel="noopener" target="_blank">Instagram</a>';
    if (!empty($s['facebook'])) $social .= '<a href="' . site_e($s['facebook']) . '" rel="noopener" target="_blank">Facebook</a>';
    $map = trim((string) ($s['map_query'] ?? ''));
    $mapHtml = $map === '' ? '' : (!empty($opt['inline'])
        ? '<div class="map map-ph"><span>Google map of “' . site_e($map) . '” shows here on the live site</span></div>'
        : '<div class="map"><iframe title="Map to ' . site_e($name) . '" src="https://www.google.com/maps?q=' . rawurlencode($map) . '&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>');

    $ld = ['@context' => 'https://schema.org', '@type' => 'ClothingStore', 'name' => $name, 'description' => $s['seo_description']];
    if ($phone !== '') $ld['telephone'] = $phone;
    if (!empty($s['email'])) $ld['email'] = $s['email'];
    if (!empty($s['address'])) $ld['address'] = preg_replace('/\s*\n\s*/', ', ', trim($s['address']));
    $sameAs = array_values(array_filter([$s['instagram'] ?? '', $s['facebook'] ?? '']));
    if ($sameAs) $ld['sameAs'] = $sameAs;
    if (!empty($img['hero_main']) && empty($opt['inline'])) $ld['image'] = $img['hero_main'];

    $css = !empty($opt['inline']) ? '<style>' . $opt['css'] . '</style>' : '<link rel="stylesheet" href="' . site_e($opt['css']) . '">';
    $js = !empty($opt['inline']) ? '<script>' . $opt['js'] . '</script>' : '<script src="' . site_e($opt['js']) . '" defer></script>';
    $itemsJson = json_encode(array_map(fn($i) => ['t' => $i['title'], 'd' => $i['description'], 'c' => $i['category'], 'k' => $i['collection'], 'p' => $i['photos']], $items), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
    $note = !empty($opt['note']) ? '<p class="note">' . site_e($opt['note']) . '</p>' : '';
    $ogImg = !empty($img['hero_main']) && empty($opt['inline']) ? '<meta property="og:image" content="' . site_e($img['hero_main']) . '">' : '';
    $badge = site_e(trim($s['hero_badge']) . ' ');

    ob_start(); ?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= site_e($s['seo_title']) ?></title>
<?php if (!empty($opt['search'])): ?><meta name="claude:search" content="<?= site_e($opt['search']) ?>">
<?php endif; ?>
<meta name="description" content="<?= site_e($s['seo_description']) ?>">
<meta property="og:title" content="<?= site_e($s['seo_title']) ?>">
<meta property="og:description" content="<?= site_e($s['seo_description']) ?>">
<meta property="og:type" content="website">
<?= $ogImg ?>
<meta name="theme-color" content="#fbf5f1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Poppins:wght@300;400;500&display=swap" rel="stylesheet">
<?= $css ?>
<script type="application/ld+json"><?= json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) ?></script>
</head>
<body>
<?= $note ?>
<?php if (trim((string) $s['announcement']) !== ''): ?><div class="strip"><span><?= site_e($s['announcement']) ?></span><?php if ($phone !== ''): ?><a href="tel:<?= site_e($tel) ?>"><?= site_e($phone) ?></a><?php endif; ?></div><?php endif; ?>

<header class="hd" id="top">
  <nav class="nav-l" aria-label="Main"><a href="#creations">Creations</a><a href="#collections">Collections</a><a href="#studio">Our studio</a></nav>
  <a class="brand" href="#top" aria-label="<?= site_e($name) ?> home">
    <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" fill="none" stroke="#b8913a" stroke-width="1.2"/><circle cx="24" cy="24" r="19" fill="none" stroke="#b8913a" stroke-width=".6" stroke-dasharray="1.5 2.2"/><text x="24" y="31" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="22" font-style="italic" fill="#7a1532"><?= site_e(mb_substr($name, 0, 1)) ?></text></svg>
    <span><i><?= site_e(explode(' ', $name)[0]) ?></i><b><?= site_e(trim(implode(' ', array_slice(explode(' ', $name), 1))) ?: $s['tagline']) ?></b></span>
  </a>
  <nav class="nav-r" aria-label="More"><a href="#about">About</a><a href="#contact">Contact</a><a class="btn sm" href="#contact"><?= site_e($s['hero_cta']) ?></a></nav>
  <button class="menu" id="menu" type="button" aria-expanded="false" aria-controls="drawer">Menu</button>
  <nav class="drawer" id="drawer" aria-label="Menu"><a href="#creations">Creations</a><a href="#collections">Collections</a><a href="#studio">Our studio</a><a href="#about">About</a><a href="#contact">Contact</a><a class="btn" href="#contact"><?= site_e($s['hero_cta']) ?></a></nav>
</header>

<main>
<section class="hero">
  <div class="hero-copy">
    <p class="kicker"><?= site_e($s['hero_kicker']) ?></p>
    <h1><?= site_title($s['hero_title']) ?></h1>
    <p class="lede"><?= site_e($s['hero_text']) ?></p>
    <div class="acts">
      <a class="btn" href="#contact"><?= site_e($s['hero_cta']) ?></a>
      <?php if ($waLink): ?><a class="btn line" href="<?= site_e($waLink) ?>" rel="noopener" target="_blank">WhatsApp us</a><?php else: ?><a class="btn line" href="#creations">See our work</a><?php endif; ?>
    </div>
  </div>
  <div class="hero-art">
    <figure class="h-main"><?= $pic('hero_main', $name . ' outfit', '', false) ?></figure>
    <figure class="h-side"><?= $pic('hero_side', $name . ' outfit detail') ?></figure>
    <figure class="h-round"><?= $pic('hero_round', 'Hand work close-up') ?>
      <svg class="badge" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="ring" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0"/></defs><text><textPath href="#ring" textLength="286" lengthAdjust="spacing"><?= $badge ?></textPath></text></svg>
    </figure>
  </div>
</section>

<?php if ($ribbon !== ''): ?><div class="ribbon" aria-hidden="true"><div class="ribbon-track"><?= $ribbon . $ribbon ?></div></div><?php endif; ?>

<section class="band" id="collections">
  <div class="head"><h2><?= site_e($s['col_title']) ?></h2><p><?= site_e($s['col_text']) ?></p></div>
  <div class="cols3"><?= $cols ?></div>
</section>

<section class="band works" id="creations">
  <div class="head"><h2><?= site_e($s['gallery_title']) ?></h2><p><?= site_e($s['gallery_text']) ?></p></div>
<?php if ($items): ?>
  <div class="chips" role="group" aria-label="Filter creations"><?php foreach ($chips as $i => [$f, $l]): ?><button type="button" class="chip<?= $i ? '' : ' on' ?>" data-f="<?= site_e($f) ?>" aria-pressed="<?= $i ? 'false' : 'true' ?>"><?= site_e($l) ?></button><?php endforeach; ?></div>
  <div class="mason"><?= $works ?></div>
  <p class="none" id="none" hidden>No creations here yet. <a href="#contact">Ask us</a> and we will design one for you.</p>
<?php else: ?>
  <p class="none">New creations are being photographed. <a href="#contact">Tell us what you would like</a> and we will design it with you.</p>
<?php endif; ?>
</section>

<section class="studio" id="studio">
  <figure class="studio-pic"><?= $pic('studio', 'Our studio at work') ?></figure>
  <div class="studio-copy">
    <p class="kicker"><?= site_e($s['studio_kicker']) ?></p>
    <h2><?= site_e($s['studio_title']) ?></h2>
    <ol class="steps"><?= $steps ?></ol>
  </div>
</section>

<section class="band">
  <div class="head center"><h2><?= site_e($s['details_title']) ?></h2></div>
  <div class="details"><?= $details ?></div>
</section>

<section class="band about" id="about">
  <figure class="about-pic"><?= $pic('about', 'Inside the ' . $name . ' studio') ?></figure>
  <div class="about-copy">
    <p class="kicker"><?= site_e($s['about_kicker']) ?></p>
    <h2><?= site_e($s['about_title']) ?></h2>
    <?= site_paras($s['about_text']) ?>
    <?php if (trim((string) $s['about_sign']) !== ''): ?><p class="sign"><?= site_e($s['about_sign']) ?></p><?php endif; ?>
  </div>
</section>

<section class="band contact" id="contact">
  <div class="head"><h2><?= site_e($s['enquiry_title']) ?></h2><p><?= site_e($s['enquiry_text']) ?></p></div>
  <div class="cgrid">
<?php if (($s['enquiry_on'] ?? '1') === '1'): ?>
    <form class="card form" id="enq" data-api="<?= site_e($api) ?>"<?= !empty($opt['demo']) ? ' data-demo="1"' : '' ?> novalidate>
      <div class="two">
        <label>Your name<input id="f-name" name="name" autocomplete="name" required maxlength="120"></label>
        <label>Phone / WhatsApp<input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20"></label>
      </div>
      <div class="two">
        <label>For<select id="f-col" name="collection"><option value="adult">Women</option><option value="kids">Kids</option></select></label>
        <label>Outfit<select id="f-cat" name="category_id"><option value="">Not sure yet</option><?= $catOpts ?></select></label>
      </div>
      <div class="two">
        <label>Email <small>(optional)</small><input id="f-email" name="email" type="email" autocomplete="email" maxlength="150"></label>
        <label>Needed by <small>(optional)</small><input id="f-date" name="needed_by" type="date"></label>
      </div>
      <label>Tell us about it<textarea id="f-msg" name="message" rows="4" maxlength="2000" placeholder="Occasion, colours you love, a design you saw…"></textarea></label>
      <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      <button class="btn" type="submit">Send enquiry</button>
      <p class="msg" id="enq-msg" role="status" data-thanks="<?= site_e($s['enquiry_thanks']) ?>"></p>
    </form>
<?php endif; ?>
    <aside class="card info">
      <h3>Visit or call</h3>
      <?php if ($contactRows): ?><dl><?php foreach ($contactRows as [$k, $v]): ?><dt><?= $k ?></dt><dd><?= $v ?></dd><?php endforeach; ?></dl><?php else: ?><p class="muted">Contact details coming soon.</p><?php endif; ?>
      <?php if ($social): ?><div class="social"><?= $social ?></div><?php endif; ?>
    </aside>
  </div>
  <?= $mapHtml ?>
</section>
</main>

<?php
    $nw = explode(' ', $name, 2);
    $ico = [
        'ig' => '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor"/></svg>',
        'fb' => '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8v3h2.5V21z"/></svg>',
        'wa' => '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.2 3.4 1.4 3.6c.2.2 2.4 3.7 5.9 5.2 2.2.9 3 1 4.1.8.7-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>',
        'mail' => '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    ];
    $socials = '';
    if (!empty($s['instagram'])) $socials .= '<a href="' . site_e($s['instagram']) . '" rel="noopener" target="_blank" aria-label="Instagram">' . $ico['ig'] . '</a>';
    if (!empty($s['facebook'])) $socials .= '<a href="' . site_e($s['facebook']) . '" rel="noopener" target="_blank" aria-label="Facebook">' . $ico['fb'] . '</a>';
    if ($waLink) $socials .= '<a href="' . site_e($waLink) . '" rel="noopener" target="_blank" aria-label="WhatsApp">' . $ico['wa'] . '</a>';
    if (!empty($s['email'])) $socials .= '<a href="mailto:' . site_e($s['email']) . '" aria-label="Email">' . $ico['mail'] . '</a>';
?>
<footer class="foot">
  <div class="f-cta">
    <p class="kicker"><?= site_e($s['tagline']) ?></p>
    <h2><?= site_title($s['footer_cta']) ?></h2>
    <div class="acts"><a class="btn gold" href="#contact"><?= site_e($s['hero_cta']) ?></a><?php if ($waLink): ?><a class="btn ghost-l" href="<?= site_e($waLink) ?>" rel="noopener" target="_blank"><?= $ico['wa'] ?> WhatsApp us</a><?php endif; ?></div>
  </div>
  <div class="f-cols">
    <div class="f-brand">
      <a class="f-logo" href="#top"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" fill="none" stroke="#e2c88d" stroke-width="1.2"/><circle cx="24" cy="24" r="19" fill="none" stroke="#e2c88d" stroke-width=".6" stroke-dasharray="1.5 2.2"/><text x="24" y="31" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="22" font-style="italic" fill="#fff"><?= site_e(mb_substr($name, 0, 1)) ?></text></svg>
        <span><?= site_e($nw[0]) ?><?= isset($nw[1]) ? ' <em>' . site_e($nw[1]) . '</em>' : '' ?></span></a>
      <p><?= site_e($s['footer_text']) ?></p>
      <?php if ($socials): ?><div class="f-social"><?= $socials ?></div><?php endif; ?>
    </div>
    <nav class="f-col" aria-label="Footer"><h3>Explore</h3><a href="#creations">Creations</a><a href="#collections">Collections</a><a href="#studio">Our studio</a><a href="#about">About us</a><a href="#contact">Book a consultation</a></nav>
    <div class="f-col"><h3>Visit</h3><?php if (!empty($s['address'])): ?><p><?= nl2br(site_e($s['address'])) ?></p><?php endif; ?><?php if (!empty($s['hours'])): ?><p class="f-hours"><?= nl2br(site_e($s['hours'])) ?></p><?php endif; ?><?php if ($map !== ''): ?><a href="https://www.google.com/maps/search/?api=1&amp;query=<?= rawurlencode($map) ?>" rel="noopener" target="_blank">Get directions →</a><?php endif; ?></div>
    <div class="f-col"><h3>Talk to us</h3><?php if ($phone !== ''): ?><a href="tel:<?= site_e($tel) ?>"><?= site_e($phone) ?></a><?php endif; ?><?php if ($waLink): ?><a href="<?= site_e($waLink) ?>" rel="noopener" target="_blank">WhatsApp</a><?php endif; ?><?php if (!empty($s['email'])): ?><a href="mailto:<?= site_e($s['email']) ?>"><?= site_e($s['email']) ?></a><?php endif; ?><?php if ($phone === '' && !$waLink && empty($s['email'])): ?><a href="#contact">Send us an enquiry</a><?php endif; ?></div>
  </div>
  <p class="f-mark" aria-hidden="true"><?= site_e($name) ?></p>
  <div class="f-bar"><span>© <?= $year ?> <?= site_e($name) ?>. Made with love, stitched by hand.</span><span><a href="<?= site_e($opt['crm'] ?? '/crm/') ?>">Staff sign in</a><a href="#top">Back to top ↑</a></span></div>
</footer>

<?php if ($waLink): ?><a class="wa" href="<?= site_e($waLink) ?>" rel="noopener" target="_blank" aria-label="Chat on WhatsApp"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1 1 16 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.2 3.4 1.4 3.6c.2.2 2.4 3.7 5.9 5.2 2.2.9 3 1 4.1.8.7-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg></a><?php endif; ?>

<dialog class="view" id="view" aria-labelledby="vtitle">
  <div class="vbox">
    <div class="track" id="vtrack"></div>
    <div class="vnav"><button type="button" id="vprev" aria-label="Previous photo">‹</button><span id="vcount"></span><button type="button" id="vnext" aria-label="Next photo">›</button></div>
    <div class="vtext"><p class="vcat" id="vcat"></p><h3 id="vtitle"></h3><p id="vdesc"></p><a class="btn" href="#contact" id="vask">Ask about this design</a></div>
    <button class="x" type="button" id="vclose" aria-label="Close">×</button>
  </div>
</dialog>
<script type="application/json" id="works"><?= $itemsJson ?></script>
<?= $js ?>
</body>
</html>
<?php
    return (string) ob_get_clean();
}
