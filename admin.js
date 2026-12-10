/* ==========================================================================
   SKD EDITORIAL BLOG STUDIO — CLIENT APPLICATION
   Modern Web Guidance:
   - Native <dialog> modals + closedby="any" pointer fallback
   - popover="manual" accessible toast notifications + ariaNotify fallback
   - :user-invalid + synced aria-invalid / aria-describedby validation
   - Sanitizer API (setHTML / Document.parseHTML) with safe allowlist fallback
   ========================================================================== */

const EXPECTED_EMAIL = 'sales@karthikeya.net';
const EXPECTED_PASS = 'skd@2026';
const LOCAL_STORAGE_TOKEN_KEY = 'skd_blog_studio_token';
const LOCAL_STORAGE_BACKUP_KEY = 'skd_blog_studio_blogs_v1';

const FALLBACK_GALLERY = [
  { path: 'assets/images/twilight-villas.jpg', name: 'Twilight Villas Elevation', group: 'SKD Project Gallery' },
  { path: 'assets/images/villa-elevation-2.jpg', name: 'Villa Elevation Front', group: 'SKD Project Gallery' },
  { path: 'assets/images/hero-1.jpg', name: 'Rock Palms Hero View', group: 'SKD Project Gallery' },
  { path: 'assets/images/club-house.jpg', name: 'Three-Level Club House', group: 'SKD Project Gallery' },
  { path: 'assets/images/trees-landscapes.jpg', name: 'Landscaped Parks & Greenery', group: 'SKD Project Gallery' },
  { path: 'assets/images/best-location.jpg', name: 'Dundigal ORR Connectivity', group: 'SKD Project Gallery' },
  { path: 'assets/images/perfect-designs.jpg', name: 'Contemporary Villa Design', group: 'SKD Project Gallery' },
  { path: 'assets/images/highlight-amenities.jpg', name: 'Swimming Pool & Clubhouse', group: 'SKD Project Gallery' },
  { path: 'assets/images/school-bus-bay.jpg', name: 'Grand Entrance Portal', group: 'SKD Project Gallery' },
  { path: 'assets/images/nature-into-home.jpg', name: 'Sunlit Villa Interiors', group: 'SKD Project Gallery' },
];

let apiBase = 'cms_api.php';
let isServerConnected = false;
let cmsToken = localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY) || '';
let allBlogs = [];
let currentEditingId = null;
let isDirty = false;
let savedSelectionRange = null;

// ============================================================================
// 1. SAFE HTML SANITIZATION (MWG sanitize-untrusted-html + Allowlist Fallback)
// ============================================================================
const ALLOWED_ARTICLE_TAGS = new Set([
  'P', 'H2', 'H3', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'A', 'BLOCKQUOTE', 'BR',
]);

function sanitizeArticleHtml(rawHtml = '') {
  const input = String(rawHtml || '');
  if ('parseHTML' in Document) {
    try {
      const doc = Document.parseHTML(input, {
        sanitizer: {
          elements: ['html', 'body', 'p', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'a', 'blockquote', 'br'],
          attributes: ['href', 'target', 'rel'],
        },
      });
      if (doc && doc.body) {
        return doc.body.innerHTML;
      }
    } catch (_) {
      // Fall through to deterministic DOM allowlist sanitizer
    }
  }

  const template = document.createElement('template');
  template.innerHTML = input;

  const cleanNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return document.createDocumentFragment();
    }

    const tag = node.tagName.toUpperCase();
    if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH'].includes(tag)) {
      return document.createDocumentFragment();
    }

    if (!ALLOWED_ARTICLE_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      Array.from(node.childNodes).forEach((child) => frag.appendChild(cleanNode(child)));
      return frag;
    }

    const outTag = tag === 'B' ? 'strong' : tag === 'I' ? 'em' : tag.toLowerCase();
    const el = document.createElement(outTag);

    if (outTag === 'a') {
      const href = (node.getAttribute('href') || '').trim();
      if (/^(https?:\/\/|mailto:|tel:|\/|#|[a-z0-9._-]+\.html)/i.test(href)) {
        el.setAttribute('href', href);
        if (node.getAttribute('target') === '_blank') {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      }
    }

    Array.from(node.childNodes).forEach((child) => el.appendChild(cleanNode(child)));
    return el;
  };

  const out = document.createElement('div');
  Array.from(template.content.childNodes).forEach((child) => out.appendChild(cleanNode(child)));
  return out.innerHTML;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function slugifyText(text = '') {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleDateString('en-US', { month: 'long' });
  return `${day} ${month}, ${d.getFullYear()}`;
}

// ============================================================================
// 2. ACCESSIBLE POPOVER TOAST NOTIFICATIONS (popover="manual" + ariaNotify)
// ============================================================================
const toastRegion = document.getElementById('toastRegion');
const srAnnouncer = document.getElementById('sr-announcer');

function announceText(message) {
  if (typeof document.ariaNotify === 'function') {
    document.ariaNotify(message);
    return;
  }
  if (!srAnnouncer) return;
  srAnnouncer.textContent = '';
  setTimeout(() => {
    srAnnouncer.textContent = message;
  }, 60);
}

function showToast(message) {
  const openModal = document.querySelector('dialog:modal');
  if (openModal) {
    announceText(message);
    return;
  }

  const toast = document.createElement('div');
  toast.className = 'studio-toast';
  toast.setAttribute('popover', 'manual');

  const msgSpan = document.createElement('span');
  msgSpan.className = 'studio-toast__msg';
  msgSpan.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'studio-toast__close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = '×';

  const dismiss = () => {
    try {
      if (typeof toast.hidePopover === 'function') toast.hidePopover();
    } catch (_) {}
    toast.remove();
  };

  closeBtn.addEventListener('click', dismiss);
  toast.append(msgSpan, closeBtn);
  toastRegion.appendChild(toast);

  try {
    if (typeof toast.showPopover === 'function') toast.showPopover();
    else toast.classList.add(':popover-open');
  } catch (_) {
    toast.classList.add(':popover-open');
  }

  announceText(message);

  let timer = setTimeout(dismiss, 4200);
  toast.addEventListener('focusin', () => clearTimeout(timer));
  toast.addEventListener('focusout', () => {
    timer = setTimeout(dismiss, 2200);
  });
}

// ============================================================================
// 3. DIALOG LIGHT-DISMISS FALLBACK (MWG dialog guide for Safari)
// ============================================================================
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }
}

// ============================================================================
// 4. ACCESSIBLE FORM VALIDATION SYNC (:user-invalid + aria-invalid/describedby)
// ============================================================================
const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
const dirtyControls = new WeakMap();

