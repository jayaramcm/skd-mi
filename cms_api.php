<?php
/**
 * Sri Karthikeya Developers — Editorial Blog Studio API (PHP / cPanel Production)
 * Zero-database flat-file CMS:
 *  - Stores structured articles in data/blogs.json
 *  - Saves uploaded cover images to assets/images/blogs/
 *  - Rebuilds static blog cards inside blogs.html for crawlable SEO
 *  - Regenerates sitemap.xml automatically on publish/delete
 */

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-CMS-Token');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

define('CMS_ADMIN_EMAIL', 'sales@karthikeya.net');
define('CMS_ADMIN_PASS', 'skd@2026');
define('CMS_TOKEN_SECRET', 'skd_blog_studio_2026_token_secret_9526456789');
define('SITE_URL', 'https://www.karthikeya.net');
define('DATA_FILE', __DIR__ . '/data/blogs.json');
define('RESERVED_SLUGS', [
    'index', 'about', 'ongoing-projects', 'completed-projects', 'blogs',
    'contact-us', 'privacy-policy', 'terms-and-conditions', 'admin',
    'api', 'data', 'assets', 'scripts', 'sitemap', 'robots', 'mailer', 'cms_api'
]);

function getExpectedToken(): string {
    return hash('sha256', CMS_ADMIN_EMAIL . ':' . CMS_ADMIN_PASS . ':' . CMS_TOKEN_SECRET);
}

function isAuthenticated(array $payload = []): bool {
    $headerToken = $_SERVER['HTTP_X_CMS_TOKEN'] ?? '';
    $bodyToken = $payload['token'] ?? ($_GET['token'] ?? '');
    $token = $headerToken ?: $bodyToken;
    return is_string($token) && $token !== '' && hash_equals(getExpectedToken(), $token);
}

