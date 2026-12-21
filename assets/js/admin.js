/* ==========================================================================
   Sri Karthikeya Developers — Editorial Blog Studio Application
   Modern Web Guidance Architecture:
     - Native <dialog closedby="any"> modals + Invoker Commands API
     - Native Popover API (menus + popover="manual" persistent toasts)
     - Single-tab-stop toolbar (focusgroup + roving-tabindex fallback)
     - Native <details> progressive disclosure with live status badges
     - Sanitizer API / DOM allowlist HTML sanitization (anti-XSS)
     - :user-invalid + aria-invalid validation after interaction
     - Debounced local auto-recovery draft & Ctrl/Cmd+S keyboard save
   ========================================================================== */

const EXPECTED_EMAIL = 'sales@karthikeya.net';
const EXPECTED_PASS = 'skd@2026';
const LOCAL_STORAGE_TOKEN_KEY = 'skd_blog_studio_token_v2';
const LOCAL_STORAGE_BACKUP_KEY = 'skd_blog_studio_offline_blogs_v2';
const LOCAL_STORAGE_RECOVERY_KEY = 'skd_blog_studio_recovery_draft_v2';
const DEFAULT_COVER = 'assets/images/twilight-villas.jpg';
const DEFAULT_AUTHOR = 'Sri Karthikeya Developers';
const DEFAULT_CATEGORY = 'Real Estate Insights';

const FALLBACK_GALLERY = [
  { path: 'assets/images/twilight-villas.jpg', name: 'Twilight Villas Elevation', group: 'SKD Project Gallery' },
  { path: 'assets/images/villa-elevation-2.jpg', name: 'Villa Elevation Front', group: 'SKD Project Gallery' },
  { path: 'assets/images/club-house.jpg', name: 'Rock Palms Clubhouse', group: 'SKD Project Gallery' },
  { path: 'assets/images/pavilion-park.jpg', name: 'Landscaped Pavilion Park', group: 'SKD Project Gallery' },
  { path: 'assets/images/cta-dream-exterior.jpg', name: 'Completed Villa Community', group: 'SKD Project Gallery' },
];

const CARET_RIGHT_SVG = '<svg class="caret-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8L6 12.5"></path></svg>';
const CARET_UP_SVG = '<svg class="caret-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 10L8 5.5L12.5 10"></path></svg>';
const CARET_DOWN_SVG = '<svg class="caret-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6L8 10.5L12.5 6"></path></svg>';

let cmsToken = localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY) || '';
let allBlogs = [];
let currentEditingId = null;
let isDirty = false;
let savedSelectionRange = null;
let apiBase = 'cms_api.php';
let activeRowMenuBlogId = null;
let lastPopoverTrigger = null;
let mediaLibraryCache = [];
let activeMediaGroup = 'all';
let recoveryTimer = null;

// ============================================================================
// 1. UTILITY & SANITIZATION HELPERS
// ============================================================================
function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function stripHtmlToPlain(str = '') {
  const s = String(str || '').trim();
  if (!s || !s.includes('<')) return s;
  const tmp = document.createElement('div');
  tmp.innerHTML = sanitizeArticleHtml(s);
  return (tmp.textContent || '').replace(/\s+/g, ' ').trim();
}

function slugifyText(text = '') {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDisplayDate(isoDate = '') {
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

function toAssetUrl(pathStr = '') {
  const p = String(pathStr || '').trim();
  if (!p) return DEFAULT_COVER;
  if (/^(https?:|data:|\/)/i.test(p)) return p;
  return p.replace(/^\.?\//, '');
}

function normalizeStoredImagePath(pathStr = '') {
  const p = String(pathStr || '').trim();
  if (!p) return DEFAULT_COVER;
  if (/^(https?:|data:)/i.test(p)) return p;
  return p.replace(/^\/+/, '');
}

function buildLiveBlogHref(slug = '') {
  return `blogs.html?slug=${encodeURIComponent(slug || '')}`;
}

/**
 * Safe HTML Sanitizer for rich editor input & paste.
 * Uses native Sanitizer API / Element.setHTML when available,
 * and falls back to a strict DOM allowlist tree walker.
 */
const ALLOWED_TAGS = new Set([
  'P', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'A', 'BLOCKQUOTE', 'BR',
]);

function sanitizeArticleHtml(rawHtml = '') {
  const input = String(rawHtml || '');
  if (!input.trim()) return '';

  const container = document.createElement('div');
  if (typeof container.setHTML === 'function' && typeof window.Sanitizer === 'function') {
    try {
      const sanitizer = new window.Sanitizer({
        elements: ['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'a', 'blockquote', 'br'],
        attributes: ['href', 'target', 'rel'],
      });
      container.setHTML(input, { sanitizer });
      return container.innerHTML;
    } catch (_) {
      // Fall back to strict DOM walker below
    }
  }

  const parsed = new DOMParser().parseFromString(input, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const outRoot = outDoc.body;

  function cleanNode(node, parent) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(outDoc.createTextNode(node.nodeValue || ''));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    let tag = node.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
      return;
    }
    if (tag === 'H1') tag = 'H2';
    if (tag === 'DIV') tag = 'P';

    if (ALLOWED_TAGS.has(tag)) {
      const el = outDoc.createElement(tag.toLowerCase());
      if (tag === 'A') {
        const href = (node.getAttribute('href') || '').trim();
        if (href && !/^(javascript|vbscript|data):/i.test(href)) {
          el.setAttribute('href', href);
          if (node.getAttribute('target') === '_blank') {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          }
        }
      }
      parent.appendChild(el);
      Array.from(node.childNodes).forEach((child) => cleanNode(child, el));
    } else {
      Array.from(node.childNodes).forEach((child) => cleanNode(child, parent));
    }
  }

  Array.from(parsed.body.childNodes).forEach((child) => cleanNode(child, outRoot));
  return outRoot.innerHTML;
}

// ============================================================================
// 2. SCREEN READER ANNOUNCER & ACCESSIBLE POPOVER TOASTS
// ============================================================================
const srAnnouncer = document.getElementById('sr-announcer');

function announceText(message) {
  if (typeof document.ariaNotify === 'function') {
    try {
      document.ariaNotify(message);
      return;
    } catch (_) {}
  }
  srAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    srAnnouncer.textContent = message;
  });
}

const toastRegion = document.getElementById('toastRegion');

function showToast(message) {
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

  toast.append(msgSpan, closeBtn);
  toastRegion.appendChild(toast);

  const dismiss = () => {
    try {
      if (typeof toast.hidePopover === 'function') toast.hidePopover();
      else toast.classList.remove(':popover-open');
    } catch (_) {}
    setTimeout(() => toast.remove(), 220);
  };

  closeBtn.addEventListener('click', dismiss);

  try {
    if (typeof toast.showPopover === 'function') toast.showPopover();
    else toast.classList.add(':popover-open');
  } catch (_) {
    toast.classList.add(':popover-open');
  }

  announceText(message);
}

// ============================================================================
// 3. NATIVE POPOVER MENU POSITIONING & FOCUS MANAGEMENT
// ============================================================================
const backupMenuBtn = document.getElementById('backupMenuBtn');
const backupMenu = document.getElementById('backupMenu');
const rowActionsMenu = document.getElementById('rowActionsMenu');

function isPopoverOpen(el) {
  try {
    return el.matches(':popover-open');
  } catch (_) {
    return el.classList.contains(':popover-open');
  }
}

function hidePopoverSafe(el) {
  if (!el) return;
  try {
    if (typeof el.hidePopover === 'function') el.hidePopover();
    else el.classList.remove(':popover-open');
  } catch (_) {
    el.classList.remove(':popover-open');
  }
}

function positionPopoverNearTrigger(popoverEl, triggerEl) {
  const rect = triggerEl.getBoundingClientRect();
  const popWidth = popoverEl.offsetWidth || 240;
  const popHeight = popoverEl.offsetHeight || 150;

  let left = rect.right - popWidth;
  if (left < 12) left = 12;
  if (left + popWidth > window.innerWidth - 12) {
    left = Math.max(12, window.innerWidth - popWidth - 12);
  }

  let top = rect.bottom + 6;
  if (top + popHeight > window.innerHeight - 12) {
    top = Math.max(12, rect.top - popHeight - 6);
  }

  popoverEl.style.left = `${Math.round(left)}px`;
  popoverEl.style.top = `${Math.round(top)}px`;
}

function toggleAnchoredPopover(popoverEl, triggerEl) {
  const wasOpen = isPopoverOpen(popoverEl);
  const sameTrigger = popoverEl.dataset.openTriggerId === triggerEl.dataset.anchorId;

  hidePopoverSafe(backupMenu);
  hidePopoverSafe(rowActionsMenu);

  if (wasOpen && sameTrigger) return;

  popoverEl.dataset.openTriggerId = triggerEl.dataset.anchorId || triggerEl.id || 'trigger';
  lastPopoverTrigger = triggerEl;

  try {
    if (typeof popoverEl.showPopover === 'function') popoverEl.showPopover();
    else popoverEl.classList.add(':popover-open');
  } catch (_) {
    popoverEl.classList.add(':popover-open');
  }

  requestAnimationFrame(() => {
    positionPopoverNearTrigger(popoverEl, triggerEl);
    popoverEl.querySelector('[role="menuitem"]')?.focus();
  });
}

backupMenuBtn.dataset.anchorId = 'backupMenuBtn';
backupMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleAnchoredPopover(backupMenu, backupMenuBtn);
});