function linkFieldError(el, show) {
  const errId = el.dataset.error;
  if (!errId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errId);
  if (show) ids.push(errId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function syncFieldValidity(el, forceCheck = false) {
  if (!el.matches?.('input, textarea, select') || !el.willValidate) return;
  const invalid = supportsUserInvalid
    ? (forceCheck ? !el.validity.valid : el.matches(':user-invalid'))
    : (forceCheck || Boolean(dirtyControls.get(el)?.blurred)) && !el.validity.valid;

  el.classList.toggle('user-invalid-fallback', invalid);
  el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
  linkFieldError(el, invalid);
}

document.addEventListener('blur', (e) => {
  const t = e.target;
  if (!t.matches?.('input, textarea, select')) return;
  const st = dirtyControls.get(t) || { edited: false, blurred: false };
  st.blurred = true;
  dirtyControls.set(t, st);
  if (st.edited || supportsUserInvalid) syncFieldValidity(t);
}, true);

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.matches?.('input, textarea, select')) return;
  const st = dirtyControls.get(t) || { edited: false, blurred: false };
  st.edited = true;
  dirtyControls.set(t, st);
  if (t.getAttribute('aria-invalid') === 'true') syncFieldValidity(t);
});

// ============================================================================
// 5. CMS API CLIENT (PHP / Local Node Server / Graceful Offline Fallback)
// ============================================================================
async function tryFetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  const trimmed = text.trim();
  if (trimmed.startsWith('<?php') || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    throw new Error('Static/non-JSON endpoint');
  }
  return JSON.parse(trimmed);
}

function updateConnectionPill(live) {
  isServerConnected = live;
  const pill = document.getElementById('connectionModePill');
  if (!pill) return;
  if (live) {
    pill.textContent = 'Live Server Connected';
    pill.className = 'studio-mode-pill is-live';
  } else {
    pill.textContent = 'Local Browser Mode';
    pill.className = 'studio-mode-pill is-offline';
  }
}