function esc(string $str): string {
    return htmlspecialchars($str, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function slugify(string $text): string {
    $text = strtolower(trim($text));
    $text = preg_replace('/[^a-z0-9]+/', '-', $text);
    return trim((string)$text, '-') ?: 'blog-post-' . time();
}

function formatDisplayDate(string $isoDate): string {
    if ($isoDate === '') return '';
    $ts = strtotime($isoDate);
    return $ts ? date('d F, Y', $ts) : $isoDate;
}

function sanitizeHtml(string $html): string {
    $clean = preg_replace('/<\s*(script|iframe|object|embed|style|link|meta|form|input|button|textarea)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/i', '', $html);
    $clean = preg_replace('/<\s*(script|iframe|object|embed|style|link|meta|base)[^>]*\/?>/i', '', (string)$clean);
    $clean = preg_replace('/\son[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', (string)$clean);
    $clean = preg_replace('/(href|src)\s*=\s*(["\'])\s*(?:javascript|vbscript|data:text\/html):[^"\']*\2/i', '$1="#"', (string)$clean);
    return (string)$clean;
}

function loadBlogs(): array {
    if (!file_exists(DATA_FILE)) return [];
    $data = json_decode((string)file_get_contents(DATA_FILE), true);
    return is_array($data) ? $data : [];
}

function saveBlogsData(array $blogs): void {
    if (!is_dir(dirname(DATA_FILE))) {
        mkdir(dirname(DATA_FILE), 0755, true);
    }
    usort($blogs, function ($a, $b) {
        return strcmp((string)($b['publishDate'] ?? ''), (string)($a['publishDate'] ?? ''));
    });
    file_put_contents(
        DATA_FILE,
        json_encode(array_values($blogs), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        LOCK_EX
    );
}

function rebuildBlogsHtml(array $blogs): void {
    $path = __DIR__ . '/blogs.html';
    if (!file_exists($path)) return;
    $html = (string)file_get_contents($path);
    $startMarker = '<!-- CMS_BLOG_CARDS_START -->';
    $endMarker = '<!-- CMS_BLOG_CARDS_END -->';
    $startIdx = strpos($html, $startMarker);
    $endIdx = strpos($html, $endMarker);
    if ($startIdx === false || $endIdx === false || $endIdx <= $startIdx) return;

    $published = array_values(array_filter($blogs, function ($b) {
        return ($b['status'] ?? 'published') === 'published';
    }));

    $cards = [];
    foreach ($published as $idx => $blog) {
        $priorityAttr = $idx < 3 ? 'fetchpriority="high"' : 'loading="lazy"';
        $slug = esc((string)($blog['slug'] ?? ''));
        $title = esc((string)($blog['title'] ?? 'Untitled'));
        $alt = esc((string)($blog['coverImageAlt'] ?: $blog['title'] ?? ''));
        $img = esc((string)($blog['coverImage'] ?: 'assets/images/twilight-villas.jpg'));
        $isoDate = esc((string)($blog['publishDate'] ?? ''));
        $displayDate = esc((string)($blog['displayDate'] ?: formatDisplayDate((string)($blog['publishDate'] ?? ''))));
        $readTime = esc((string)($blog['readTime'] ?: '5 min Read'));

        $cards[] = "            <!-- Blog " . ($idx + 1) . " ({$displayDate}) -->\n"
            . "            <article class=\"blog-card\" data-blog-index=\"{$idx}\" data-blog-slug=\"{$slug}\">\n"
            . "              <a href=\"?slug={$slug}\" class=\"blog-card__media\" data-open-blog=\"{$slug}\">\n"
            . "                <img\n"
            . "                  src=\"{$img}\"\n"
            . "                  alt=\"{$alt}\"\n"
            . "                  width=\"1600\"\n"
            . "                  height=\"1066\"\n"
            . "                  {$priorityAttr}\n"
            . "                  decoding=\"async\"\n"
            . "                >\n"
            . "              </a>\n"
            . "              <div class=\"blog-card__body\">\n"
            . "                <div class=\"blog-card__meta\">\n"
            . "                  <time datetime=\"{$isoDate}\">{$displayDate}</time>\n"
            . "                  <span>{$readTime}</span>\n"
            . "                </div>\n"
            . "                <h2 class=\"blog-card__title\">\n"
            . "                  <a href=\"?slug={$slug}\" data-open-blog=\"{$slug}\">\n"
            . "                    {$title}\n"
            . "                  </a>\n"
            . "                </h2>\n"
            . "                <div class=\"blog-card__footer\">\n"
            . "                  <a\n"
            . "                    href=\"?slug={$slug}\"\n"
            . "                    class=\"btn btn--outline-red btn--pill\"\n"
            . "                    data-open-blog=\"{$slug}\"\n"
            . "                  >\n"
            . "                    Read More\n"
            . "                  </a>\n"
            . "                </div>\n"
            . "              </div>\n"
            . "            </article>";
    }

    $updated = substr($html, 0, $startIdx + strlen($startMarker))
        . "\n" . implode("\n\n", $cards) . "\n            "
        . substr($html, $endIdx);

    file_put_contents($path, $updated, LOCK_EX);
}

function rebuildSitemapXml(array $blogs): void {
    $today = date('Y-m-d');
    $entries = [
        ['loc' => SITE_URL . '/', 'lastmod' => $today, 'changefreq' => 'weekly', 'priority' => '1.0'],
        ['loc' => SITE_URL . '/about', 'lastmod' => $today, 'changefreq' => 'monthly', 'priority' => '0.8'],
        ['loc' => SITE_URL . '/our-projects/ongoing', 'lastmod' => $today, 'changefreq' => 'weekly', 'priority' => '0.9'],
        ['loc' => SITE_URL . '/our-projects/completed', 'lastmod' => $today, 'changefreq' => 'monthly', 'priority' => '0.8'],
        ['loc' => SITE_URL . '/blogs', 'lastmod' => $today, 'changefreq' => 'weekly', 'priority' => '0.9'],
        ['loc' => SITE_URL . '/contact-us', 'lastmod' => $today, 'changefreq' => 'monthly', 'priority' => '0.8'],
        ['loc' => SITE_URL . '/privacy-policy', 'lastmod' => $today, 'changefreq' => 'yearly', 'priority' => '0.3'],
        ['loc' => SITE_URL . '/terms-and-conditions', 'lastmod' => $today, 'changefreq' => 'yearly', 'priority' => '0.3'],
    ];

    foreach ($blogs as $b) {
        if (($b['status'] ?? 'published') !== 'published') continue;
        $entries[] = [
            'loc' => SITE_URL . '/blogs?slug=' . rawurlencode((string)($b['slug'] ?? '')),
            'lastmod' => (string)($b['publishDate'] ?: $today),
            'changefreq' => 'monthly',
            'priority' => '0.7',
        ];
    }

    $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    foreach ($entries as $e) {
        $xml .= "  <url>\n"
            . "    <loc>" . esc($e['loc']) . "</loc>\n"
            . "    <lastmod>" . esc($e['lastmod']) . "</lastmod>\n"
            . "    <changefreq>{$e['changefreq']}</changefreq>\n"
            . "    <priority>{$e['priority']}</priority>\n"
            . "  </url>\n";
    }
    $xml .= "</urlset>\n";
    file_put_contents(__DIR__ . '/sitemap.xml', $xml, LOCK_EX);
}

$rawBody = file_get_contents('php://input');
$payload = json_decode((string)$rawBody, true);
if (!is_array($payload)) $payload = [];

$action = (string)($_GET['action'] ?? ($payload['action'] ?? 'list'));

if ($action === 'list') {
    $blogs = loadBlogs();
    if (!isAuthenticated($payload)) {
        $blogs = array_values(array_filter($blogs, function ($b) {
            return ($b['status'] ?? 'published') === 'published';
        }));
    }
    echo json_encode(['success' => true, 'blogs' => $blogs]);
    exit;
}

if ($action === 'login') {
    $email = strtolower(trim((string)($payload['email'] ?? '')));
    $pass = trim((string)($payload['password'] ?? ''));
    if ($email === strtolower(CMS_ADMIN_EMAIL) && hash_equals(CMS_ADMIN_PASS, $pass)) {
        echo json_encode([
            'success' => true,
            'token' => getExpectedToken(),
            'user' => ['email' => CMS_ADMIN_EMAIL, 'role' => 'SKD Editorial Admin']
        ]);
    } else {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Invalid email or password.']);
    }
    exit;
}

if (!isAuthenticated($payload)) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Unauthorized. Please sign in again.']);
    exit;
}

if ($action === 'list_media') {
    $dirs = [
        ['rel' => 'assets/images/blogs', 'group' => 'Uploaded Blog Covers'],
        ['rel' => 'assets/images', 'group' => 'SKD Project Gallery'],
    ];
    $allowed = ['jpg', 'jpeg', 'png', 'webp'];
    $items = [];
    foreach ($dirs as $d) {
        $full = __DIR__ . '/' . $d['rel'];
        if (!is_dir($full)) continue;
        foreach (scandir($full) as $file) {
            if ($file[0] === '.') continue;
            $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            if (!in_array($ext, $allowed, true)) continue;
            if (strpos($file, 'fp-') === 0 || strpos($file, 'aerial-map-') === 0) continue;
            $items[] = [
                'path' => $d['rel'] . '/' . $file,
                'name' => trim((string)preg_replace('/[-_]+/', ' ', pathinfo($file, PATHINFO_FILENAME))),
                'group' => $d['group'],
            ];
        }
    }
    echo json_encode(['success' => true, 'media' => $items]);
    exit;
}

if ($action === 'upload_image') {
    $dataUrl = (string)($payload['dataUrl'] ?? '');
    if (!preg_match('/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i', $dataUrl, $m)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Please upload a valid JPG, PNG, or WebP image.']);
        exit;
    }
    $binary = base64_decode($m[2], true);
    if ($binary === false || strlen($binary) > 8 * 1024 * 1024) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Image file must be under 8 MB.']);
        exit;
    }
    $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
    $base = slugify(pathinfo((string)($payload['fileName'] ?? 'blog-cover'), PATHINFO_FILENAME));
    $fileName = $base . '-' . substr((string)time(), -5) . '.' . $ext;
    $dir = __DIR__ . '/assets/images/blogs';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    file_put_contents($dir . '/' . $fileName, $binary, LOCK_EX);
    echo json_encode(['success' => true, 'path' => 'assets/images/blogs/' . $fileName]);
    exit;
}

if ($action === 'save') {
    $blogInput = $payload['blog'] ?? null;
    if (!is_array($blogInput) || trim((string)($blogInput['title'] ?? '')) === '') {
        http_response_code(422);
        echo json_encode(['success' => false, 'message' => 'Article title is required.']);
        exit;
    }

    $title = trim((string)$blogInput['title']);
    $id = trim((string)($blogInput['id'] ?: ('blog-' . time())));
    $slug = slugify((string)($blogInput['slug'] ?: $title));
    if (in_array($slug, RESERVED_SLUGS, true)) {
        $slug .= '-article';
    }

    $blogs = loadBlogs();
    foreach ($blogs as $existingItem) {
        if (($existingItem['slug'] ?? '') === $slug && ($existingItem['id'] ?? '') !== $id) {
            $slug .= '-' . substr((string)time(), -4);
            break;
        }
    }

    $publishDate = trim((string)($blogInput['publishDate'] ?: date('Y-m-d')));
    $blogInput['id'] = $id;
    $blogInput['slug'] = $slug;
    $blogInput['title'] = $title;
    $blogInput['subtitle'] = trim((string)($blogInput['subtitle'] ?? ''));
    $blogInput['category'] = trim((string)($blogInput['category'] ?: 'Real Estate Insights'));
    $blogInput['publishDate'] = $publishDate;
    $blogInput['displayDate'] = trim((string)($blogInput['displayDate'] ?: formatDisplayDate($publishDate)));
    $blogInput['readTime'] = trim((string)($blogInput['readTime'] ?: '5 min Read'));
    $blogInput['authorName'] = trim((string)($blogInput['authorName'] ?: 'Sri Karthikeya Developers'));
    $blogInput['coverImage'] = trim((string)($blogInput['coverImage'] ?: 'assets/images/twilight-villas.jpg'));
    $blogInput['coverImageAlt'] = trim((string)($blogInput['coverImageAlt'] ?: $title));
    $blogInput['coverImageCaption'] = trim((string)($blogInput['coverImageCaption'] ?? ''));
    $blogInput['introHtml'] = sanitizeHtml((string)($blogInput['introHtml'] ?? ''));
    $blogInput['conclusionHeading'] = trim((string)($blogInput['conclusionHeading'] ?: 'Conclusion'));
    $blogInput['conclusionHtml'] = sanitizeHtml((string)($blogInput['conclusionHtml'] ?? ''));
    if (is_array($blogInput['sections'] ?? null)) {
        foreach ($blogInput['sections'] as &$sec) {
            $sec['bodyHtml'] = sanitizeHtml((string)($sec['bodyHtml'] ?? ''));
        }
        unset($sec);
    } else {
        $blogInput['sections'] = [];
    }
    if (!is_array($blogInput['faqs'] ?? null)) $blogInput['faqs'] = [];
    if (!is_array($blogInput['keywords'] ?? null)) $blogInput['keywords'] = [];
    if (!is_array($blogInput['references'] ?? null)) $blogInput['references'] = [];
    $blogInput['metaTitle'] = trim((string)($blogInput['metaTitle'] ?: ($title . ' | Sri Karthikeya Developers')));
    $blogInput['metaDescription'] = trim((string)($blogInput['metaDescription'] ?: $blogInput['subtitle']));
    $blogInput['status'] = ($blogInput['status'] ?? 'published') === 'draft' ? 'draft' : 'published';
    $blogInput['updatedAt'] = gmdate('c');

    $found = false;
    foreach ($blogs as &$existing) {
        if (($existing['id'] ?? '') === $blogInput['id']) {
            $existing = $blogInput;
            $found = true;
            break;
        }
    }
    unset($existing);
    if (!$found) array_unshift($blogs, $blogInput);

    saveBlogsData($blogs);
    $blogs = loadBlogs();
    rebuildBlogsHtml($blogs);
    rebuildSitemapXml($blogs);

    echo json_encode([
        'success' => true,
        'message' => $blogInput['status'] === 'published'
            ? 'Article published live and blogs.html updated.'
            : 'Draft saved safely.',
        'blog' => $blogInput,
        'blogs' => $blogs,
    ]);
    exit;
}

if ($action === 'delete') {
    $id = (string)($payload['id'] ?? '');
    $blogs = array_values(array_filter(loadBlogs(), function ($b) use ($id) {
        return ($b['id'] ?? '') !== $id && ($b['slug'] ?? '') !== $id;
    }));
    saveBlogsData($blogs);
    rebuildBlogsHtml($blogs);
    rebuildSitemapXml($blogs);
    echo json_encode(['success' => true, 'message' => 'Article deleted.', 'blogs' => $blogs]);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Unknown CMS action.']);