[backupMenu, rowActionsMenu].forEach((menu) => {
  menu.addEventListener('toggle', (e) => {
    const open = e.newState === 'open';
    if (menu === backupMenu) {
      backupMenuBtn.setAttribute('aria-expanded', String(open));
    }
    if (!open && lastPopoverTrigger && document.contains(lastPopoverTrigger)) {
      lastPopoverTrigger.focus();
      lastPopoverTrigger = null;
    }
  });
});

// Close popovers on scroll/resize so they never drift from their trigger
window.addEventListener('resize', () => {
  hidePopoverSafe(backupMenu);
  hidePopoverSafe(rowActionsMenu);
});

// ============================================================================
// 4. DIALOG POLYFILL FALLBACKS (closedby="any" + commandfor="...")
// ============================================================================
document.addEventListener('click', (e) => {
  const cmdBtn = e.target.closest('button[commandfor][command]');
  if (cmdBtn && !('commandForElement' in HTMLButtonElement.prototype)) {
    const target = document.getElementById(cmdBtn.getAttribute('commandfor'));
    if (target && cmdBtn.getAttribute('command') === 'close' && typeof target.close === 'function') {
      target.close();
    }
  }
});

if (!('closedBy' in HTMLDialogElement.prototype)) {
  document.querySelectorAll('dialog[closedby="any"]').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });
}

// ============================================================================
// 5. VALIDATE-AFTER-INTERACTION (:user-invalid + fallback + aria-describedby)
// ============================================================================
const supportsUserInvalid = (() => {
  try {
    return CSS.supports('selector(:user-invalid)');
  } catch (_) {
    return false;
  }
})();

const dirtyControls = new WeakMap();
let fieldAnnounceTimer = null;

function linkFieldError(el, isInvalid) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const tokens = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  const next = isInvalid
    ? [...new Set([...tokens, errorId])]
    : tokens.filter((t) => t !== errorId);
  if (next.length) el.setAttribute('aria-describedby', next.join(' '));
  else el.removeAttribute('aria-describedby');
}

function syncFieldValidity(el, forceCheck = false, announce = false) {
  if (!el.matches?.('input, textarea, select') || !el.willValidate) return;
  const invalid = supportsUserInvalid
    ? (forceCheck ? !el.validity.valid : el.matches(':user-invalid'))
    : (forceCheck || Boolean(dirtyControls.get(el)?.blurred)) && !el.validity.valid;

  el.classList.toggle('user-invalid-fallback', invalid);
  el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
  linkFieldError(el, invalid);

  if (invalid && announce && el.dataset.error) {
    const errEl = document.getElementById(el.dataset.error);
    if (errEl) {
      clearTimeout(fieldAnnounceTimer);
      fieldAnnounceTimer = setTimeout(() => {
        announceText(errEl.textContent.replace(/\s+/g, ' ').trim());
      }, 450);
    }
  }
}

document.addEventListener('blur', (e) => {
  const t = e.target;
  if (!t.matches?.('input, textarea, select')) return;
  const st = dirtyControls.get(t) || { edited: false, blurred: false };
  st.blurred = true;
  dirtyControls.set(t, st);
  if (st.edited || supportsUserInvalid) syncFieldValidity(t, false, true);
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
// 6. CMS API CLIENT (PHP Production / Local Node / Browser Preview Fallback)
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
  const pill = document.getElementById('connectionModePill');
  if (!pill) return;
  if (live) {
    pill.textContent = 'Live';
    pill.className = 'studio-mode-pill is-live';
  } else {
    pill.textContent = 'Local Preview';
    pill.className = 'studio-mode-pill is-offline';
  }
}

async function apiCall(action, payload = {}) {
  const candidates = [apiBase, 'cms_api.php', '/api/cms'];
  const uniqueCandidates = [...new Set(candidates)];
  for (const base of uniqueCandidates) {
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
      message: 'Saved in local preview mode. Upload to your PHP server or use Backup > Export.',
    };
  }

  if (action === 'delete') {
    allBlogs = allBlogs.filter((b) => b.id !== payload.id && b.slug !== payload.id);
    localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, JSON.stringify(allBlogs));
    return { success: true, blogs: allBlogs, message: 'Deleted in local preview mode.' };
  }

  return { success: false, message: 'Action unavailable offline.' };
}