async function apiCall(action, payload = {}) {
  const candidates = [apiBase, '/api/cms', 'http://localhost:8080/cms_api.php'];
  for (const base of candidates) {
    try {
      const data = await tryFetchJson(`${base}?action=${encodeURIComponent(action)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CMS-Token': cmsToken,
        },
        body: JSON.stringify({ action, token: cmsToken, ...payload }),
      });
      apiBase = base;
      updateConnectionPill(true);
      return data;
    } catch (_) {
      // Try next candidate
    }
  }

  // Graceful fallback when running without PHP / Node server
  updateConnectionPill(false);

  if (action === 'login') {
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '').trim();
    if (email === EXPECTED_EMAIL.toLowerCase() && password === EXPECTED_PASS) {
      return { success: true, token: 'local_preview_session_token' };
    }
    return { success: false, message: 'Invalid email or password.' };
  }

  if (action === 'list') {
    const cached = localStorage.getItem(LOCAL_STORAGE_BACKUP_KEY);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length) {
          return { success: true, blogs: parsed };
        }
      } catch (_) {}
    }
    try {
      const fresh = await tryFetchJson('data/blogs.json');
      return { success: true, blogs: Array.isArray(fresh) ? fresh : [] };
    } catch (_) {
      return { success: true, blogs: [] };
    }
  }

  if (action === 'list_media') {
    return { success: true, media: FALLBACK_GALLERY };
  }

  if (action === 'upload_image') {
    return { success: true, path: payload.dataUrl };
  }

  if (action === 'save') {
    const blog = payload.blog;
    const idx = allBlogs.findIndex((b) => b.id === blog.id);
    if (idx >= 0) allBlogs[idx] = blog;
    else allBlogs.unshift(blog);
    allBlogs.sort((a, b) => String(b.publishDate || '').localeCompare(String(a.publishDate || '')));
    localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, JSON.stringify(allBlogs));
    return {
      success: true,
      blog,
      blogs: allBlogs,
      message: 'Saved in browser mode. Use Export JSON or start server.js to write to disk.',
    };
  }

  if (action === 'delete') {
    allBlogs = allBlogs.filter((b) => b.id !== payload.id && b.slug !== payload.id);
    localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, JSON.stringify(allBlogs));
    return { success: true, blogs: allBlogs, message: 'Deleted in browser mode.' };
  }

  return { success: false, message: 'Action unavailable offline.' };
}

// ============================================================================
// 6. SEO READINESS SCORING ENGINE
// ============================================================================
function evaluateSeo(blog) {
  const titleLen = String(blog.metaTitle || blog.title || '').trim().length;
  const descLen = String(blog.metaDescription || blog.subtitle || '').trim().length;
  const altOk = String(blog.coverImageAlt || '').trim().length >= 12;
  const sectionsOk = Array.isArray(blog.sections) && blog.sections.length >= 2;
  const keywordsOrFaqOk =
    (Array.isArray(blog.keywords) && blog.keywords.length >= 2) ||
    (Array.isArray(blog.faqs) && blog.faqs.length >= 1);

  const checks = [
    {
      label: `Meta title set (${titleLen}/60 chars — aim for 35–65)`,
      pass: titleLen >= 30 && titleLen <= 68,
    },
    {
      label: `Meta description set (${descLen}/160 chars — aim for 110–165)`,
      pass: descLen >= 100 && descLen <= 170,
    },
    {
      label: 'Descriptive cover image alt text included',
      pass: altOk,
    },
    {
      label: 'Structured with 2+ H2 article sections',
      pass: sectionsOk,
    },
    {
      label: 'Focus keywords or FAQ schema questions added',
      pass: keywordsOrFaqOk,
    },
  ];

  const passed = checks.filter((c) => c.pass).length;
  const score = Math.round((passed / checks.length) * 100);
  return { score, checks };
}

// ============================================================================
// 7. AUTHENTICATION & INITIALIZATION
// ============================================================================
const loginView = document.getElementById('loginView');
const cmsMainView = document.getElementById('cmsMainView');
const logoutBtn = document.getElementById('logoutBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const blogListView = document.getElementById('blogListView');
const blogEditorView = document.getElementById('blogEditorView');

document.getElementById('togglePasswordBtn').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  const input = document.getElementById('loginPassword');
  const nextVisible = input.type === 'password';
  input.type = nextVisible ? 'text' : 'password';
  btn.setAttribute('aria-pressed', String(nextVisible));
  btn.setAttribute('aria-label', nextVisible ? 'Hide password' : 'Show password');
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const emailEl = document.getElementById('loginEmail');
  const passEl = document.getElementById('loginPassword');
  const banner = document.getElementById('loginFormError');
  banner.hidden = true;

  syncFieldValidity(emailEl, true);
  syncFieldValidity(passEl, true);
  if (!form.checkValidity()) {
    form.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  const submitBtn = document.getElementById('loginSubmitBtn');
  submitBtn.disabled = true;
  const res = await apiCall('login', {
    email: emailEl.value.trim(),
    password: passEl.value.trim(),
  });
  submitBtn.disabled = false;

  if (res.success && res.token) {
    cmsToken = res.token;
    localStorage.setItem(LOCAL_STORAGE_TOKEN_KEY, cmsToken);
    await initStudio();
    showToast('Welcome to SKD Editorial Blog Studio.');
  } else {
    banner.textContent = res.message || 'Invalid email or password.';
    banner.hidden = false;
    passEl.focus();
  }
});

logoutBtn.addEventListener('click', () => {
  cmsToken = '';
  localStorage.removeItem(LOCAL_STORAGE_TOKEN_KEY);
  initStudio();
  showToast('Signed out of Blog Studio.');
});

async function initStudio() {
  const signedIn = Boolean(cmsToken);
  loginView.hidden = signedIn;
  cmsMainView.hidden = !signedIn;
  logoutBtn.hidden = !signedIn;
  exportJsonBtn.hidden = !signedIn;

  const listRes = await apiCall('list');
  allBlogs = Array.isArray(listRes.blogs) ? listRes.blogs : [];

  if (signedIn) {
    blogEditorView.hidden = true;
    blogListView.hidden = false;
    populateCategoryFilter();
    renderDashboard();
  }
}

// ============================================================================
// 8. DASHBOARD: KPIs, SEARCH, FILTERS, SORT & ACTIONS
// ============================================================================
function populateCategoryFilter() {
  const select = document.getElementById('categoryFilterSelect');
  const current = select.value || 'all';
  const categories = [...new Set(allBlogs.map((b) => b.category || 'Real Estate Insights'))].sort();
  select.innerHTML = '<option value="all">All Topics</option>';
  categories.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    select.appendChild(opt);
  });
  if (categories.includes(current)) select.value = current;
}

function updateKpis() {
  const published = allBlogs.filter((b) => (b.status || 'published') === 'published').length;
  const drafts = allBlogs.length - published;
  const seoReady = allBlogs.filter((b) => evaluateSeo(b).score >= 80).length;

  document.getElementById('kpiTotal').textContent = String(allBlogs.length);
  document.getElementById('kpiPublished').textContent = String(published);
  document.getElementById('kpiDrafts').textContent = String(drafts);
  document.getElementById('kpiSeoReady').textContent = String(seoReady);
}

function renderDashboard() {
  updateKpis();

  const query = document.getElementById('searchBlogsInput').value.trim().toLowerCase();
  const statusFilter = document.querySelector('input[name="statusFilter"]:checked')?.value || 'all';
  const categoryFilter = document.getElementById('categoryFilterSelect').value || 'all';
  const sortBy = document.getElementById('sortBlogsSelect').value || 'newest';

  let filtered = allBlogs.filter((blog) => {
    const status = blog.status || 'published';
    if (statusFilter !== 'all' && status !== statusFilter) return false;
    if (categoryFilter !== 'all' && (blog.category || 'Real Estate Insights') !== categoryFilter) return false;
    if (query) {
      const hay = [
        blog.title,
        blog.slug,
        blog.category,
        blog.subtitle,
        ...(Array.isArray(blog.keywords) ? blog.keywords : []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  filtered = [...filtered].sort((a, b) => {
    if (sortBy === 'oldest') return String(a.publishDate || '').localeCompare(String(b.publishDate || ''));
    if (sortBy === 'title') return String(a.title || '').localeCompare(String(b.title || ''));
    if (sortBy === 'seo') return evaluateSeo(b).score - evaluateSeo(a).score;
    return String(b.publishDate || '').localeCompare(String(a.publishDate || ''));
  });

  const resultsText = document.getElementById('resultsCountText');
  resultsText.textContent = `Showing ${filtered.length} of ${allBlogs.length} article${allBlogs.length === 1 ? '' : 's'}`;

  const container = document.getElementById('postsListContainer');
  container.innerHTML = '';

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state"><strong>No matching articles found.</strong><p style="margin:0.4rem 0 0;">Try clearing your search filter or click <strong>Write New Article</strong>.</p></div>`;
    return;
  }

  filtered.forEach((blog) => {
    const status = blog.status || 'published';
    const { score } = evaluateSeo(blog);
    const secCount = Array.isArray(blog.sections) ? blog.sections.length : 0;
    const faqCount = Array.isArray(blog.faqs) ? blog.faqs.length : 0;
    const liveHref = `blogs.html?slug=${encodeURIComponent(blog.slug)}`;

    const card = document.createElement('article');
    card.className = 'post-card';
    card.dataset.blogId = blog.id;
    card.innerHTML = `
      <img src="${escapeHtml(blog.coverImage || 'assets/images/twilight-villas.jpg')}" alt="" class="post-card__img" loading="lazy">
      <div>
        <div class="post-card__badges">
          <span class="pill pill--${status}">${status === 'published' ? 'Published' : 'Draft'}</span>
          <span class="pill pill--topic">${escapeHtml(blog.category || 'Real Estate Insights')}</span>
          <span class="pill ${score >= 80 ? 'pill--seo-good' : 'pill--seo-warn'}">SEO ${score}%</span>
        </div>
        <h2 class="post-card__title">${escapeHtml(blog.title || 'Untitled Article')}</h2>
        <p class="post-card__meta">
          ${escapeHtml(blog.displayDate || formatDisplayDate(blog.publishDate))} &bull;
          ${escapeHtml(blog.readTime || '5 min Read')} &bull;
          ${secCount} Section${secCount === 1 ? '' : 's'} &bull;
          ${faqCount} FAQ${faqCount === 1 ? '' : 's'}
        </p>
        <a href="${liveHref}" target="_blank" rel="noopener noreferrer" class="post-card__slug">
          https://www.karthikeya.net/blogs?slug=${escapeHtml(blog.slug)} &nearr;
        </a>
      </div>
      <div class="post-card__actions">
        <button type="button" class="btn btn--primary btn--sm" data-action="edit" data-id="${escapeHtml(blog.id)}">Edit</button>
        <button type="button" class="btn btn--outline btn--sm" data-action="toggle-status" data-id="${escapeHtml(blog.id)}">${status === 'published' ? 'Unpublish' : 'Publish'}</button>
        <button type="button" class="btn btn--outline btn--sm" data-action="duplicate" data-id="${escapeHtml(blog.id)}">Duplicate</button>
        <button type="button" class="btn btn--danger btn--sm" data-action="delete" data-id="${escapeHtml(blog.id)}">Delete</button>
      </div>
    `;
    container.appendChild(card);
  });
}

['searchBlogsInput', 'categoryFilterSelect', 'sortBlogsSelect'].forEach((id) => {
  document.getElementById(id).addEventListener('input', renderDashboard);
  document.getElementById(id).addEventListener('change', renderDashboard);
});
document.querySelectorAll('input[name="statusFilter"]').forEach((r) => {
  r.addEventListener('change', renderDashboard);
});

// Delegated dashboard actions (zero inline onclick!)
document.getElementById('postsListContainer').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  const blog = allBlogs.find((b) => b.id === id);
  if (!blog) return;

  if (action === 'edit') {
    openEditor(blog.id);
    return;
  }

  if (action === 'duplicate') {
    const clone = structuredClone(blog);
    clone.id = `blog-${Date.now()}`;
    clone.title = `${blog.title} (Copy)`;
    clone.slug = `${blog.slug}-copy-${String(Date.now()).slice(-4)}`;
    clone.status = 'draft';
    clone.publishDate = new Date().toISOString().slice(0, 10);
    clone.displayDate = formatDisplayDate(clone.publishDate);
    const res = await apiCall('save', { blog: clone });
    if (res.success) {
      allBlogs = res.blogs || allBlogs;
      populateCategoryFilter();
      renderDashboard();
      showToast('Article duplicated as a Draft.');
    }
    return;
  }

  if (action === 'toggle-status') {
    const updated = structuredClone(blog);
    updated.status = (blog.status || 'published') === 'published' ? 'draft' : 'published';
    const res = await apiCall('save', { blog: updated });
    if (res.success) {
      allBlogs = res.blogs || allBlogs;
      renderDashboard();
      showToast(updated.status === 'published' ? 'Article published live.' : 'Article moved to Drafts.');
    }
    return;
  }

  if (action === 'delete') {
    const dialog = document.getElementById('confirmDeleteDialog');
    document.getElementById('deleteDialogBody').textContent = `Delete "${blog.title}"? This removes it from data/blogs.json and your live blogs page.`;
    dialog.returnValue = '';
    dialog.showModal();
    dialog.addEventListener(
      'close',
      async () => {
        const choice = dialog.returnValue;
        dialog.returnValue = '';
        if (choice !== 'delete') return;
        const res = await apiCall('delete', { id: blog.id });
        if (res.success) {
          allBlogs = res.blogs || allBlogs;
          populateCategoryFilter();
          renderDashboard();
          showToast(res.message || 'Article deleted.');
        }
      },
      { once: true }
    );
  }
});

