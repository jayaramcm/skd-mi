const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CMS_ADMIN_EMAIL = 'sales@karthikeya.net';
const CMS_ADMIN_PASS = 'skd@2026';
const CMS_TOKEN_SECRET = 'skd_blog_studio_2026_token_secret_9526456789';

const SITE_URL = 'https://www.karthikeya.net';
const RESERVED_SLUGS = new Set([
  'index', 'about', 'ongoing-projects', 'completed-projects', 'blogs',
  'contact-us', 'privacy-policy', 'terms-and-conditions', 'admin',
  'api', 'data', 'assets', 'scripts', 'sitemap', 'robots', 'mailer', 'cms_api',
]);

function getExpectedToken() {
  return crypto
    .createHash('sha256')
    .update(`${CMS_ADMIN_EMAIL}:${CMS_ADMIN_PASS}:${CMS_TOKEN_SECRET}`)
    .digest('hex');
}

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function slugify(text = '') {
  const s = String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || `blog-post-${Date.now()}`;
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  try {
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return isoDate;
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `${day} ${month}, ${year}`;
  } catch (_) {
    return isoDate;
  }
}

/**
 * Server-side HTML sanitization (defence in depth alongside client Sanitizer API).
 * Removes executable tags, inline event handlers, and javascript:/data: URLs.
 */
function sanitizeHtml(html = '') {
  return String(html || '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|form|input|button|textarea)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html):[^"']*\2/gi, '$1="#"');
}

function sanitizeBlogRecord(blogInput = {}, existingBlogs = []) {
  const title = String(blogInput.title || '').trim();
  const id = String(blogInput.id || `blog-${Date.now()}`).trim();
  let slug = slugify(blogInput.slug || title);
  if (RESERVED_SLUGS.has(slug)) {
    slug = `${slug}-article`;
  }
  if (Array.isArray(existingBlogs) && existingBlogs.some((b) => b.slug === slug && b.id !== id)) {
    slug = `${slug}-${String(Date.now()).slice(-4)}`;
  }
  const publishDate = String(blogInput.publishDate || new Date().toISOString().slice(0, 10)).trim();
  const displayDate = String(blogInput.displayDate || formatDisplayDate(publishDate)).trim();
  const subtitle = String(blogInput.subtitle || '').trim();

  const sections = Array.isArray(blogInput.sections)
    ? blogInput.sections
        .filter((s) => s && (String(s.heading || '').trim() || String(s.bodyHtml || '').trim()))
        .map((s, idx) => {
          const heading = String(s.heading || `Section ${idx + 1}`).trim();
          return {
            id: slugify(s.id || heading).slice(0, 48) || `section-${idx + 1}`,
            heading,
            tocTitle: String(s.tocTitle || (heading.length > 42 ? `${heading.slice(0, 42)}...` : heading)).trim(),
            bodyHtml: sanitizeHtml(s.bodyHtml || ''),
          };
        })
    : [];

  const faqs = Array.isArray(blogInput.faqs)
    ? blogInput.faqs
        .filter((f) => f && String(f.question || '').trim())
        .map((f) => ({
          question: String(f.question || '').trim(),
          answer: String(f.answer || '').trim(),
        }))
    : [];

  const keywords = Array.isArray(blogInput.keywords)
    ? blogInput.keywords.map((k) => String(k || '').trim()).filter(Boolean)
    : String(blogInput.keywords || '')
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

  const references = Array.isArray(blogInput.references)
    ? blogInput.references.map((r) => String(r || '').trim()).filter(Boolean)
    : String(blogInput.references || '')
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean);

  const contactCta = blogInput.contactCta && typeof blogInput.contactCta === 'object'
    ? {
        heading: String(blogInput.contactCta.heading || 'Contact Sri Karthikeya Developers').trim(),
        body: String(blogInput.contactCta.body || '').trim(),
        bullets: Array.isArray(blogInput.contactCta.bullets)
          ? blogInput.contactCta.bullets.map((b) => String(b || '').trim()).filter(Boolean)
          : [],
      }
    : {
        heading: 'Contact Sri Karthikeya Developers',
        body: 'If you are looking for luxury villas or premium residential projects in Hyderabad, connect with our sales team to explore Rock Palms – Abound Serenity at Dundigal.',
        bullets: [
          'Phone: +91 952 645 6789 / +91 863 777 4777',
          'Email: sales@karthikeya.net',
          'Site Office: Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401',
        ],
      };

  const status = blogInput.status === 'draft' ? 'draft' : 'published';

  return {
    id,
    slug,
    title,
    subtitle,
    category: String(blogInput.category || 'Real Estate Insights').trim(),
    publishDate,
    displayDate,
    readTime: String(blogInput.readTime || '5 min Read').trim(),
    authorName: String(blogInput.authorName || 'Sri Karthikeya Developers').trim(),
    coverImage: String(blogInput.coverImage || 'assets/images/twilight-villas.jpg').trim(),
    coverImageAlt: String(blogInput.coverImageAlt || title).trim(),
    coverImageCaption: String(blogInput.coverImageCaption || '').trim(),
    introHtml: sanitizeHtml(blogInput.introHtml || ''),
    sections,
    conclusionHeading: String(blogInput.conclusionHeading || 'Conclusion').trim(),
    conclusionHtml: sanitizeHtml(blogInput.conclusionHtml || ''),
    includeContactCta: Boolean(blogInput.includeContactCta),
    contactCta,
    faqsHeading: String(blogInput.faqsHeading || 'Frequently Asked Questions').trim(),
    faqs,
    references,
    metaTitle: String(blogInput.metaTitle || `${title} | Sri Karthikeya Developers`).trim(),
    metaDescription: String(blogInput.metaDescription || subtitle).trim(),
    keywords,
    status,
    updatedAt: new Date().toISOString(),
  };
}