// ============================================================================
// 7. SEO READINESS SCORING ENGINE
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
    { label: `Meta title (${titleLen}/60 chars)`, pass: titleLen >= 30 && titleLen <= 68 },
    { label: `Meta description (${descLen}/160 chars)`, pass: descLen >= 100 && descLen <= 170 },
    { label: 'Cover photo alt text set', pass: altOk },
    { label: '2+ H2 article sections', pass: sectionsOk },
    { label: 'Keywords or FAQ schema added', pass: keywordsOrFaqOk },
  ];

  const passed = checks.filter((c) => c.pass).length;
  const score = Math.round((passed / checks.length) * 100);
  return { score, checks };
}

// ============================================================================
// 8. AUTHENTICATION & INITIALIZATION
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
    showToast('Signed in to SKD Blog Studio.');
  } else {
    banner.textContent = res.message || 'Invalid email or password.';
    banner.hidden = false;
    passEl.focus();
  }
});

logoutBtn.addEventListener('click', () => {
  hidePopoverSafe(backupMenu);
  hidePopoverSafe(rowActionsMenu);
  cmsToken = '';
  localStorage.removeItem(LOCAL_STORAGE_TOKEN_KEY);
  initStudio();
  showToast('Signed out of SKD Blog Studio.');
});

async function initStudio() {
  const signedIn = Boolean(cmsToken);
  loginView.hidden = signedIn;
  cmsMainView.hidden = !signedIn;
  logoutBtn.hidden = !signedIn;
  backupMenuBtn.hidden = !signedIn;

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
// 9. DASHBOARD: STATS, SEARCH, FILTERS, SORT & CLEAN ROW ACTIONS
// ============================================================================
function populateCategoryFilter() {
  const select = document.getElementById('categoryFilterSelect');
  const current = select.value || 'all';
  const categories = [...new Set(allBlogs.map((b) => b.category || DEFAULT_CATEGORY))].sort();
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
    if (categoryFilter !== 'all' && (blog.category || DEFAULT_CATEGORY) !== categoryFilter) return false;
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
    container.innerHTML = '<div class="empty-state"><strong>No matching articles found.</strong><p style="margin:0.35rem 0 0;">Try clearing your filter or click <strong>New Article</strong>.</p></div>';
    return;
  }

  filtered.forEach((blog) => {
    const status = blog.status || 'published';
    const { score } = evaluateSeo(blog);
    const secCount = Array.isArray(blog.sections) ? blog.sections.length : 0;
    const faqCount = Array.isArray(blog.faqs) ? blog.faqs.length : 0;
    const liveHref = buildLiveBlogHref(blog.slug);

    const card = document.createElement('article');
    card.className = 'post-card';
    card.dataset.blogId = blog.id;
    card.innerHTML = `
      <img src="${escapeHtml(toAssetUrl(blog.coverImage || DEFAULT_COVER))}" alt="" class="post-card__img" loading="lazy">
      <div>
        <div class="post-card__badges">
          <span class="pill pill--${status}">${status === 'published' ? 'Published' : 'Draft'}</span>
          <span class="pill pill--topic">${escapeHtml(blog.category || DEFAULT_CATEGORY)}</span>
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
          <span>blogs?slug=${escapeHtml(blog.slug)}</span>
          ${CARET_RIGHT_SVG}
        </a>
      </div>
      <div class="post-card__actions">
        <button type="button" class="btn btn--primary btn--sm" data-action="edit" data-id="${escapeHtml(blog.id)}">Edit</button>
        <button type="button" class="btn btn--outline btn--sm" data-action="toggle-status" data-id="${escapeHtml(blog.id)}">${status === 'published' ? 'Unpublish' : 'Publish'}</button>
        <button type="button" class="btn btn--ghost btn--sm" data-action="more-menu" data-id="${escapeHtml(blog.id)}" data-anchor-id="row-${escapeHtml(blog.id)}" aria-haspopup="menu" aria-controls="rowActionsMenu">
          <span>More</span>
          ${CARET_DOWN_SVG}
        </button>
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

async function duplicateBlog(blog) {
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
}

function promptDeleteBlog(blog) {
  const dialog = document.getElementById('confirmDeleteDialog');
  document.getElementById('deleteDialogBody').textContent = `Delete "${blog.title}"? This removes it from data/blogs.json, blogs.html, and sitemap.xml.`;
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

// Delegated dashboard actions
document.getElementById('postsListContainer').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  const blog = allBlogs.find((b) => b.id === id);
  if (!blog) return;

  if (action === 'edit') {
    hidePopoverSafe(rowActionsMenu);
    openEditor(blog.id);
    return;
  }

  if (action === 'toggle-status') {
    hidePopoverSafe(rowActionsMenu);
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

  if (action === 'more-menu') {
    activeRowMenuBlogId = blog.id;
    const liveLink = document.getElementById('rowViewLiveLink');
    const isPub = (blog.status || 'published') === 'published';
    liveLink.hidden = !isPub;
    liveLink.href = buildLiveBlogHref(blog.slug);
    toggleAnchoredPopover(rowActionsMenu, btn);
  }
});

// Shared Row Overflow Popover Menu Actions
rowActionsMenu.addEventListener('click', async (e) => {
  const item = e.target.closest('[data-row-action]');
  if (!item) return;
  hidePopoverSafe(rowActionsMenu);
  const blog = allBlogs.find((b) => b.id === activeRowMenuBlogId);
  if (!blog) return;

  if (item.dataset.rowAction === 'duplicate') {
    await duplicateBlog(blog);
  } else if (item.dataset.rowAction === 'delete') {
    promptDeleteBlog(blog);
  }
});

// Export / Import JSON Backup (Inside Backup Popover)
exportJsonBtn.addEventListener('click', () => {
  hidePopoverSafe(backupMenu);
  const blob = new Blob([JSON.stringify(allBlogs, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `skd-blogs-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Downloaded JSON backup of your articles.');
});

const importJsonInput = document.getElementById('importJsonInput');
document.getElementById('importJsonBtn').addEventListener('click', () => importJsonInput.click());
document.getElementById('importJsonMenuBtn').addEventListener('click', () => {
  hidePopoverSafe(backupMenu);
  importJsonInput.click();
});

importJsonInput.addEventListener('change', (e) => {
  hidePopoverSafe(backupMenu);
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '[]'));
      const items = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && parsed.title
        ? [parsed]
        : null;
      if (!items || !items.length) throw new Error('Expected blog JSON object or array');

      let lastSavedBlog = null;
      for (const rawItem of items) {
        if (rawItem && rawItem.title) {
          const item = { ...rawItem };
          if (!item.id) item.id = `blog-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          // Single-article imports without an explicit status start as Draft so you can update the image before publishing
          if (items.length === 1 && !item.status) item.status = 'draft';
          const saveRes = await apiCall('save', { blog: item });
          if (saveRes.success && saveRes.blog) lastSavedBlog = saveRes.blog;
        }
      }
      const listRes = await apiCall('list');
      allBlogs = listRes.blogs || allBlogs;
      populateCategoryFilter();
      renderDashboard();

      if (items.length === 1 && lastSavedBlog) {
        openEditor(lastSavedBlog.id);
        showToast('Blog JSON imported — update the cover image and click Publish Live.');
      } else {
        showToast(`Imported ${items.length} article${items.length === 1 ? '' : 's'} from JSON.`);
      }
    } catch (_) {
      showToast('Could not import file — please select a valid blog JSON object or blogs.json array.');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

// ============================================================================
// 10. 4-STEP EDITORIAL STUDIO, AUTO-RECOVERY & VISUAL STEPPER
// ============================================================================
function scheduleRecoverySave() {
  clearTimeout(recoveryTimer);
  if (blogEditorView.hidden || !isDirty) return;
  recoveryTimer = setTimeout(() => {
    try {
      const snapshot = {
        targetId: currentEditingId || '__new__',
        savedAt: new Date().toISOString(),
        blog: collectBlogDraft('draft'),
      };
      localStorage.setItem(LOCAL_STORAGE_RECOVERY_KEY, JSON.stringify(snapshot));
    } catch (_) {}
  }, 900);
}

function clearRecoveryDraft() {
  clearTimeout(recoveryTimer);
  localStorage.removeItem(LOCAL_STORAGE_RECOVERY_KEY);
  document.getElementById('recoveryBanner').hidden = true;
}

function checkRecoveryDraft(targetId) {
  const banner = document.getElementById('recoveryBanner');
  banner.hidden = true;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_RECOVERY_KEY);
    if (!raw) return;
    const snap = JSON.parse(raw);
    if (!snap || snap.targetId !== (targetId || '__new__') || !snap.blog) return;
    const ts = snap.savedAt ? new Date(snap.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    document.getElementById('recoveryBannerMeta').textContent = ts
      ? `Auto-saved locally at ${ts}. Restore your previous unsaved edits?`
      : 'Restore your previous unsaved edits?';
    banner.hidden = false;
  } catch (_) {}
}

document.getElementById('restoreRecoveryBtn').addEventListener('click', () => {
  try {
    const snap = JSON.parse(localStorage.getItem(LOCAL_STORAGE_RECOVERY_KEY) || '{}');
    if (snap && snap.blog) {
      populateEditorFields(snap.blog);
      setDirty(true);
      showToast('Restored unsaved local draft.');
    }
  } catch (_) {}
  document.getElementById('recoveryBanner').hidden = true;
});

document.getElementById('dismissRecoveryBtn').addEventListener('click', () => {
  clearRecoveryDraft();
  showToast('Local recovery draft cleared.');
});

function setDirty(flag) {
  isDirty = flag;
  document.getElementById('unsavedIndicator').hidden = !flag;
  if (flag) scheduleRecoverySave();
}

window.addEventListener('beforeunload', (e) => {
  if (isDirty && !blogEditorView.hidden) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Ctrl/Cmd + S quick save draft inside editor
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !blogEditorView.hidden) {
    e.preventDefault();
    handleSave('draft');
  }
});

function updateEditorTitleBar() {
  const titleVal = document.getElementById('editTitle').value.trim();
  document.getElementById('editorTitlePreview').textContent = titleVal || 'New Article';
}

function updateLiveArticleShortcut(blog) {
  const liveBtn = document.getElementById('viewLiveArticleBtn');
  if (blog && blog.slug && (blog.status || 'published') === 'published') {
    liveBtn.href = buildLiveBlogHref(blog.slug);
    liveBtn.hidden = false;
  } else {
    liveBtn.hidden = true;
  }
}

function updateStepperCompletion() {
  const titleOk = document.getElementById('editTitle').value.trim().length >= 6;
  const words = (visualEditor.textContent || '').trim().split(/\s+/).filter(Boolean).length;
  const writeOk = words >= 40;
  const faqCount = Array.from(faqsContainer.querySelectorAll('.faq-card')).filter(
    (c) => c.querySelector('.faq-q').value.trim()
  ).length;
  const seoScore = evaluateSeo(collectBlogDraft('published')).score;

  const states = {
    'tab-essentials': titleOk,
    'tab-write': writeOk,
    'tab-faqs': faqCount > 0,
    'tab-seo': seoScore >= 80,
  };

  document.querySelectorAll('.stepper__item').forEach((btn) => {
    const complete = Boolean(states[btn.dataset.tab]);
    btn.classList.toggle('is-complete', complete);
    const numEl = btn.querySelector('.stepper__num');
    if (numEl) {
      numEl.textContent = complete && !btn.classList.contains('is-active') ? '✓' : numEl.dataset.stepNum;
    }
  });
}

function updateDisclosureBadges() {
  const concText = document.getElementById('editConclusionText').value.trim();
  const concBadge = document.getElementById('conclusionStatusBadge');
  concBadge.textContent = concText ? 'Added' : 'Optional';
  concBadge.classList.toggle('disclosure-panel__badge--on', Boolean(concText));

  const ctaOn = document.getElementById('editIncludeCta').checked;
  const ctaBadge = document.getElementById('ctaStatusBadge');
  ctaBadge.textContent = ctaOn ? 'On' : 'Off';
  ctaBadge.classList.toggle('disclosure-panel__badge--on', ctaOn);

  const refsCount = document
    .getElementById('editReferences')
    .value.split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean).length;
  const refsBadge = document.getElementById('refsStatusBadge');
  refsBadge.textContent = refsCount ? `${refsCount} added` : 'Optional';
  refsBadge.classList.toggle('disclosure-panel__badge--on', refsCount > 0);
}

const EDITOR_STEPS = [
  { id: 'tab-essentials', shortLabel: 'Details' },
  { id: 'tab-write', shortLabel: 'Write' },
  { id: 'tab-faqs', shortLabel: 'FAQs' },
  { id: 'tab-seo', shortLabel: 'SEO' },
];
let currentStepIndex = 0;

function syncStickyStepControls() {
  const prevBtn = document.getElementById('prevStepTopBtn');
  const prevLabel = document.getElementById('prevStepTopLabel');
  const nextBtn = document.getElementById('nextStepTopBtn');
  const nextLabel = document.getElementById('nextStepTopLabel');

  const isFirst = currentStepIndex <= 0;
  const isLast = currentStepIndex >= EDITOR_STEPS.length - 1;

  prevBtn.disabled = isFirst;
  prevLabel.textContent = isFirst ? 'Back' : EDITOR_STEPS[currentStepIndex - 1].shortLabel;

  nextLabel.textContent = isLast
    ? 'Publish Live'
    : `Next: ${EDITOR_STEPS[currentStepIndex + 1].shortLabel}`;
  nextBtn.dataset.mode = isLast ? 'publish' : 'next';
}

function activateTab(tabId, focusHeading = false) {
  const idx = EDITOR_STEPS.findIndex((s) => s.id === tabId);
  if (idx >= 0) currentStepIndex = idx;

  document.querySelectorAll('.stepper__item').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    if (active) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.editor-pane').forEach((pane) => {
    const active = pane.id === tabId;
    pane.hidden = !active;
    if (active && focusHeading) {
      pane.querySelector('.studio-card__title')?.focus();
    }
  });
  if (tabId === 'tab-seo') updateSeoAndPreviews();
  syncStickyStepControls();
  updateStepperCompletion();
}

document.getElementById('prevStepTopBtn').addEventListener('click', () => {
  if (currentStepIndex <= 0) return;
  activateTab(EDITOR_STEPS[currentStepIndex - 1].id, true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.getElementById('nextStepTopBtn').addEventListener('click', () => {
  if (currentStepIndex >= EDITOR_STEPS.length - 1) {
    handleSave('published');
    return;
  }
  activateTab(EDITOR_STEPS[currentStepIndex + 1].id, true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.querySelectorAll('.stepper__item').forEach((btn) => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab, false));
  btn.addEventListener('keydown', (e) => {
    const tabs = Array.from(document.querySelectorAll('.stepper__item'));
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

// ============================================================================
// 11. VISUAL ARTICLE WRITER & TOOLBAR
// ============================================================================
const visualEditor = document.getElementById('visualEditor');

function blogToVisualHtml(blog) {
  if (!blog) {
    return `<p>Start with an engaging opening explaining why this real estate topic matters for homebuyers and investors in Hyderabad...</p>
<h2>1. Location Connectivity &amp; Growth Corridor</h2>
<p>Highlight access to ORR Exit 5, IT hubs, reputed schools, hospitals, and upcoming infrastructure around Dundigal and North-West Hyderabad:</p>
<ul><li>Seamless connectivity to HITEC City, Gachibowli, and Financial District via Outer Ring Road</li><li>Peaceful low-density residential environment surrounded by greenery</li><li>Strong long-term capital appreciation potential for villa communities</li></ul>
<h2>2. What Homebuyers Should Evaluate</h2>
<p>Walk readers through HMDA/RERA approvals, construction quality, community amenities, and developer track record.</p>`;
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
  document.getElementById('metricReadTime').textContent = `${estMins} min`;
  document.getElementById('metricSections').textContent = String(h2Nodes.length);

  const outlineBar = document.getElementById('outlineBar');
  const outlineBox = document.getElementById('autoTocChips');
  outlineBox.innerHTML = '';

  if (!h2Nodes.length) {
    outlineBar.hidden = true;
    return;
  }

  outlineBar.hidden = false;
  h2Nodes.forEach((h2, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'outline-btn';
    const label = h2.textContent.trim();
    btn.textContent = `${idx + 1}. ${label.length > 28 ? `${label.slice(0, 28)}...` : label}`;
    btn.addEventListener('click', () => {
      h2.scrollIntoView({ behavior: 'smooth', block: 'center' });
      visualEditor.focus();
    });
    outlineBox.appendChild(btn);
  });
}

// Accessible Single-Tab-Stop Toolbar (focusgroup fallback + active aria-pressed sync)
const writerToolbar = document.getElementById('writerToolbar');
const toolbarButtons = Array.from(writerToolbar.querySelectorAll('.tb-btn'));

if (!('focusGroup' in HTMLElement.prototype) && toolbarButtons.length) {
  toolbarButtons.forEach((b, i) => {
    b.tabIndex = i === 0 ? 0 : -1;
  });
  writerToolbar.addEventListener('focusin', ({ target }) => {
    if (toolbarButtons.includes(target)) {
      toolbarButtons.forEach((b) => {
        b.tabIndex = b === target ? 0 : -1;
      });
    }
  });
  writerToolbar.addEventListener('keydown', (e) => {
    const idx = toolbarButtons.indexOf(document.activeElement);
    if (idx < 0) return;
    const rtl = getComputedStyle(writerToolbar).direction === 'rtl';
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + toolbarButtons.length) % toolbarButtons.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx + (rtl ? 1 : -1) + toolbarButtons.length) % toolbarButtons.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = toolbarButtons.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      toolbarButtons[nextIdx].focus();
    }
  });
}

function syncToolbarToggleStates() {
  writerToolbar.querySelectorAll('.tb-btn[data-toggle-cmd]').forEach((btn) => {
    let active = false;
    try {
      active = Boolean(document.queryCommandState(btn.dataset.toggleCmd));
    } catch (_) {}
    btn.setAttribute('aria-pressed', String(active));
  });
}

document.addEventListener('selectionchange', () => {
  if (document.activeElement === visualEditor || visualEditor.contains(document.activeElement)) {
    syncToolbarToggleStates();
  }
});

// Formatting toolbar commands
writerToolbar.querySelectorAll('.tb-btn[data-cmd]').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    visualEditor.focus();
    document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
    refreshWriterMetricsAndOutline();
    syncToolbarToggleStates();
    updateStepperCompletion();
    setDirty(true);
  });
});

// Insert Link Dialog
const linkDialog = document.getElementById('linkDialog');
const openLinkDialogBtn = document.getElementById('openLinkDialogBtn');
openLinkDialogBtn.addEventListener('mousedown', (e) => e.preventDefault());
openLinkDialogBtn.addEventListener('click', () => {
  const sel = window.getSelection();
  savedSelectionRange = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  document.getElementById('linkUrlInput').value = 'ongoing-projects.html';
  document.getElementById('linkTextInput').value = sel ? sel.toString().trim() : '';
  document.getElementById('linkNewTabInput').checked = false;
  linkDialog.showModal();
});

document.getElementById('linkDialogForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = document.getElementById('linkUrlInput').value.trim();
  const label = document.getElementById('linkTextInput').value.trim();
  const newTab = document.getElementById('linkNewTabInput').checked;
  if (!url || /^(javascript|vbscript|data):/i.test(url)) return;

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

// Clean Word / Google Docs Paste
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
    updateStepperCompletion();
    setDirty(true);
  }, 30);
});

visualEditor.addEventListener('input', () => {
  refreshWriterMetricsAndOutline();
  updateStepperCompletion();
  setDirty(true);
});

document.getElementById('autoReadTimeBtn').addEventListener('click', () => {
  const words = (visualEditor.textContent || '').trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 210));
  document.getElementById('editReadTime').value = `${mins} min Read`;
  setDirty(true);
  showToast(`Reading time set to ${mins} min Read.`);
});

// Contact CTA toggle & disclosure status badges
document.getElementById('editIncludeCta').addEventListener('change', (e) => {
  document.getElementById('ctaFieldsWrap').hidden = !e.target.checked;
  updateDisclosureBadges();
  setDirty(true);
});

['editConclusionText', 'editReferences'].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => {
    updateDisclosureBadges();
  });
});

// ============================================================================
// 12. COVER PHOTO UPLOAD (CLICK, DRAG & DROP, AND SEARCHABLE MEDIA LIBRARY)
// ============================================================================
function setCoverImage(pathStr) {
  const stored = normalizeStoredImagePath(pathStr);
  const previewSrc = toAssetUrl(stored);
  document.getElementById('editImage').value = stored;
  document.getElementById('editImagePreview').src = previewSrc;
  document.getElementById('ogPreviewImg').src = previewSrc;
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
      showToast('Cover photo uploaded.');
    } else {
      showToast(res.message || 'Image upload failed.');
    }
  };
  reader.readAsDataURL(file);
}

const imageFileInput = document.getElementById('imageFileInput');
document.getElementById('uploadPhotoBtn').addEventListener('click', () => imageFileInput.click());
imageFileInput.addEventListener('change', (e) => {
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
    const previewSrc = toAssetUrl(v);
    document.getElementById('editImagePreview').src = previewSrc;
    document.getElementById('ogPreviewImg').src = previewSrc;
  }
  setDirty(true);
});

// Searchable & Grouped SKD Media Library Dialog
const mediaGalleryDialog = document.getElementById('mediaGalleryDialog');
const mediaSearchInput = document.getElementById('mediaSearchInput');

function renderMediaGalleryGrid() {
  const grid = document.getElementById('mediaGalleryGrid');
  const q = mediaSearchInput.value.trim().toLowerCase();
  const currentCover = normalizeStoredImagePath(document.getElementById('editImage').value);

  const items = mediaLibraryCache.filter((item) => {
    if (activeMediaGroup !== 'all' && item.group !== activeMediaGroup) return false;
    if (q && !`${item.name} ${item.path} ${item.group || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  grid.innerHTML = '';
  if (!items.length) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1 / -1;padding:1.5rem;"><strong>No matching images found.</strong></div>';
    return;
  }

  items.forEach((item) => {
    const selected = normalizeStoredImagePath(item.path) === currentCover;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `media-tile${selected ? ' is-selected' : ''}`;
    btn.innerHTML = `
      ${selected ? '<span class="media-tile__badge">Selected</span>' : ''}
      <img src="${escapeHtml(toAssetUrl(item.path))}" alt="${escapeHtml(item.name)}" loading="lazy">
      <span class="media-tile__name">${escapeHtml(item.name)}</span>
      <span class="media-tile__group">${escapeHtml(item.group || 'SKD Gallery')}</span>
    `;
    btn.addEventListener('click', () => {
      setCoverImage(item.path);
      mediaGalleryDialog.close();
      showToast(`Cover photo set to ${item.name}.`);
    });
    grid.appendChild(btn);
  });
}

mediaSearchInput.addEventListener('input', renderMediaGalleryGrid);
document.querySelectorAll('[data-media-group]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeMediaGroup = btn.dataset.mediaGroup;
    document.querySelectorAll('[data-media-group]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    renderMediaGalleryGrid();
  });
});