// Export / Import JSON Backup
exportJsonBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(allBlogs, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `skd-blogs-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported data/blogs.json backup.');
});

document.getElementById('importJsonInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '[]'));
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
      for (const item of parsed) {
        if (item && item.title) {
          await apiCall('save', { blog: item });
        }
      }
      const listRes = await apiCall('list');
      allBlogs = listRes.blogs || allBlogs;
      populateCategoryFilter();
      renderDashboard();
      showToast(`Imported ${parsed.length} articles successfully.`);
    } catch (_) {
      showToast('Could not import file — please select a valid blogs.json array.');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

// ============================================================================
// 9. 4-STEP EDITORIAL STUDIO & TAB NAVIGATION
// ============================================================================
function setDirty(flag) {
  isDirty = flag;
  document.getElementById('unsavedIndicator').hidden = !flag;
}

function activateTab(tabId, focusHeading = false) {
  document.querySelectorAll('.step-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.editor-pane').forEach((pane) => {
    const active = pane.id === tabId;
    pane.hidden = !active;
    if (active && focusHeading) {
      pane.querySelector('.studio-card__title')?.focus();
    }
  });
  if (tabId === 'tab-seo') updateSeoAndPreviews();
}

document.querySelectorAll('.step-tab').forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab, false));
  btn.addEventListener('keydown', (e) => {
    const tabs = Array.from(document.querySelectorAll('.step-tab'));
    const i = tabs.indexOf(btn);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = tabs[(i + 1) % tabs.length];
      next.focus();
      activateTab(next.dataset.tab, false);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = tabs[(i - 1 + tabs.length) % tabs.length];
      prev.focus();
      activateTab(prev.dataset.tab, false);
    }
  });
});

document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activateTab(btn.dataset.gotoTab, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

// Visual Editor Helpers
const visualEditor = document.getElementById('visualEditor');

function blogToVisualHtml(blog) {
  if (!blog) {
    return `<p>Start with a clear, engaging introduction about Hyderabad luxury living or Dundigal real estate...</p>
<h2>1. First Key Insight</h2>
<p>Explain your primary point here. Use the formatting sidebar on the right to add <strong>bold emphasis</strong>, bullet points, or internal links:</p>
<ul><li>Prime connectivity to ORR Exit 5 and major Hyderabad IT corridors</li><li>HMDA &amp; RERA approved villa community planning</li><li>Thoughtfully landscaped parks and clubhouse lifestyle</li></ul>
<h2>2. Why Buyers Prefer Dundigal</h2>
<p>Continue expanding your article with helpful, trustworthy insights for homebuyers...</p>`;
  }
  let html = blog.introHtml || '';
  if (Array.isArray(blog.sections)) {
    blog.sections.forEach((sec) => {
      if (sec.heading) html += `<h2>${escapeHtml(sec.heading)}</h2>`;
      if (sec.bodyHtml) html += sec.bodyHtml;
    });
  }
  return sanitizeArticleHtml(html);
}

function parseVisualEditorContent() {
  const clone = document.createElement('div');
  clone.innerHTML = sanitizeArticleHtml(visualEditor.innerHTML);

  const introNodes = [];
  const sections = [];
  let current = null;

  Array.from(clone.childNodes).forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'H2') {
      const heading = node.textContent.trim();
      if (heading) {
        current = {
          id: slugifyText(heading).slice(0, 48) || `section-${sections.length + 1}`,
          heading,
          tocTitle: heading.length > 42 ? `${heading.slice(0, 42)}...` : heading,
          bodyHtml: '',
        };
        sections.push(current);
      }
      return;
    }

    let chunk = '';
    if (node.nodeType === Node.ELEMENT_NODE) {
      chunk = node.outerHTML;
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
      chunk = `<p>${escapeHtml(node.textContent.trim())}</p>`;
    }
    if (chunk) {
      if (!current) introNodes.push(chunk);
      else current.bodyHtml += chunk;
    }
  });

  return {
    introHtml: introNodes.join('\n'),
    sections,
  };
}

function refreshWriterMetricsAndOutline() {
  const text = (visualEditor.textContent || '').trim();
  const words = text ? text.split(/\s+/).length : 0;
  const estMins = Math.max(1, Math.round(words / 210));
  const h2Nodes = Array.from(visualEditor.querySelectorAll('h2')).filter((h) => h.textContent.trim());

  document.getElementById('metricWords').textContent = String(words);
  document.getElementById('metricChars').textContent = String(text.length);
  document.getElementById('metricReadTime').textContent = `${estMins} min`;
  document.getElementById('metricSections').textContent = String(h2Nodes.length);

  const outlineBox = document.getElementById('autoTocChips');
  outlineBox.innerHTML = '';

  if (!h2Nodes.length) {
    const empty = document.createElement('span');
    empty.className = 'field__hint';
    empty.textContent = 'Add H2 headings to build your live outline.';
    outlineBox.appendChild(empty);
    return;
  }

  h2Nodes.forEach((h2, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'outline-btn';
    const label = h2.textContent.trim();
    btn.textContent = `${idx + 1}. ${label.length > 32 ? `${label.slice(0, 32)}...` : label}`;
    btn.addEventListener('click', () => {
      h2.scrollIntoView({ behavior: 'smooth', block: 'center' });
      visualEditor.focus();
    });
    outlineBox.appendChild(btn);
  });
}

// Inspector formatting commands (preserve focus with mousedown preventDefault)
document.querySelectorAll('.tool-btn[data-cmd]').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    visualEditor.focus();
    document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
    refreshWriterMetricsAndOutline();
    setDirty(true);
  });
});

// Insert Link Dialog (Replaces window.prompt)
const linkDialog = document.getElementById('linkDialog');
document.getElementById('openLinkDialogBtn').addEventListener('mousedown', (e) => {
  e.preventDefault();
  const sel = window.getSelection();
  savedSelectionRange = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  document.getElementById('linkUrlInput').value = 'https://www.karthikeya.net/';
  document.getElementById('linkTextInput').value = sel ? sel.toString().trim() : '';
  linkDialog.showModal();
});

document.getElementById('linkDialogForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = document.getElementById('linkUrlInput').value.trim();
  const label = document.getElementById('linkTextInput').value.trim();
  const newTab = document.getElementById('linkNewTabInput').checked;
  if (!url) return;

  linkDialog.close();
  visualEditor.focus();
  const sel = window.getSelection();
  if (savedSelectionRange && sel) {
    sel.removeAllRanges();
    sel.addRange(savedSelectionRange);
  }

  const attrs = newTab ? ' target="_blank" rel="noopener noreferrer"' : '';
  const textToUse = label || (sel && sel.toString().trim()) || url;
  document.execCommand('insertHTML', false, `<a href="${escapeHtml(url)}"${attrs}>${escapeHtml(textToUse)}</a>`);
  setDirty(true);
});

// Clean Word / Google Docs Paste with MWG Sanitizer
visualEditor.addEventListener('paste', (e) => {
  e.preventDefault();
  const rawHtml = e.clipboardData?.getData('text/html');
  const rawText = e.clipboardData?.getData('text/plain') || '';
  if (rawHtml) {
    const clean = sanitizeArticleHtml(rawHtml);
    document.execCommand('insertHTML', false, clean);
  } else {
    const paras = rawText
      .split(/\r?\n\r?\n/)
      .map((p) => `<p>${escapeHtml(p).replace(/\r?\n/g, '<br>')}</p>`)
      .join('');
    document.execCommand('insertHTML', false, paras);
  }
  setTimeout(() => {
    refreshWriterMetricsAndOutline();
    setDirty(true);
  }, 30);
});

visualEditor.addEventListener('input', () => {
  refreshWriterMetricsAndOutline();
  setDirty(true);
});

document.getElementById('autoReadTimeBtn').addEventListener('click', () => {
  const words = (visualEditor.textContent || '').trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 210));
  document.getElementById('editReadTime').value = `${mins} min Read`;
  setDirty(true);
  showToast(`Reading time set to ${mins} min Read.`);
});

// Contact CTA toggle
document.getElementById('editIncludeCta').addEventListener('change', (e) => {
  document.getElementById('ctaFieldsWrap').hidden = !e.target.checked;
  setDirty(true);
});

// ============================================================================
// 10. COVER PHOTO UPLOAD (CLICK, DRAG & DROP, AND SKD MEDIA GALLERY)
// ============================================================================
function setCoverImage(pathStr) {
  document.getElementById('editImage').value = pathStr;
  document.getElementById('editImagePreview').src = pathStr;
  document.getElementById('ogPreviewImg').src = pathStr;
  setDirty(true);
}

async function handleCoverFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please choose a JPG, PNG, or WebP image file.');
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    showToast('Image file must be smaller than 8 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const res = await apiCall('upload_image', {
      fileName: file.name,
      dataUrl: reader.result,
    });
    if (res.success && res.path) {
      setCoverImage(res.path);
      showToast('Cover photo uploaded successfully.');
    } else {
      showToast(res.message || 'Image upload failed.');
    }
  };
  reader.readAsDataURL(file);
}

document.getElementById('imageFileInput').addEventListener('change', (e) => {
  handleCoverFile(e.target.files?.[0]);
  e.target.value = '';
});

const coverDropZone = document.getElementById('coverDropZone');
['dragenter', 'dragover'].forEach((evt) => {
  coverDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    coverDropZone.classList.add('is-dragover');
  });
});
['dragleave', 'drop'].forEach((evt) => {
  coverDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    coverDropZone.classList.remove('is-dragover');
  });
});
coverDropZone.addEventListener('drop', (e) => {
  handleCoverFile(e.dataTransfer?.files?.[0]);
});

document.getElementById('editImage').addEventListener('input', (e) => {
  const v = e.target.value.trim();
  if (v) {
    document.getElementById('editImagePreview').src = v;
    document.getElementById('ogPreviewImg').src = v;
  }
  setDirty(true);
});

// Media Gallery Dialog
const mediaGalleryDialog = document.getElementById('mediaGalleryDialog');
document.getElementById('openMediaGalleryBtn').addEventListener('click', async () => {
  const grid = document.getElementById('mediaGalleryGrid');
  grid.innerHTML = '<p class="field__hint">Loading SKD project gallery...</p>';
  mediaGalleryDialog.showModal();

  const res = await apiCall('list_media');
  const items = Array.isArray(res.media) && res.media.length ? res.media : FALLBACK_GALLERY;
  grid.innerHTML = '';
  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'media-tile';
    btn.innerHTML = `
      <img src="${escapeHtml(item.path)}" alt="${escapeHtml(item.name)}" loading="lazy">
      <span class="media-tile__name">${escapeHtml(item.name)}</span>
    `;
    btn.addEventListener('click', () => {
      setCoverImage(item.path);
      mediaGalleryDialog.close();
      showToast(`Cover image updated to ${item.name}.`);
    });
    grid.appendChild(btn);
  });
});

// ============================================================================
// 11. FAQ BUILDER (ADD, REORDER UP/DOWN, REMOVE)
// ============================================================================
const faqsContainer = document.getElementById('faqsContainer');

function renumberFaqCards() {
  const cards = Array.from(faqsContainer.querySelectorAll('.faq-card'));
  cards.forEach((card, i) => {
    card.querySelector('.faq-card__num').textContent = `Question #${i + 1}`;
    card.querySelector('[data-faq-move="up"]').disabled = i === 0;
    card.querySelector('[data-faq-move="down"]').disabled = i === cards.length - 1;
  });
  const filledCount = cards.filter((c) => c.querySelector('.faq-q').value.trim()).length;
  document.getElementById('faqTabCount').textContent = String(filledCount || cards.length);
  updateSeoAndPreviews();
}