function buildBlogCardsHtml(blogs) {
  const published = blogs
    .filter((b) => (b.status || 'published') === 'published')
    .sort((a, b) => String(b.publishDate || '').localeCompare(String(a.publishDate || '')));

  return published
    .map((blog, idx) => {
      const priorityAttr = idx < 3 ? 'fetchpriority="high"' : 'loading="lazy"';
      const slug = esc(blog.slug);
      const title = esc(blog.title);
      const alt = esc(blog.coverImageAlt || blog.title);
      const img = esc(blog.coverImage || 'assets/images/twilight-villas.jpg');
      const isoDate = esc(blog.publishDate || '');
      const displayDate = esc(blog.displayDate || formatDisplayDate(blog.publishDate));
      const readTime = esc(blog.readTime || '5 min Read');

      return `            <!-- Blog ${idx + 1} (${displayDate}) -->
            <article class="blog-card" data-blog-index="${idx}" data-blog-slug="${slug}">
              <a href="?slug=${slug}" class="blog-card__media" data-open-blog="${slug}">
                <img
                  src="${img}"
                  alt="${alt}"
                  width="1600"
                  height="1066"
                  ${priorityAttr}
                  decoding="async"
                >
              </a>
              <div class="blog-card__body">
                <div class="blog-card__meta">
                  <time datetime="${isoDate}">${displayDate}</time>
                  <span>${readTime}</span>
                </div>
                <h2 class="blog-card__title">
                  <a href="?slug=${slug}" data-open-blog="${slug}">
                    ${title}
                  </a>
                </h2>
                <div class="blog-card__footer">
                  <a
                    href="?slug=${slug}"
                    class="btn btn--outline-red btn--pill"
                    data-open-blog="${slug}"
                  >
                    Read More
                  </a>
                </div>
              </div>
            </article>`;
    })
    .join('\n\n');
}

function rebuildBlogsHtml(rootDir, blogs) {
  const blogsHtmlPath = path.join(rootDir, 'blogs.html');
  if (!fs.existsSync(blogsHtmlPath)) return false;

  const html = fs.readFileSync(blogsHtmlPath, 'utf8');
  const startMarker = '<!-- CMS_BLOG_CARDS_START -->';
  const endMarker = '<!-- CMS_BLOG_CARDS_END -->';
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);

  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    return false;
  }

  const cardsHtml = buildBlogCardsHtml(blogs);
  const updated =
    html.slice(0, startIdx + startMarker.length) +
    '\n' +
    cardsHtml +
    '\n            ' +
    html.slice(endIdx);

  fs.writeFileSync(blogsHtmlPath, updated, 'utf8');
  return true;
}

function rebuildSitemapXml(rootDir, blogs) {
  const today = new Date().toISOString().slice(0, 10);
  const staticPages = [
    { loc: `${SITE_URL}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${SITE_URL}/about`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${SITE_URL}/our-projects/ongoing`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${SITE_URL}/our-projects/completed`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${SITE_URL}/blogs`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${SITE_URL}/contact-us`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${SITE_URL}/privacy-policy`, priority: '0.3', changefreq: 'yearly' },
    { loc: `${SITE_URL}/terms-and-conditions`, priority: '0.3', changefreq: 'yearly' },
  ];

  const published = blogs
    .filter((b) => (b.status || 'published') === 'published')
    .sort((a, b) => String(b.publishDate || '').localeCompare(String(a.publishDate || '')));

  const blogEntries = published.map((b) => ({
    loc: `${SITE_URL}/blogs?slug=${encodeURIComponent(b.slug)}`,
    lastmod: b.publishDate || today,
    priority: '0.7',
    changefreq: 'monthly',
  }));

  const urlsXml = [...staticPages, ...blogEntries]
    .map(
      (entry) => `  <url>
    <loc>${esc(entry.loc)}</loc>
    <lastmod>${esc(entry.lastmod || today)}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;
  fs.writeFileSync(path.join(rootDir, 'sitemap.xml'), xml, 'utf8');
}

function rebuildAllStaticFiles(rootDir, blogs) {
  rebuildBlogsHtml(rootDir, blogs);
  rebuildSitemapXml(rootDir, blogs);
}

function listAvailableMedia(rootDir) {
  const dirs = [
    { rel: 'assets/images/blogs', group: 'Uploaded Blog Covers' },
    { rel: 'assets/images', group: 'SKD Project Gallery' },
  ];
  const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
  const items = [];
  const seen = new Set();

  for (const d of dirs) {
    const full = path.join(rootDir, d.rel);
    if (!fs.existsSync(full)) continue;
    for (const file of fs.readdirSync(full)) {
      const ext = path.extname(file).toLowerCase();
      if (!allowedExts.has(ext)) continue;
      if (file.startsWith('fp-') || file.startsWith('aerial-map-')) continue;
      const relPath = `${d.rel}/${file}`;
      if (seen.has(relPath)) continue;
      seen.add(relPath);
      items.push({
        path: relPath,
        name: file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        group: d.group,
      });
    }
  }
  return items;
}

module.exports = {
  CMS_ADMIN_EMAIL,
  CMS_ADMIN_PASS,
  getExpectedToken,
  esc,
  slugify,
  formatDisplayDate,
  sanitizeHtml,
  sanitizeBlogRecord,
  rebuildBlogsHtml,
  rebuildSitemapXml,
  rebuildAllStaticFiles,
  listAvailableMedia,
};