document.getElementById('openMediaGalleryBtn').addEventListener('click', async () => {
  const grid = document.getElementById('mediaGalleryGrid');
  mediaSearchInput.value = '';
  activeMediaGroup = 'all';
  document.querySelectorAll('[data-media-group]').forEach((b) => {
    const active = b.dataset.mediaGroup === 'all';
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  grid.innerHTML = '<p class="field__hint">Loading SKD media library...</p>';
  mediaGalleryDialog.showModal();

  const res = await apiCall('list_media');
  mediaLibraryCache = Array.isArray(res.media) && res.media.length ? res.media : FALLBACK_GALLERY;
  renderMediaGalleryGrid();
});

// ============================================================================
// 13. FAQ BUILDER (ADD, REORDER WITH CARETS, REMOVE)
// ============================================================================
const faqsContainer = document.getElementById('faqsContainer');

function renderFaqEmptyIfNeeded() {
  const existingEmpty = faqsContainer.querySelector('.faq-empty');
  const hasCards = faqsContainer.querySelectorAll('.faq-card').length > 0;
  if (!hasCards && !existingEmpty) {
    const empty = document.createElement('div');
    empty.className = 'empty-state faq-empty';
    empty.innerHTML = '<strong>No FAQs added yet.</strong><p style="margin:0.3rem 0 0;">Click <strong>+ Add Question</strong> above to add buyer Q&amp;As, or continue to SEO &amp; Publish.</p>';
    faqsContainer.appendChild(empty);
  } else if (hasCards && existingEmpty) {
    existingEmpty.remove();
  }
}

function renumberFaqCards() {
  renderFaqEmptyIfNeeded();
  const cards = Array.from(faqsContainer.querySelectorAll('.faq-card'));
  cards.forEach((card, i) => {
    card.querySelector('.faq-card__num').textContent = `Question ${i + 1}`;
    card.querySelector('[data-faq-move="up"]').disabled = i === 0;
    card.querySelector('[data-faq-move="down"]').disabled = i === cards.length - 1;
  });
  const filledCount = cards.filter((c) => c.querySelector('.faq-q').value.trim()).length;
  document.getElementById('faqTabCount').textContent = String(filledCount || cards.length);
  updateSeoAndPreviews();
  updateStepperCompletion();
}

function appendFaqCard(faq = {}) {
  faqsContainer.querySelector('.faq-empty')?.remove();
  const card = document.createElement('div');
  card.className = 'faq-card';
  card.innerHTML = `
    <div class="faq-card__head">
      <span class="faq-card__num">Question</span>
      <div class="faq-card__controls">
        <button type="button" class="btn btn--outline btn--icon" data-faq-move="up" aria-label="Move question up" title="Move up">${CARET_UP_SVG}</button>
        <button type="button" class="btn btn--outline btn--icon" data-faq-move="down" aria-label="Move question down" title="Move down">${CARET_DOWN_SVG}</button>
        <button type="button" class="btn btn--danger btn--sm" data-faq-remove>Remove</button>
      </div>
    </div>
    <div class="field">
      <label class="field__label">Question</label>
      <input type="text" class="input faq-q" value="${escapeHtml(stripHtmlToPlain(faq.question || ''))}" placeholder="e.g. Are villas at Rock Palms Dundigal HMDA &amp; RERA approved?">
    </div>
    <div class="field" style="margin-bottom:0;">
      <label class="field__label">Answer</label>
      <textarea class="textarea faq-a" rows="2" placeholder="Write a clear, helpful answer for homebuyers...">${escapeHtml(stripHtmlToPlain(faq.answer || ''))}</textarea>
    </div>
  `;
  faqsContainer.appendChild(card);
  renumberFaqCards();
}

document.getElementById('addFaqBtn').addEventListener('click', () => {
  appendFaqCard();
  faqsContainer.querySelector('.faq-card:last-child .faq-q')?.focus();
  setDirty(true);
});

faqsContainer.addEventListener('click', (e) => {
  const card = e.target.closest('.faq-card');
  if (!card) return;
  if (e.target.closest('[data-faq-remove]')) {
    card.remove();
    renumberFaqCards();
    setDirty(true);
  } else if (e.target.closest('[data-faq-move="up"]') && card.previousElementSibling?.classList.contains('faq-card')) {
    faqsContainer.insertBefore(card, card.previousElementSibling);
    renumberFaqCards();
    setDirty(true);
  } else if (e.target.closest('[data-faq-move="down"]') && card.nextElementSibling?.classList.contains('faq-card')) {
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
// 14. SEO METERS, CHECKLIST & LIVE PREVIEWS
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
    category: document.getElementById('editCategory').value.trim() || DEFAULT_CATEGORY,
    publishDate,
    displayDate: formatDisplayDate(publishDate),
    readTime: document.getElementById('editReadTime').value.trim() || '5 min Read',
    authorName: document.getElementById('editAuthor').value.trim() || DEFAULT_AUTHOR,
    coverImage: normalizeStoredImagePath(document.getElementById('editImage').value || DEFAULT_COVER),
    coverImageAlt: document.getElementById('editImageAlt').value.trim() || title,
    coverImageCaption: document.getElementById('editImageCaption').value.trim(),
    introHtml,
    sections,
    conclusionHeading: document.getElementById('editConclusionHeading').value.trim(),
    conclusionHtml,
    includeContactCta: document.getElementById('editIncludeCta').checked,
    contactCta: {
      heading: document.getElementById('editCtaHeading').value.trim() || 'Contact Sri Karthikeya Developers',
      body: document.getElementById('editCtaBody').value.trim(),
      bullets: ctaBullets,
    },
    faqsHeading: document.getElementById('editFaqsHeading').value.trim() || 'Frequently Asked Questions (FAQs)',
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
  updateEditorTitleBar();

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

  document.getElementById('ogPreviewImg').src = toAssetUrl(b.coverImage || DEFAULT_COVER);
  document.getElementById('ogPreviewTitle').textContent = b.title || titleStr;
  document.getElementById('ogPreviewDesc').textContent = descStr;

  const chipsBox = document.getElementById('keywordChipsPreview');
  chipsBox.innerHTML = b.keywords.map((k) => `<span class="kw-chip">${escapeHtml(k)}</span>`).join('');

  const { score, checks } = evaluateSeo(b);
  document.getElementById('seoTabScore').textContent = `${score}%`;
  const bigScore = document.getElementById('seoScoreBig');
  bigScore.textContent = `${score}% Ready`;
  bigScore.classList.toggle('is-good', score >= 80);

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

  updateStepperCompletion();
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

['editCategory', 'editPublishDate', 'editReadTime', 'editAuthor', 'editImageCaption', 'editConclusionHeading', 'editConclusionText', 'editCtaHeading', 'editCtaBody', 'editCtaBullets', 'editReferences', 'editFaqsHeading'].forEach((id) => {
  document.getElementById(id).addEventListener('input', () => setDirty(true));
});

// ============================================================================
// 15. OPEN EDITOR, SAVE / PUBLISH & LIVE FULL-PAGE PREVIEW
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

function populateEditorFields(blog) {
  const today = new Date().toISOString().slice(0, 10);

  document.getElementById('editId').value = blog ? blog.id || '' : '';
  document.getElementById('editTitle').value = blog ? blog.title || '' : '';
  document.getElementById('editSubtitle').value = blog ? blog.subtitle || '' : '';
  document.getElementById('editCategory').value = blog ? blog.category || DEFAULT_CATEGORY : DEFAULT_CATEGORY;
  document.getElementById('editPublishDate').value = blog ? blog.publishDate || today : today;
  document.getElementById('editReadTime').value = blog ? blog.readTime || '5 min Read' : '5 min Read';
  document.getElementById('editAuthor').value = blog ? blog.authorName || DEFAULT_AUTHOR : DEFAULT_AUTHOR;

  const cover = blog ? blog.coverImage || DEFAULT_COVER : DEFAULT_COVER;
  document.getElementById('editImage').value = normalizeStoredImagePath(cover);
  document.getElementById('editImagePreview').src = toAssetUrl(cover);
  document.getElementById('editImageAlt').value = blog ? blog.coverImageAlt || '' : '';
  document.getElementById('editImageCaption').value = blog ? blog.coverImageCaption || '' : '';

  visualEditor.innerHTML = blogToVisualHtml(blog);
  refreshWriterMetricsAndOutline();

  document.getElementById('editConclusionHeading').value = blog ? blog.conclusionHeading || '' : 'Conclusion';
  document.getElementById('editConclusionText').value = blog ? htmlToPlainParagraphs(blog.conclusionHtml) : '';
  document.getElementById('conclusionDisclosure').open = false;

  const includeCta = blog ? Boolean(blog.includeContactCta) : true;
  document.getElementById('editIncludeCta').checked = includeCta;
  document.getElementById('ctaFieldsWrap').hidden = !includeCta;
  document.getElementById('ctaDisclosure').open = false;

  const cta = blog?.contactCta || {
    heading: 'Contact Sri Karthikeya Developers',
    body: 'Planning to own a luxury villa in Hyderabad? Connect with Sri Karthikeya Developers to explore Rock Palms – Abound Serenity at Dundigal and schedule a private site visit.',
    bullets: [
      'Phone: +91 952 645 6789 / +91 863 777 4777',
      'Email: sales@karthikeya.net',
      'Dundigal Site & Sales Office: Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401',
      'Website: https://www.karthikeya.net/',
    ],
  };
  document.getElementById('editCtaHeading').value = stripHtmlToPlain(cta.heading || '');
  document.getElementById('editCtaBody').value = stripHtmlToPlain(cta.body || '');
  document.getElementById('editCtaBullets').value = Array.isArray(cta.bullets)
    ? cta.bullets.map((b) => stripHtmlToPlain(b)).filter(Boolean).join('\n')
    : '';

  document.getElementById('editReferences').value =
    blog && Array.isArray(blog.references) ? blog.references.join('\n') : '';
  document.getElementById('refsDisclosure').open = false;

  document.getElementById('editFaqsHeading').value = blog
    ? blog.faqsHeading || 'Frequently Asked Questions (FAQs)'
    : 'Frequently Asked Questions (FAQs)';
  faqsContainer.innerHTML = '';
  const faqs = blog && Array.isArray(blog.faqs) && blog.faqs.length ? blog.faqs : [];
  faqs.forEach((f) => appendFaqCard(f));
  renumberFaqCards();

  document.getElementById('editMetaTitle').value = blog ? blog.metaTitle || '' : '';
  document.getElementById('editMetaDesc').value = blog ? blog.metaDescription || '' : '';
  document.getElementById('editSlug').value = blog ? blog.slug || '' : '';
  document.getElementById('editKeywords').value =
    blog && Array.isArray(blog.keywords) ? blog.keywords.join(', ') : '';

  updateLiveArticleShortcut(blog);
  updateDisclosureBadges();
  updateSeoAndPreviews();
}

function openEditor(blogId = null) {
  const blog = blogId ? allBlogs.find((b) => b.id === blogId) : null;
  currentEditingId = blog ? blog.id : null;

  populateEditorFields(blog);

  blogListView.hidden = true;
  blogEditorView.hidden = false;
  activateTab('tab-essentials', false);
  setDirty(false);
  checkRecoveryDraft(currentEditingId);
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
        clearRecoveryDraft();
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
    updateLiveArticleShortcut(res.blog || blog);
    populateCategoryFilter();
    clearRecoveryDraft();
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

// Full-Page Live Preview Dialog (SKD Luxury Editorial Styling)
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
    ? `${b.conclusionHeading ? `<h2>${escapeHtml(b.conclusionHeading)}</h2>` : ''}${sanitizeArticleHtml(b.conclusionHtml)}`
    : '';

  const faqsBlock = b.faqs.length
    ? `<section class="skd-preview-faqs"><h2>${escapeHtml(b.faqsHeading)}</h2>${b.faqs
        .map(
          (f, i) => `<details class="skd-faq-item"${i === 0 ? ' open' : ''}><summary>${escapeHtml(f.question)}</summary><p>${escapeHtml(f.answer)}</p></details>`
        )
        .join('')}</section>`
    : '';

  const ctaBlock = b.includeContactCta
    ? `<div class="skd-preview-cta"><h3>${escapeHtml(b.contactCta.heading)}</h3><p>${escapeHtml(b.contactCta.body)}</p>${
        b.contactCta.bullets.length
          ? `<ul>${b.contactCta.bullets.map((li) => `<li>${escapeHtml(li)}</li>`).join('')}</ul>`
          : ''
      }<div class="skd-preview-cta__btns"><a href="contact-us.html" class="skd-btn-red">Book Site Visit</a><a href="tel:+919526456789" class="skd-btn-out">+91 952 645 6789</a></div></div>`
    : '';

  const refsBlock = b.references.length
    ? `<div class="skd-preview-refs"><strong>References:</strong><br>${b.references.map(escapeHtml).join('<br>')}</div>`
    : '';

  previewIframe.srcdoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Outfit:wght@500;600;700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'DM Sans', sans-serif; background: #FAF8F5; padding: clamp(1rem, 3vw, 2rem); color: #3E3B36; line-height: 1.72; }
    .preview-shell { max-width: 840px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; padding: clamp(1.25rem, 3.5vw, 2.75rem); border: 1px solid #E7E1D6; }
    .preview-kicker { margin: 0 0 8px; font-family: 'Outfit', sans-serif; font-size: 12px; font-weight: 700; color: #ED1C24; text-transform: uppercase; letter-spacing: 0.1em; }
    .preview-h1 { margin: 0 0 10px; font-family: 'Outfit', sans-serif; font-size: clamp(24px, 3vw, 34px); line-height: 1.22; color: #1A1A1A; }
    .preview-meta { font-size: 13px; color: #6B655D; margin-bottom: 20px; display: flex; gap: 14px; flex-wrap: wrap; }
    .preview-cover { width: 100%; border-radius: 12px; max-height: 420px; object-fit: cover; display: block; margin-bottom: 10px; }
    .preview-caption { font-size: 13px; color: #6B655D; margin: 0 0 22px; text-align: center; }
    h2 { font-family: 'Outfit', sans-serif; font-size: 22px; color: #1A1A1A; margin: 28px 0 10px; }
    h3 { font-family: 'Outfit', sans-serif; font-size: 18px; color: #1A1A1A; margin: 20px 0 8px; }
    p { margin: 0 0 14px; }
    ul, ol { margin: 0 0 16px; padding-left: 22px; }
    li { margin-bottom: 6px; }
    blockquote { margin: 18px 0; padding: 14px 18px; background: #FAF8F5; border: 1px solid #E7E1D6; border-radius: 10px; font-style: italic; }
    a { color: #ED1C24; font-weight: 600; }
    .skd-preview-cta { margin: 28px 0; padding: 22px; background: #FAF8F5; border: 1px solid #E7E1D6; border-radius: 14px; }
    .skd-preview-cta h3 { margin-top: 0; color: #1A1A1A; }
    .skd-preview-cta__btns { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
    .skd-btn-red { display: inline-block; padding: 10px 20px; border-radius: 999px; background: #ED1C24; color: #fff; text-decoration: none; font-size: 14px; font-weight: 600; }
    .skd-btn-out { display: inline-block; padding: 10px 20px; border-radius: 999px; border: 1.5px solid #1A1A1A; color: #1A1A1A; text-decoration: none; font-size: 14px; font-weight: 600; }
    .skd-preview-faqs { margin-top: 28px; }
    .skd-faq-item { border: 1px solid #E7E1D6; border-radius: 10px; padding: 12px 16px; margin-bottom: 10px; background: #FAF8F5; }
    .skd-faq-item summary { font-family: 'Outfit', sans-serif; font-weight: 600; color: #1A1A1A; cursor: pointer; }
    .skd-faq-item p { margin: 10px 0 0; font-size: 14.5px; }
    .skd-preview-refs { margin-top: 24px; padding-top: 16px; border-top: 1px solid #E7E1D6; font-size: 13px; color: #6B655D; }
  </style>
</head>
<body>
  <article class="preview-shell">
    <p class="preview-kicker">SKD Blog / ${escapeHtml(b.category)}</p>
    <h1 class="preview-h1">${escapeHtml(b.title || 'Untitled Article')}</h1>
    <div class="preview-meta">
      <span>${escapeHtml(b.displayDate)}</span>
      <span>${escapeHtml(b.readTime)}</span>
      <span>By ${escapeHtml(b.authorName)}</span>
    </div>
    <img class="preview-cover" src="${escapeHtml(toAssetUrl(b.coverImage))}" alt="${escapeHtml(b.coverImageAlt)}">
    ${b.coverImageCaption ? `<p class="preview-caption">${escapeHtml(b.coverImageCaption)}</p>` : ''}
    ${sanitizeArticleHtml(b.introHtml)}
    ${sectionsHtml}
    ${conclusionBlock}
    ${ctaBlock}
    ${faqsBlock}
    ${refsBlock}
  </article>
</body>
</html>`;

  previewModal.showModal();
});

// Boot Studio
initStudio();