function appendFaqCard(faq = {}) {
  const card = document.createElement('div');
  card.className = 'faq-card';
  card.innerHTML = `
    <div class="faq-card__head">
      <span class="faq-card__num">Question</span>
      <div class="faq-card__controls">
        <button type="button" class="btn btn--outline btn--sm" data-faq-move="up" aria-label="Move question up">&uarr;</button>
        <button type="button" class="btn btn--outline btn--sm" data-faq-move="down" aria-label="Move question down">&darr;</button>
        <button type="button" class="btn btn--danger btn--sm" data-faq-remove>Remove</button>
      </div>
    </div>
    <div class="field">
      <label class="field__label">Question</label>
      <input type="text" class="input faq-q" value="${escapeHtml(faq.question || '')}" placeholder="e.g. Where is Rock Palms – Abound Serenity located?">
    </div>
    <div class="field" style="margin-bottom:0;">
      <label class="field__label">Answer</label>
      <textarea class="textarea faq-a" rows="2" placeholder="Write a concise, helpful answer...">${escapeHtml(faq.answer || '')}</textarea>
    </div>
  `;
  faqsContainer.appendChild(card);
  renumberFaqCards();
}

document.getElementById('addFaqBtn').addEventListener('click', () => {
  appendFaqCard();
  setDirty(true);
});

faqsContainer.addEventListener('click', (e) => {
  const card = e.target.closest('.faq-card');
  if (!card) return;
  if (e.target.closest('[data-faq-remove]')) {
    card.remove();
    renumberFaqCards();
    setDirty(true);
  } else if (e.target.closest('[data-faq-move="up"]') && card.previousElementSibling) {
    faqsContainer.insertBefore(card, card.previousElementSibling);
    renumberFaqCards();
    setDirty(true);
  } else if (e.target.closest('[data-faq-move="down"]') && card.nextElementSibling) {
    faqsContainer.insertBefore(card.nextElementSibling, card);
    renumberFaqCards();
    setDirty(true);
  }
});

faqsContainer.addEventListener('input', () => {
  renumberFaqCards();
  setDirty(true);
});

// ============================================================================
// 12. SEO METERS, CHECKLIST & DUAL LIVE PREVIEWS
// ============================================================================
function collectBlogDraft(status = 'published') {
  const title = document.getElementById('editTitle').value.trim();
  const slug = slugifyText(document.getElementById('editSlug').value || title);
  const subtitle = document.getElementById('editSubtitle').value.trim();
  const publishDate = document.getElementById('editPublishDate').value || new Date().toISOString().slice(0, 10);
  const { introHtml, sections } = parseVisualEditorContent();

  const conclusionLines = document
    .getElementById('editConclusionText')
    .value.split(/\r?\n\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const conclusionHtml = conclusionLines.map((p) => `<p>${escapeHtml(p).replace(/\r?\n/g, '<br>')}</p>`).join('\n');

  const faqs = Array.from(faqsContainer.querySelectorAll('.faq-card'))
    .map((card) => ({
      question: card.querySelector('.faq-q').value.trim(),
      answer: card.querySelector('.faq-a').value.trim(),
    }))
    .filter((f) => f.question);

  const keywords = document
    .getElementById('editKeywords')
    .value.split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  const references = document
    .getElementById('editReferences')
    .value.split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  const ctaBullets = document
    .getElementById('editCtaBullets')
    .value.split(/\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  return {
    id: document.getElementById('editId').value || `blog-${Date.now()}`,
    slug,
    title,
    subtitle,
    category: document.getElementById('editCategory').value.trim() || 'Real Estate Insights',
    publishDate,
    displayDate: formatDisplayDate(publishDate),
    readTime: document.getElementById('editReadTime').value.trim() || '5 min Read',
    authorName: document.getElementById('editAuthor').value.trim() || 'Sri Karthikeya Developers',
    coverImage: document.getElementById('editImage').value.trim() || 'assets/images/twilight-villas.jpg',
    coverImageAlt: document.getElementById('editImageAlt').value.trim() || title,
    coverImageCaption: document.getElementById('editImageCaption').value.trim(),
    introHtml,
    sections,
    conclusionHeading: document.getElementById('editConclusionHeading').value.trim() || 'Conclusion',
    conclusionHtml,
    includeContactCta: document.getElementById('editIncludeCta').checked,
    contactCta: {
      heading: document.getElementById('editCtaHeading').value.trim() || 'Contact Sri Karthikeya Developers',
      body: document.getElementById('editCtaBody').value.trim(),
      bullets: ctaBullets,
    },
    faqsHeading: document.getElementById('editFaqsHeading').value.trim() || 'Frequently Asked Questions',
    faqs,
    references,
    metaTitle: document.getElementById('editMetaTitle').value.trim() || (title ? `${title} | Sri Karthikeya Developers` : ''),
    metaDescription: document.getElementById('editMetaDesc').value.trim() || subtitle,
    keywords,
    status,
  };
}

function updateSeoAndPreviews() {
  const b = collectBlogDraft('published');
  const titleStr = b.metaTitle || 'Article Meta Title | Sri Karthikeya Developers';
  const descStr = b.metaDescription || 'Your meta description will appear here in Google search results...';
  const rawTitleLen = document.getElementById('editTitle').value.trim().length;
  const metaTitleLen = (document.getElementById('editMetaTitle').value.trim() || titleStr).length;
  const metaDescLen = (document.getElementById('editMetaDesc').value.trim() || b.subtitle || '').length;

  document.getElementById('titleCharHint').textContent = `${rawTitleLen} characters`;

  const mtCount = document.getElementById('metaTitleCount');
  mtCount.textContent = `${metaTitleLen} / 60`;
  mtCount.className = `char-counter ${metaTitleLen > 65 ? 'is-over' : metaTitleLen >= 30 ? 'is-good' : ''}`;
  const mtMeter = document.getElementById('metaTitleMeter');
  mtMeter.style.width = `${Math.min(100, (metaTitleLen / 60) * 100)}%`;
  mtMeter.className = `meter-fill ${metaTitleLen > 65 ? '' : metaTitleLen >= 30 ? 'is-good' : 'is-warn'}`;

  const mdCount = document.getElementById('metaDescCount');
  mdCount.textContent = `${metaDescLen} / 160`;
  mdCount.className = `char-counter ${metaDescLen > 165 ? 'is-over' : metaDescLen >= 110 ? 'is-good' : ''}`;
  const mdMeter = document.getElementById('metaDescMeter');
  mdMeter.style.width = `${Math.min(100, (metaDescLen / 160) * 100)}%`;
  mdMeter.className = `meter-fill ${metaDescLen > 165 ? '' : metaDescLen >= 110 ? 'is-good' : 'is-warn'}`;

  document.getElementById('serpUrl').textContent = `https://www.karthikeya.net/blogs?slug=${b.slug || 'your-article'}`;
  document.getElementById('serpTitle').textContent = titleStr;
  document.getElementById('serpDesc').textContent = descStr;

  document.getElementById('ogPreviewImg').src = b.coverImage || 'assets/images/twilight-villas.jpg';
  document.getElementById('ogPreviewTitle').textContent = b.title || titleStr;
  document.getElementById('ogPreviewDesc').textContent = descStr;

  const chipsBox = document.getElementById('keywordChipsPreview');
  chipsBox.innerHTML = b.keywords.map((k) => `<span class="kw-chip">${escapeHtml(k)}</span>`).join('');

  const { score, checks } = evaluateSeo(b);
  document.getElementById('seoTabScore').textContent = `${score}%`;
  document.getElementById('seoScoreBig').textContent = `${score}%`;
  const sMeter = document.getElementById('seoScoreMeter');
  sMeter.style.width = `${score}%`;
  sMeter.className = `meter-fill ${score >= 80 ? 'is-good' : 'is-warn'}`;

  document.getElementById('seoChecklist').innerHTML = checks
    .map(
      (c) => `
      <li class="seo-check-item ${c.pass ? 'is-pass' : 'is-fail'}">
        <span class="seo-check-dot" aria-hidden="true">${c.pass ? '✓' : '!'}</span>
        <span>${escapeHtml(c.label)}</span>
      </li>`
    )
    .join('');
}

['editTitle', 'editSubtitle', 'editMetaTitle', 'editMetaDesc', 'editSlug', 'editKeywords', 'editImageAlt'].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => {
    if (id === 'editTitle' && !currentEditingId) {
      document.getElementById('editSlug').value = slugifyText(document.getElementById('editTitle').value);
    }
    updateSeoAndPreviews();
    setDirty(true);
  });
});

document.getElementById('regenSlugBtn').addEventListener('click', () => {
  document.getElementById('editSlug').value = slugifyText(document.getElementById('editTitle').value);
  updateSeoAndPreviews();
  setDirty(true);
});

// Track dirty state on remaining fields
['editCategory', 'editPublishDate', 'editReadTime', 'editAuthor', 'editImageCaption', 'editConclusionHeading', 'editConclusionText', 'editCtaHeading', 'editCtaBody', 'editCtaBullets', 'editReferences', 'editFaqsHeading'].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => setDirty(true));
});

// ============================================================================
// 13. OPEN EDITOR, SAVE / PUBLISH & LIVE FULL-PAGE PREVIEW
// ============================================================================
function htmlToPlainParagraphs(html = '') {
  if (!html) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = sanitizeArticleHtml(html);
  const ps = Array.from(tmp.querySelectorAll('p'))
    .map((p) => p.textContent.trim())
    .filter(Boolean);
  return ps.length ? ps.join('\n\n') : tmp.textContent.trim();
}

function openEditor(blogId = null) {
  const blog = blogId ? allBlogs.find((b) => b.id === blogId) : null;
  currentEditingId = blog ? blog.id : null;
  const today = new Date().toISOString().slice(0, 10);

  document.getElementById('editId').value = blog ? blog.id : '';
  document.getElementById('editTitle').value = blog ? blog.title : '';
  document.getElementById('editSubtitle').value = blog ? blog.subtitle || '' : '';
  document.getElementById('editCategory').value = blog ? blog.category || 'Real Estate Insights' : 'Luxury Villas';
  document.getElementById('editPublishDate').value = blog ? blog.publishDate || today : today;
  document.getElementById('editReadTime').value = blog ? blog.readTime || '5 min Read' : '5 min Read';
  document.getElementById('editAuthor').value = blog ? blog.authorName || 'Sri Karthikeya Developers' : 'Sri Karthikeya Developers';

  const cover = blog ? blog.coverImage || 'assets/images/twilight-villas.jpg' : 'assets/images/twilight-villas.jpg';
  document.getElementById('editImage').value = cover;
  document.getElementById('editImagePreview').src = cover;
  document.getElementById('editImageAlt').value = blog ? blog.coverImageAlt || '' : '';
  document.getElementById('editImageCaption').value = blog ? blog.coverImageCaption || '' : '';

  visualEditor.innerHTML = blogToVisualHtml(blog);
  refreshWriterMetricsAndOutline();

  document.getElementById('editConclusionHeading').value = blog ? blog.conclusionHeading || 'Conclusion' : 'Conclusion';
  document.getElementById('editConclusionText').value = blog ? htmlToPlainParagraphs(blog.conclusionHtml) : '';

  const includeCta = blog ? Boolean(blog.includeContactCta) : true;
  document.getElementById('editIncludeCta').checked = includeCta;
  document.getElementById('ctaFieldsWrap').hidden = !includeCta;
  const cta = blog?.contactCta || {
    heading: 'Contact Sri Karthikeya Developers',
    body: 'If you are looking for luxury villas or premium residential projects in Hyderabad, connect with our sales team to explore Rock Palms – Abound Serenity at Dundigal.',
    bullets: [
      'Phone: +91 952 645 6789 / +91 863 777 4777',
      'Email: sales@karthikeya.net',
      'Site Office: Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401',
    ],
  };
  document.getElementById('editCtaHeading').value = cta.heading || '';
  document.getElementById('editCtaBody').value = cta.body || '';
  document.getElementById('editCtaBullets').value = Array.isArray(cta.bullets) ? cta.bullets.join('\n') : '';

  document.getElementById('editReferences').value =
    blog && Array.isArray(blog.references) ? blog.references.join('\n') : '';

  document.getElementById('editFaqsHeading').value = blog ? blog.faqsHeading || 'Frequently Asked Questions' : 'Frequently Asked Questions';
  faqsContainer.innerHTML = '';
  const faqs = blog && Array.isArray(blog.faqs) && blog.faqs.length ? blog.faqs : [{ question: '', answer: '' }];
  faqs.forEach((f) => appendFaqCard(f));

  document.getElementById('editMetaTitle').value = blog ? blog.metaTitle || '' : '';
  document.getElementById('editMetaDesc').value = blog ? blog.metaDescription || '' : '';
  document.getElementById('editSlug').value = blog ? blog.slug || '' : '';
  document.getElementById('editKeywords').value =
    blog && Array.isArray(blog.keywords) ? blog.keywords.join(', ') : '';

  blogListView.hidden = true;
  blogEditorView.hidden = false;
  activateTab('tab-essentials', false);
  updateSeoAndPreviews();
  setDirty(false);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('newBlogBtn').addEventListener('click', () => openEditor(null));

document.getElementById('backToListBtn').addEventListener('click', () => {
  if (!isDirty) {
    blogEditorView.hidden = true;
    blogListView.hidden = false;
    renderDashboard();
    return;
  }
  const dlg = document.getElementById('unsavedDialog');
  dlg.returnValue = '';
  dlg.showModal();
  dlg.addEventListener(
    'close',
    () => {
      const choice = dlg.returnValue;
      dlg.returnValue = '';
      if (choice === 'discard') {
        setDirty(false);
        blogEditorView.hidden = true;
        blogListView.hidden = false;
        renderDashboard();
      }
    },
    { once: true }
  );
});

async function handleSave(status) {
  const titleEl = document.getElementById('editTitle');
  syncFieldValidity(titleEl, true);
  if (!titleEl.value.trim()) {
    activateTab('tab-essentials', false);
    titleEl.focus();
    showToast('Please enter an Article Title before saving.');
    return;
  }

  const blog = collectBlogDraft(status);
  const res = await apiCall('save', { blog });
  if (res.success) {
    allBlogs = res.blogs || allBlogs;
    currentEditingId = res.blog?.id || blog.id;
    document.getElementById('editId').value = currentEditingId;
    document.getElementById('editSlug').value = res.blog?.slug || blog.slug;
    populateCategoryFilter();
    setDirty(false);
    showToast(res.message || (status === 'published' ? 'Published live!' : 'Draft saved.'));
  } else {
    showToast(res.message || 'Could not save article.');
  }
}

document.getElementById('saveDraftBtn').addEventListener('click', () => handleSave('draft'));
document.getElementById('footerSaveDraftBtn').addEventListener('click', () => handleSave('draft'));
document.getElementById('publishBlogBtn').addEventListener('click', () => handleSave('published'));
document.getElementById('footerPublishBtn').addEventListener('click', () => handleSave('published'));

// Full-Page Live Preview Dialog
const previewModal = document.getElementById('previewModal');
const previewIframe = document.getElementById('previewIframe');
const previewStage = document.getElementById('previewIframeStage');

document.querySelectorAll('[data-preview-device]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const isMobile = btn.dataset.previewDevice === 'mobile';
    previewStage.classList.toggle('is-mobile', isMobile);
    document.querySelectorAll('[data-preview-device]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  });
});

document.getElementById('previewArticleBtn').addEventListener('click', () => {
  const b = collectBlogDraft('published');
  const sectionsHtml = b.sections
    .map((s) => `<h2>${escapeHtml(s.heading)}</h2>${sanitizeArticleHtml(s.bodyHtml)}`)
    .join('');

  const conclusionBlock = b.conclusionHtml
    ? `<h2>${escapeHtml(b.conclusionHeading || 'Conclusion')}</h2>${sanitizeArticleHtml(b.conclusionHtml)}`
    : '';

  const faqsBlock = b.faqs.length
    ? `<section class="blog-faq-section"><h2>${escapeHtml(b.faqsHeading)}</h2><div class="blog-faq-list">${b.faqs
        .map(
          (f) => `<div class="blog-faq-item"><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p></div>`
        )
        .join('')}</div></section>`
    : '';

  const ctaBlock = b.includeContactCta
    ? `<div class="blog-contact-callout"><h2>${escapeHtml(b.contactCta.heading)}</h2><p>${escapeHtml(b.contactCta.body)}</p>${
        b.contactCta.bullets.length
          ? `<ul>${b.contactCta.bullets.map((li) => `<li>${escapeHtml(li)}</li>`).join('')}</ul>`
          : ''
      }<div class="blog-contact-callout__actions"><a href="contact-us.html" class="btn btn--primary btn--pill">Contact Us</a><a href="tel:+919526456789" class="btn btn--outline-dark btn--pill">+91 952 645 6789</a></div></div>`
    : '';

  const refsBlock = b.references.length
    ? `<div class="blog-references-box"><strong>References:</strong><br>${b.references.map(escapeHtml).join('<br>')}</div>`
    : '';

  previewIframe.srcdoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..700&family=Outfit:wght@500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
  <style>
    body { background: var(--surface-canvas); padding: clamp(1rem, 3vw, 2.5rem); }
    .preview-shell { max-width: 920px; margin: 0 auto; background: #fff; border-radius: 24px; padding: clamp(1.25rem, 3.5vw, 3rem); border: 1px solid var(--border-subtle); }
  </style>
</head>
<body>
  <article class="preview-shell blog-article-main">
    <p class="blog-article-kicker"><span class="text-brand-red">Blog /</span> <span>${escapeHtml(b.category)}</span></p>
    <h1 class="blog-article-heading">${escapeHtml(b.title || 'Untitled Article')}</h1>
    <div class="blog-article-meta-bar">
      <span>${escapeHtml(b.displayDate)}</span>
      <span>${escapeHtml(b.readTime)}</span>
    </div>
    <div class="blog-article-hero-media">
      <img src="${escapeHtml(b.coverImage)}" alt="${escapeHtml(b.coverImageAlt)}">
    </div>
    <div class="blog-article-prose">
      ${sanitizeArticleHtml(b.introHtml)}
      ${sectionsHtml}
      ${conclusionBlock}
      ${faqsBlock}
      ${ctaBlock}
      ${refsBlock}
    </div>
  </article>
</body>
</html>`;

  previewModal.showModal();
});

// Boot Studio
initStudio();
