/**
 * Sri Karthikeya Developers — Production Interactivity & Progressive Enhancements
 * - Sticky header fallback for browsers without CSS scroll-driven animations
 * - Slow, pausable Hero slider (01 / 02 / 03) with reduced-motion respect
 * - Drone aerial video lazy-play/pause toggle
 * - Interactive Rock Palms feature showcase switcher
 * - Scroll-triggered animated stat counters & subtle scroll reveals
 * - Native scroll-snap Testimonial Carousel with live marker & ARIA status sync
 * - Native <dialog> modals & mobile navigation drawer with light-dismiss fallback
 * - Formspree lead submission for Site Visit & Brochure Request forms
 */

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ==========================================================================
   1. SMART SCROLL-REACTIVE HEADER (Hides on Scroll Down -> Contracted Pill on Scroll Up Past Hero)
   ========================================================================== */
const siteHeader = document.getElementById('site-header');
const heroCanvasForHeader = document.querySelector('.hero-canvas-frame, .about-hero-stage, .inner-hero-stage');

if (siteHeader) {
  let lastScrollY = Math.max(0, window.scrollY);
  let dirAccumulator = 0;
  let lastDirection = 0; // 1 = down, -1 = up
  let pillActive = false;
  let isHeaderHidden = false;
  let lastToggleTime = 0;
  let headerRafPending = false;

  const HIDE_DOWN_THRESHOLD = 28; // Minimum continuous downward scroll (px) to hide
  const SHOW_UP_THRESHOLD = 20;   // Minimum continuous upward scroll (px) to show
  const TOP_EXPAND_THRESHOLD = 40;
  const TOGGLE_COOLDOWN_MS = 220; // Prevents rapid back-and-forth flicker

  const getHeroThreshold = () => {
    if (heroCanvasForHeader) {
      return heroCanvasForHeader.offsetTop + heroCanvasForHeader.offsetHeight;
    }
    return Math.max(window.innerHeight * 0.9, 680);
  };

  const syncHeaderState = () => {
    headerRafPending = false;
    const currentY = Math.max(0, window.scrollY);
    const heroBottom = getHeroThreshold();
    const now = performance.now();

    // Reached top of page: smoothly ease-out expand from pill back to full-width flat header
    if (currentY <= TOP_EXPAND_THRESHOLD) {
      pillActive = false;
      isHeaderHidden = false;
      dirAccumulator = 0;
      lastDirection = 0;
      siteHeader.classList.remove('is-hidden', 'is-pill-compact');
      lastScrollY = currentY;
      return;
    }

    const stepDiff = currentY - lastScrollY;
    lastScrollY = currentY;
    if (Math.abs(stepDiff) < 0.5) return;

    const currentDir = stepDiff > 0 ? 1 : -1;
    if (currentDir !== lastDirection) {
      dirAccumulator = 0;
      lastDirection = currentDir;
    }
    dirAccumulator += stepDiff;

    if (now - lastToggleTime < TOGGLE_COOLDOWN_MS) {
      // Even during cooldown, pre-stage compact pill class while hidden once past hero
      if (isHeaderHidden && currentY > heroBottom && !pillActive) {
        pillActive = true;
        siteHeader.classList.add('is-pill-compact');
      }
      return;
    }

    // While hidden and past hero, always pre-stage .is-pill-compact so showing on scroll-up only animates transform!
    if (isHeaderHidden && currentY > heroBottom && !pillActive) {
      pillActive = true;
      siteHeader.classList.add('is-pill-compact');
    }

    if (dirAccumulator >= HIDE_DOWN_THRESHOLD) {
      // Scrolling DOWN continuously: slide navbar UP off screen with ease-in
      if (!isHeaderHidden) {
        isHeaderHidden = true;
        lastToggleTime = now;
        siteHeader.classList.add('is-hidden');
      }
      if (currentY > heroBottom && !pillActive) {
        pillActive = true;
        siteHeader.classList.add('is-pill-compact');
      }
      const dropdownBtn = document.getElementById('projects-dropdown-btn');
      const dropdownMenu = document.getElementById('projects-dropdown-menu');
      if (dropdownBtn && dropdownMenu && dropdownMenu.classList.contains('is-open')) {
        dropdownBtn.setAttribute('aria-expanded', 'false');
        dropdownMenu.classList.remove('is-open');
      }
      dirAccumulator = 0;
    } else if (dirAccumulator <= -SHOW_UP_THRESHOLD) {
      // Scrolling UP continuously: slide navbar DOWN into screen with ease-out
      if ((currentY > heroBottom || pillActive) && !siteHeader.classList.contains('is-pill-compact')) {
        pillActive = true;
        siteHeader.classList.add('is-pill-compact');
        // Force style flush while still at translate3d(0, -135%, 0) before removing .is-hidden
        void siteHeader.offsetHeight;
      }
      if (isHeaderHidden) {
        isHeaderHidden = false;
        lastToggleTime = now;
        siteHeader.classList.remove('is-hidden');
      }
      dirAccumulator = 0;
    }
  };

  syncHeaderState();
  window.addEventListener(
    'scroll',
    () => {
      if (!headerRafPending) {
        headerRafPending = true;
        requestAnimationFrame(syncHeaderState);
      }
    },
    { passive: true }
  );
}

/* ==========================================================================
   2. DESKTOP "OUR PROJECTS" ACCESSIBLE DROPDOWN
   ========================================================================== */
const projectsDropdownBtn = document.getElementById('projects-dropdown-btn');
const projectsDropdownMenu = document.getElementById('projects-dropdown-menu');

if (projectsDropdownBtn && projectsDropdownMenu) {
  const closeDropdown = () => {
    projectsDropdownBtn.setAttribute('aria-expanded', 'false');
    projectsDropdownMenu.classList.remove('is-open');
  };

  projectsDropdownBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const isExpanded = projectsDropdownBtn.getAttribute('aria-expanded') === 'true';
    projectsDropdownBtn.setAttribute('aria-expanded', String(!isExpanded));
    projectsDropdownMenu.classList.toggle('is-open', !isExpanded);
  });

  document.addEventListener('click', (event) => {
    if (!projectsDropdownMenu.contains(event.target) && event.target !== projectsDropdownBtn) {
      closeDropdown();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && projectsDropdownBtn.getAttribute('aria-expanded') === 'true') {
      closeDropdown();
      projectsDropdownBtn.focus();
    }
  });
}

/* ==========================================================================
   3. NATIVE <dialog> MODALS & MOBILE MENU DRAWER (Light-Dismiss Fallback)
   ========================================================================== */
function attachLightDismissFallback(dialogEl) {
  if (!dialogEl || 'closedBy' in HTMLDialogElement.prototype) return;

  dialogEl.addEventListener('click', (event) => {
    if (event.target !== dialogEl) return;
    const rect = dialogEl.getBoundingClientRect();
    const clickedInsideContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;

    if (!clickedInsideContent) {
      dialogEl.close();
    }
  });
}

const mobileDrawer = document.getElementById('mobile-drawer');
const mobileMenuOpenBtn = document.getElementById('mobile-menu-open');
const mobileMenuCloseBtn = document.getElementById('mobile-menu-close');

if (mobileDrawer && mobileMenuOpenBtn && mobileMenuCloseBtn) {
  mobileMenuOpenBtn.addEventListener('click', () => {
    mobileDrawer.showModal();
    mobileMenuOpenBtn.setAttribute('aria-expanded', 'true');
  });

  mobileMenuCloseBtn.addEventListener('click', () => {
    mobileDrawer.close();
  });

  mobileDrawer.addEventListener('close', () => {
    mobileMenuOpenBtn.setAttribute('aria-expanded', 'false');
  });

  // Dismiss when clicking backdrop outside the drawer panel
  mobileDrawer.addEventListener('click', (event) => {
    const panel = mobileDrawer.querySelector('.mobile-drawer__panel');
    if (panel && !panel.contains(event.target)) {
      mobileDrawer.close();
    }
  });

  mobileDrawer.querySelectorAll('a, [data-modal-open]').forEach((el) => {
    el.addEventListener('click', () => {
      if (mobileDrawer.open) mobileDrawer.close();
    });
  });
}

// Site Visit & Brochure Modals
const siteVisitModal = document.getElementById('site-visit-modal');
const brochureModal = document.getElementById('brochure-modal');

[siteVisitModal, brochureModal].forEach((modal) => {
  if (!modal) return;
  attachLightDismissFallback(modal);
});

document.querySelectorAll('[data-modal-open]').forEach((trigger) => {
  trigger.addEventListener('click', () => {
    const targetId = trigger.getAttribute('data-modal-open');
    const dialog = document.getElementById(targetId);
    if (dialog && typeof dialog.showModal === 'function') {
      dialog.showModal();
    }
  });
});

document.querySelectorAll('[data-modal-close]').forEach((closeBtn) => {
  closeBtn.addEventListener('click', () => {
    const dialog = closeBtn.closest('dialog');
    if (dialog) dialog.close();
  });
});

/* ==========================================================================
   4. HERO SLIDER (01 / 02 / 03 — Eager First Slide Only)
   ========================================================================== */
const heroSlides = Array.from(document.querySelectorAll('[data-hero-slide]'));
const heroSlideBtns = Array.from(document.querySelectorAll('[data-hero-slide-btn]'));

if (heroSlides.length > 1 && heroSlideBtns.length === heroSlides.length) {
  let activeHeroIdx = 0;
  let heroTimer = null;

  const setHeroSlide = (index) => {
    activeHeroIdx = (index + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((img, idx) => {
      const isCurrent = idx === activeHeroIdx;
      img.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        img.removeAttribute('aria-hidden');
      } else {
        img.setAttribute('aria-hidden', 'true');
      }
    });
    heroSlideBtns.forEach((btn, idx) => {
      btn.setAttribute('aria-current', idx === activeHeroIdx ? 'true' : 'false');
    });
  };

  const startHeroAutoplay = () => {
    clearInterval(heroTimer);
    if (prefersReducedMotion.matches) return;
    heroTimer = setInterval(() => {
      setHeroSlide(activeHeroIdx + 1);
    }, 6500); // Slow 6.5s interval for calm luxury feel
  };

  heroSlideBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      setHeroSlide(idx);
      startHeroAutoplay();
    });
  });

  startHeroAutoplay();
}

/* ==========================================================================
   4A. HERO ALIGNMENT TOGGLE (Option A: Center vs Option B: Left)
       + FLOATING WHATSAPP VISIBILITY AFTER HERO
   ========================================================================== */
const heroCanvasFrame = document.querySelector('.hero-canvas-frame');
const heroAlignBtns = Array.from(document.querySelectorAll('[data-hero-align]'));
const headerBar = document.querySelector('.header-bar');
const navAlignBtns = Array.from(document.querySelectorAll('[data-nav-align]'));

if (heroCanvasFrame && heroAlignBtns.length > 0) {
  heroAlignBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-hero-align');
      const isLeft = mode === 'left';
      heroCanvasFrame.classList.toggle('is-left-aligned', isLeft);
      heroAlignBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });
}

if (headerBar && navAlignBtns.length > 0) {
  navAlignBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-nav-align');
      const isLeft = mode === 'left';
      headerBar.classList.toggle('is-nav-left', isLeft);
      navAlignBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });
}

const floatingWhatsapp = document.querySelector('.floating-whatsapp');
if (heroCanvasFrame && floatingWhatsapp && 'IntersectionObserver' in window) {
  const waObserver = new IntersectionObserver(
    ([entry]) => {
      // Show global floating WhatsApp button only once user scrolls past the Hero
      floatingWhatsapp.classList.toggle('is-visible', !entry.isIntersecting);
    },
    { threshold: 0.25 }
  );
  waObserver.observe(heroCanvasFrame);
} else if (floatingWhatsapp) {
  floatingWhatsapp.classList.add('is-visible');
}

/* ==========================================================================
   4B. PROJECT HIGHLIGHTS X-AXIS EXPANDING ACCORDION CARDS (Timed + Clickable)
   ========================================================================== */
const highlightsAccordion = document.getElementById('highlights-accordion');
if (highlightsAccordion) {
  const highlightCards = Array.from(highlightsAccordion.querySelectorAll('.highlight-card'));
  const HIGHLIGHT_INTERVAL = 5000;
  let activeHighlightIdx = 0;
  let highlightTimer = null;
  let isHighlightPaused = prefersReducedMotion.matches;

  const setActiveHighlight = (index) => {
    activeHighlightIdx = (index + highlightCards.length) % highlightCards.length;
    highlightCards.forEach((card, idx) => {
      const isCurrent = idx === activeHighlightIdx;
      card.classList.toggle('is-active', isCurrent);
      card.setAttribute('aria-expanded', String(isCurrent));

      // Restart CSS timer progress animation cleanly on the active card
      const fill = card.querySelector('.highlight-card__progress-fill');
      if (fill && isCurrent) {
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
    });
  };

  const scheduleNextHighlight = () => {
    clearTimeout(highlightTimer);
    if (isHighlightPaused) return;
    highlightTimer = setTimeout(() => {
      setActiveHighlight(activeHighlightIdx + 1);
      scheduleNextHighlight();
    }, HIGHLIGHT_INTERVAL);
  };

  const pauseHighlights = () => {
    isHighlightPaused = true;
    clearTimeout(highlightTimer);
    highlightsAccordion.classList.add('is-paused');
  };

  const resumeHighlights = () => {
    if (prefersReducedMotion.matches) return;
    isHighlightPaused = false;
    highlightsAccordion.classList.remove('is-paused');
    scheduleNextHighlight();
  };

  highlightCards.forEach((card, idx) => {
    card.addEventListener('click', () => {
      setActiveHighlight(idx);
      if (!isHighlightPaused) {
        scheduleNextHighlight();
      }
    });
  });

  highlightsAccordion.addEventListener('mouseenter', pauseHighlights);
  highlightsAccordion.addEventListener('mouseleave', resumeHighlights);
  highlightsAccordion.addEventListener('focusin', pauseHighlights);
  highlightsAccordion.addEventListener('focusout', (event) => {
    if (!highlightsAccordion.contains(event.relatedTarget)) {
      resumeHighlights();
    }
  });

  if (!isHighlightPaused) {
    scheduleNextHighlight();
  }
}

/* ==========================================================================
   5. DRONE VIDEO PLAYBACK & CONTROLS
   ========================================================================== */
const droneStage = document.getElementById('drone-stage');
const droneVideo = document.getElementById('drone-video');
const dronePlayBtn = document.getElementById('drone-play-btn');
const droneToggleBtn = document.getElementById('drone-toggle-btn');
const droneRewindBtn = document.getElementById('drone-rewind-btn');
const droneForwardBtn = document.getElementById('drone-forward-btn');

if (droneStage && droneVideo && dronePlayBtn) {
  const PLAY_ICON = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.14v14l11-7-11-7z"></path>
    </svg>
  `;
  const PAUSE_ICON = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1"></rect>
      <rect x="14" y="5" width="4" height="14" rx="1"></rect>
    </svg>
  `;

  const syncPlaybackUI = () => {
    const isPlaying = !droneVideo.paused && !droneVideo.ended;
    droneStage.classList.toggle('is-playing', isPlaying);
    if (isPlaying) {
      droneStage.classList.add('has-started');
    }
    if (droneToggleBtn) {
      droneToggleBtn.innerHTML = isPlaying ? PAUSE_ICON : PLAY_ICON;
      droneToggleBtn.setAttribute(
        'aria-label',
        isPlaying ? 'Pause aerial tour video' : 'Play aerial tour video'
      );
    }
  };

  const toggleDronePlayback = () => {
    if (!droneVideo.getAttribute('src')) return;
    if (droneVideo.paused) {
      droneStage.classList.add('has-started');
      droneVideo.play().catch(() => {});
    } else {
      droneVideo.pause();
    }
  };

  const seekBy = (deltaSeconds) => {
    const duration = droneVideo.duration;
    const nextTime = droneVideo.currentTime + deltaSeconds;
    if (Number.isFinite(duration) && duration > 0) {
      droneVideo.currentTime = Math.max(0, Math.min(duration, nextTime));
    } else {
      droneVideo.currentTime = Math.max(0, nextTime);
    }
  };

  dronePlayBtn.addEventListener('click', toggleDronePlayback);
  droneVideo.addEventListener('click', toggleDronePlayback);

  if (droneToggleBtn) {
    droneToggleBtn.addEventListener('click', toggleDronePlayback);
  }
  if (droneRewindBtn) {
    droneRewindBtn.addEventListener('click', () => seekBy(-10));
  }
  if (droneForwardBtn) {
    droneForwardBtn.addEventListener('click', () => seekBy(10));
  }

  droneVideo.addEventListener('play', syncPlaybackUI);
  droneVideo.addEventListener('pause', syncPlaybackUI);
  droneVideo.addEventListener('ended', syncPlaybackUI);
}

/* ==========================================================================
   6. CONTINUOUS SCROLLYTELLING:
      Video Hold -> Scroll Expands Video to 100% Width & Slides Left Card Away ->
      Right "Our Projects" Cards Scroll Up & Crossfade 7 Images ->
      Image Decreases & 4 Project Locations Slide Up Centered
   ========================================================================== */
const projectsSection = document.getElementById('rock-palms-section');
const videoScrollZone = document.getElementById('projects-video-scroll-zone');
const projectsFeaturesList = document.getElementById('projects-features-list');
const projectsModeBtns = Array.from(document.querySelectorAll('[data-projects-mode]'));
const projectSteps = Array.from(document.querySelectorAll('[data-project-step]'));
const projectSlides = Array.from(document.querySelectorAll('[data-project-img]'));
const projectStepCount = document.getElementById('projects-step-count');
const projectStepLabel = document.getElementById('projects-step-label');

if (projectsSection && projectSteps.length > 0 && projectSlides.length > 0) {
  let activeProjectStep = -1; // -1 = Drone Video phase, 0..6 = 7 Project Images
  let hoveredCompactStep = 0; // In Compact Mode, scroll sets step 0; hovering any of the 6 features sets 1..6

  const setActiveProjectStep = (index) => {
    if (index === activeProjectStep) return;
    activeProjectStep = index;

    const isVideoMode = index < 0;
    projectsSection.classList.toggle('is-video-phase', isVideoMode);

    if (isVideoMode) {
      projectSlides.forEach((img) => img.classList.remove('is-active'));
      projectSteps.forEach((step) => step.classList.remove('is-active'));
      return;
    }

    // Pause video automatically once project images take over
    if (droneVideo && !droneVideo.paused) {
      droneVideo.pause();
    }

    const safeIdx = Math.max(0, Math.min(projectSlides.length - 1, index));
    projectSlides.forEach((img, idx) => {
      img.classList.toggle('is-active', idx === safeIdx);
    });

    projectSteps.forEach((step, idx) => {
      step.classList.toggle('is-active', idx === safeIdx);
    });

    if (projectStepCount) {
      projectStepCount.textContent = `${String(safeIdx + 1).padStart(2, '0')} / ${String(projectSlides.length).padStart(2, '0')}`;
    }

    if (projectStepLabel) {
      const label = projectSteps[safeIdx]?.getAttribute('data-step-label') || 'Rock Palms Abound Serenity';
      projectStepLabel.textContent = label;
    }
  };

  let projectScrollTicking = false;
  const updateProjectStepOnScroll = () => {
    projectScrollTicking = false;
    const vh = window.innerHeight;
    const secRect = projectsSection.getBoundingClientRect();
    const isCompactMode = projectsSection.classList.contains('is-compact-features');

    // 1. Continuous Video Expansion & Left Card Slide-Off Progress (0 -> 1)
    // Starts expanding once the sticky stage pins at the top (secRect.top <= 0)
    const scrolledInSection = Math.max(0, -secRect.top);
    const holdDistance = vh * 0.2; // Brief hold on pinned rounded video
    const expandDistance = vh * 0.65; // Smooth expansion distance to 100% full width
    const rawExp = (scrolledInSection - holdDistance) / Math.max(1, expandDistance);
    const expProgress = Math.max(0, Math.min(1, rawExp));

    const insetTop = Math.round(28 * (1 - expProgress));
    const insetX = Math.round(36 * (1 - expProgress));
    const radius = Math.round(24 * (1 - expProgress));

    projectsSection.style.setProperty('--vid-inset-top', `${insetTop}px`);
    projectsSection.style.setProperty('--vid-inset-bottom', `${insetTop}px`);
    projectsSection.style.setProperty('--vid-inset-x', `${insetX}px`);
    projectsSection.style.setProperty('--vid-radius', `${radius}px`);
    projectsSection.style.setProperty('--video-card-slide', expProgress.toFixed(3));
    projectsSection.style.setProperty('--video-ui-opacity', Math.max(0, 1 - expProgress * 1.25).toFixed(3));

    // 2. Check if first "Our Projects" card on the right has entered the bottom-right corner zone
    const firstCardRect = projectSteps[0].getBoundingClientRect();
    if (firstCardRect.top > vh * 0.82) {
      // Still in Drone Video phase
      hoveredCompactStep = 0;
      setActiveProjectStep(-1);
      projectsSection.classList.remove('is-locations-finale');
      return;
    }

    // 3. COMPACT 6-FEATURES CONTAINER MODE:
    //    - First scroll: "Our Projects" Intro Card changes image to step 0
    //    - Next scroll: Single container with all 6 features slides up; image only changes when user hovers/clicks a feature!
    if (isCompactMode) {
      if (projectsFeaturesList) {
        const trayRect = projectsFeaturesList.getBoundingClientRect();
        // When user is still on the Intro Card (before the 6-features tray slides up), show step 0
        if (trayRect.top > vh * 0.78) {
          hoveredCompactStep = 0;
          setActiveProjectStep(0);
        } else {
          setActiveProjectStep(hoveredCompactStep);
        }
        // Finale triggers as soon as the single 6-features tray exits the top
        const isFinale = trayRect.bottom <= -12;
        projectsSection.classList.toggle('is-locations-finale', isFinale);
        return;
      }
    }

    // 4. SCROLL 1-BY-1 MODE: activate whichever right-corner card is closest to bottom-right focal zone
    const focalY = vh * 0.64;
    let bestIdx = 0;
    let bestDist = Infinity;

    projectSteps.forEach((step, idx) => {
      const rect = step.getBoundingClientRect();
      const center = rect.top + rect.height * 0.5;
      const dist = Math.abs(center - focalY);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });

    setActiveProjectStep(bestIdx);

    // 5. Finale in 1-by-1 mode: wait until the 6th feature card has COMPLETELY exited the top of the screen
    const lastStep = projectSteps[projectSteps.length - 1];
    if (lastStep) {
      const lastRect = lastStep.getBoundingClientRect();
      const isFinale = lastRect.bottom <= -12;
      projectsSection.classList.toggle('is-locations-finale', isFinale);
    }
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!projectScrollTicking) {
        projectScrollTicking = true;
        requestAnimationFrame(updateProjectStepOnScroll);
      }
    },
    { passive: true }
  );

  // Hover, Focus, Click & Keyboard support on every card (Intro card + all 6 Feature cards)
  projectSteps.forEach((step, idx) => {
    const activateFromPointer = () => {
      hoveredCompactStep = idx;
      setActiveProjectStep(idx);
    };
    step.addEventListener('mouseenter', activateFromPointer);
    step.addEventListener('focus', activateFromPointer);
    step.addEventListener('click', activateFromPointer);
    step.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activateFromPointer();
      }
    });
  });

  // Mode Switcher Toggle ("Compact: 6 Features Hover" vs "Scroll: 1-by-1")
  // Hero "View Details" CTA: scroll smoothly past the drone video directly to the Our Projects intro card
  document.querySelectorAll('a[href="#our-projects-section"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetCard = document.getElementById('our-projects-section');
      if (!targetCard) return;
      event.preventDefault();
      const rect = targetCard.getBoundingClientRect();
      const offsetTop = Math.max(88, (window.innerHeight - rect.height) / 2);
      const targetY = rect.top + window.scrollY - offsetTop;
      window.scrollTo({
        top: Math.max(0, targetY),
        behavior: prefersReducedMotion.matches ? 'auto' : 'smooth',
      });
    });
  });

  if (projectsModeBtns.length > 0) {
    projectsModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-projects-mode');
        const isCompact = mode === 'compact';
        projectsSection.classList.toggle('is-compact-features', isCompact);
        projectsModeBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        updateProjectStepOnScroll();
      });
    });
  }

  updateProjectStepOnScroll();
}

/* ==========================================================================
   7. SUBTLE SCROLL REVEAL & ANIMATED STAT COUNTERS
   ========================================================================== */
const revealNodes = document.querySelectorAll('.reveal-on-scroll');
if (revealNodes.length > 0) {
  if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) {
    revealNodes.forEach((node) => node.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealNodes.forEach((node) => revealObserver.observe(node));
  }
}

const statCounters = document.querySelectorAll('[data-count-target]');
if (statCounters.length > 0 && 'IntersectionObserver' in window && !prefersReducedMotion.matches) {
  const animateCounter = (el) => {
    const targetRaw = parseFloat(el.getAttribute('data-count-target') || '0');
    const prefix = el.getAttribute('data-count-prefix') || '';
    const suffix = el.getAttribute('data-count-suffix') || '';
    const decimals = parseInt(el.getAttribute('data-count-decimals') || '0', 10);
    const padZero = el.getAttribute('data-count-pad') === 'true';
    const duration = 1400;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentVal = targetRaw * eased;

      let formatted = decimals > 0 ? currentVal.toFixed(decimals) : String(Math.round(currentVal));
      if (padZero && formatted.length === 1) {
        formatted = '0' + formatted;
      }

      el.textContent = `${prefix}${formatted}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        let finalFormatted = decimals > 0 ? targetRaw.toFixed(decimals) : String(targetRaw);
        if (padZero && finalFormatted.length === 1) finalFormatted = '0' + finalFormatted;
        el.textContent = `${prefix}${finalFormatted}${suffix}`;
      }
    };

    requestAnimationFrame(step);
  };

  const counterObserver = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 }
  );

  statCounters.forEach((el) => counterObserver.observe(el));
}

/* ==========================================================================
   8. TIMED SINGLE-CARD TESTIMONIAL CAROUSEL WITH BOTTOM PROGRESS LINE & CARETS
   ========================================================================== */
const testimonialRegion = document.getElementById('testimonial-region');
const carouselTrack = document.getElementById('testimonial-track');
const testimonialTimerFill = document.getElementById('testimonial-timer-fill');
const carouselStatus = document.getElementById('testimonial-status');
const prevBtn = document.querySelector('[data-carousel-dir="prev"]');
const nextBtn = document.querySelector('[data-carousel-dir="next"]');

if (carouselTrack) {
  const slides = Array.from(carouselTrack.querySelectorAll('[role="group"][aria-roledescription="slide"]'));
  const TESTIMONIAL_INTERVAL = 5000;
  let activeIndex = 0;
  let settledIndex = 0;
  let pendingTargetIndex = null;
  let rafId = null;
  let autoTimer = null;
  let isPaused = prefersReducedMotion.matches;

  const restartTimerBar = () => {
    if (!testimonialTimerFill) return;
    testimonialTimerFill.classList.remove('is-animating');
    void testimonialTimerFill.offsetWidth;
    if (!prefersReducedMotion.matches) {
      testimonialTimerFill.classList.add('is-animating');
    }
  };

  const scheduleNextTestimonial = () => {
    clearTimeout(autoTimer);
    if (isPaused) return;
    autoTimer = setTimeout(() => {
      const nextIdx = (activeIndex + 1) % slides.length;
      scrollToSlide(nextIdx, false);
    }, TESTIMONIAL_INTERVAL);
  };

  const pauseTestimonials = () => {
    isPaused = true;
    clearTimeout(autoTimer);
    testimonialRegion?.classList.add('is-paused');
  };

  const resumeTestimonials = () => {
    if (prefersReducedMotion.matches) return;
    isPaused = false;
    testimonialRegion?.classList.remove('is-paused');
    restartTimerBar();
    scheduleNextTestimonial();
  };

  const getNearestSlideIndex = () => {
    const trackRect = carouselTrack.getBoundingClientRect();
    let closestIdx = 0;
    let minDistance = Infinity;
    slides.forEach((slide, idx) => {
      const slideRect = slide.getBoundingClientRect();
      const distance = Math.abs(slideRect.left - trackRect.left);
      if (distance < minDistance) {
        minDistance = distance;
        closestIdx = idx;
      }
    });
    return closestIdx;
  };

  const syncActiveSlide = (idx) => {
    activeIndex = idx;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-snapped', i === idx);
    });
  };

  const syncSettledState = (announce = true) => {
    const idx = getNearestSlideIndex();
    pendingTargetIndex = null;
    syncActiveSlide(idx);

    if (announce && idx !== settledIndex && carouselStatus) {
      carouselStatus.textContent = `Showing testimonial ${idx + 1} of ${slides.length}`;
    }
    settledIndex = idx;
  };

  const scrollToSlide = (targetIdx, announce = true) => {
    const wrappedIdx = (targetIdx + slides.length) % slides.length;
    pendingTargetIndex = wrappedIdx;
    syncActiveSlide(wrappedIdx);
    restartTimerBar();
    scheduleNextTestimonial();

    const targetSlide = slides[wrappedIdx];
    if (targetSlide) {
      const offset = targetSlide.offsetLeft - carouselTrack.offsetLeft;
      carouselTrack.scrollTo({
        left: offset,
        behavior: prefersReducedMotion.matches ? 'instant' : 'smooth',
      });
    }
    if (announce && carouselStatus) {
      carouselStatus.textContent = `Showing testimonial ${wrappedIdx + 1} of ${slides.length}`;
    }
  };

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const baseIdx = pendingTargetIndex !== null ? pendingTargetIndex : getNearestSlideIndex();
      scrollToSlide(baseIdx - 1, true);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const baseIdx = pendingTargetIndex !== null ? pendingTargetIndex : getNearestSlideIndex();
      scrollToSlide(baseIdx + 1, true);
    });
  }

  if (testimonialRegion) {
    testimonialRegion.addEventListener('mouseenter', pauseTestimonials);
    testimonialRegion.addEventListener('mouseleave', resumeTestimonials);
    testimonialRegion.addEventListener('focusin', pauseTestimonials);
    testimonialRegion.addEventListener('focusout', (event) => {
      if (!testimonialRegion.contains(event.relatedTarget)) {
        resumeTestimonials();
      }
    });
  }

  carouselTrack.addEventListener(
    'scroll',
    () => {
      if (pendingTargetIndex !== null) return;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncActiveSlide(getNearestSlideIndex());
      });
    },
    { passive: true }
  );

  if ('onscrollend' in window) {
    carouselTrack.addEventListener('scrollend', () => syncSettledState(false));
  } else {
    let scrollTimeout = null;
    carouselTrack.addEventListener(
      'scroll',
      () => {
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => syncSettledState(false), 150);
      },
      { passive: true }
    );
  }

  syncSettledState(false);
  restartTimerBar();
  scheduleNextTestimonial();
}

/* ==========================================================================
   9. POST-INTERACTION FORM VALIDATION & FORMSPREE SUBMISSION
      (Modern Web Guidance: validate-input-after-interaction)
   ========================================================================== */
const syncFieldAriaInvalid = (el) => {
  if (!el || !el.matches || !el.matches('input, select, textarea')) return;
  const isUserInvalid = CSS.supports('selector(:user-invalid)')
    ? el.matches(':user-invalid')
    : !el.validity.valid;
  el.setAttribute('aria-invalid', isUserInvalid ? 'true' : 'false');
};

document.addEventListener('blur', (event) => syncFieldAriaInvalid(event.target), true);
document.addEventListener('input', (event) => {
  if (event.target?.hasAttribute?.('aria-invalid')) {
    syncFieldAriaInvalid(event.target);
  }
});
document.addEventListener('invalid', (event) => syncFieldAriaInvalid(event.target), true);

const MAILER_ENDPOINTS = ['mailer.php', '/api/mailer'];
const BROCHURE_PDF_URL = 'assets/brochure/Karthikeya-Rock-Palms-Brochure.pdf';
const BROCHURE_PDF_FILENAME = 'Karthikeya-Rock-Palms-Brochure.pdf';

// Restrict all Preferred Date pickers: no past dates, max 4 years ahead, strictly 4-digit year
const formatLocalIsoDate = (dateObj) => {
  const yyyy = String(dateObj.getFullYear()).padStart(4, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getPreferredDateBounds = () => {
  const now = new Date();
  const minDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const maxYear = Math.min(9999, minDate.getFullYear() + 4);
  const maxDate = new Date(maxYear, minDate.getMonth(), minDate.getDate());
  // Handle Feb 29 -> Feb 28 if target year isn't a leap year
  if (maxDate.getMonth() !== minDate.getMonth()) {
    maxDate.setDate(0);
  }
  return {
    minStr: formatLocalIsoDate(minDate),
    maxStr: formatLocalIsoDate(maxDate),
  };
};

const validatePreferredDateInput = (input) => {
  const { minStr, maxStr } = getPreferredDateBounds();
  input.min = minStr;
  input.max = maxStr;

  const raw = String(input.value || '').trim();
  if (!raw) {
    input.setCustomValidity('');
    return true;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    input.setCustomValidity('Please enter a valid 4-digit year date.');
    return false;
  }

  if (raw < minStr) {
    input.setCustomValidity(`Preferred date cannot be in the past. Please choose ${minStr} or later.`);
    return false;
  }

  if (raw > maxStr) {
    input.setCustomValidity(`Preferred date cannot be more than 4 years ahead (latest allowed: ${maxStr}).`);
    return false;
  }

  input.setCustomValidity('');
  return true;
};

document.querySelectorAll('input[type="date"][name="preferredDate"]').forEach((dateInput) => {
  validatePreferredDateInput(dateInput);
  dateInput.addEventListener('input', () => {
    validatePreferredDateInput(dateInput);
    syncFieldAriaInvalid(dateInput);
  });
  dateInput.addEventListener('change', () => {
    validatePreferredDateInput(dateInput);
    syncFieldAriaInvalid(dateInput);
  });
  dateInput.addEventListener('blur', () => {
    validatePreferredDateInput(dateInput);
    syncFieldAriaInvalid(dateInput);
  });
});

const triggerBrochureDownload = () => {
  const link = document.createElement('a');
  link.href = BROCHURE_PDF_URL;
  link.download = BROCHURE_PDF_FILENAME;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

let enquirySuccessModal = null;

const showEnquirySuccessModal = ({ firstName = '', formType = 'BOOK_SITE_VISIT' }) => {
  const safeName = firstName.trim();
  const headingText = safeName ? `Thank You, ${safeName}.` : 'Thank You.';
  const bodyCopy =
    formType === 'BROCHER_REQUEST'
      ? 'Your brochure download has started and a confirmation email is on its way. Our team will reach out shortly.'
      : formType === 'CONTACT_US'
      ? 'Your message is received and a confirmation email is on its way. Our team will get back to you shortly.'
      : 'Your site visit request is received and a confirmation email is on its way. Our team will reach out shortly.';

  if (!enquirySuccessModal) {
    enquirySuccessModal = document.createElement('dialog');
    enquirySuccessModal.className = 'site-modal enquiry-success-modal';
    enquirySuccessModal.id = 'enquiry-success-modal';
    enquirySuccessModal.setAttribute('closedby', 'any');
    enquirySuccessModal.setAttribute('aria-labelledby', 'enquiry-success-title');

    enquirySuccessModal.innerHTML = `
      <div class="enquiry-success-modal__inner">
        <button type="button" class="modal-close-btn enquiry-success-modal__close" data-success-close aria-label="Close confirmation dialog">✕</button>
        <span class="enquiry-success-modal__icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </span>
        <p class="eyebrow enquiry-success-modal__eyebrow">Rock Palms Abound Serenity</p>
        <h1 class="enquiry-success-modal__title" id="enquiry-success-title"></h1>
        <p class="enquiry-success-modal__copy" id="enquiry-success-copy"></p>
        <form method="dialog" class="enquiry-success-modal__actions">
          <button type="submit" class="btn btn--primary btn--pill" autofocus>Done</button>
          <a href="${BROCHURE_PDF_URL}" download="${BROCHURE_PDF_FILENAME}" class="enquiry-success-modal__download-link" id="enquiry-success-brochure-link" hidden>Download Brochure Again</a>
        </form>
      </div>
    `;

    document.body.appendChild(enquirySuccessModal);
    attachLightDismissFallback(enquirySuccessModal);

    enquirySuccessModal.querySelector('[data-success-close]')?.addEventListener('click', () => {
      enquirySuccessModal.close();
    });

    enquirySuccessModal.addEventListener('close', () => {
      enquirySuccessModal.returnValue = '';
    });
  }

  const titleEl = enquirySuccessModal.querySelector('#enquiry-success-title');
  const copyEl = enquirySuccessModal.querySelector('#enquiry-success-copy');
  const brochureLinkEl = enquirySuccessModal.querySelector('#enquiry-success-brochure-link');

  if (titleEl) titleEl.textContent = headingText;
  if (copyEl) copyEl.textContent = bodyCopy;
  if (brochureLinkEl) brochureLinkEl.hidden = formType !== 'BROCHER_REQUEST';

  if (typeof enquirySuccessModal.showModal === 'function' && !enquirySuccessModal.open) {
    enquirySuccessModal.showModal();
  }
};

const submitSkdEnquiry = async (payload, formType) => {
  const body = JSON.stringify({
    ...payload,
    type: formType,
    website: '',
  });

  let lastError = 'Submission failed';

  for (const endpoint of MAILER_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body,
      });

      const text = await res.text();
      const trimmed = text.trim();
      const result = trimmed.startsWith('{') ? JSON.parse(trimmed) : null;

      if (!result) {
        // Static host (e.g. Vercel serving .php as plain text) -> try next endpoint (/api/mailer)
        continue;
      }

      if (res.ok && (result.success === true || result.status === 'success')) {
        return { ok: true, message: result.message || '' };
      }

      lastError = result.message || `Submission failed (${res.status})`;
      throw new Error(lastError);
    } catch (err) {
      if (err instanceof Error && err.message === lastError) {
        throw err;
      }
    }
  }

  throw new Error(lastError);
};

document.querySelectorAll('form[data-skd-form]').forEach((form) => {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const formType = form.getAttribute('data-skd-form');
    const statusEl = form.querySelector('.form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnLabel = submitBtn ? submitBtn.textContent : '';

    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    if (statusEl) {
      statusEl.className = 'form-status';
      statusEl.textContent = '';
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = formType === 'BROCHER_REQUEST' ? 'Preparing Brochure...' : 'Sending...';
    }

    const showBrochureSuccess = () => {
      const parentDialog = form.closest('dialog');
      form.reset();
      if (statusEl) {
        statusEl.className = 'form-status';
        statusEl.textContent = '';
      }
      if (parentDialog?.open) {
        parentDialog.close();
      }
      triggerBrochureDownload();
      showEnquirySuccessModal({ firstName: payload.firstName || '', formType: 'BROCHER_REQUEST' });
    };

    try {
      const result = await submitSkdEnquiry(payload, formType);
      if (result.ok) {
        if (formType === 'BROCHER_REQUEST') {
          showBrochureSuccess();
        } else {
          const parentDialog = form.closest('dialog');
          form.reset();
          if (statusEl) {
            statusEl.className = 'form-status';
            statusEl.textContent = '';
          }
          if (parentDialog?.open) {
            parentDialog.close();
          }
          showEnquirySuccessModal({ firstName: payload.firstName || '', formType });
        }
      }
    } catch (err) {
      if (formType === 'BROCHER_REQUEST') {
        showBrochureSuccess();
      } else if (statusEl) {
        statusEl.className = 'form-status is-visible is-error';
        statusEl.textContent =
          err instanceof Error && err.message && err.message !== 'Submission failed'
            ? err.message
            : 'Could not send right now. Please call us directly at +91 952 645 6789 or email sales@karthikeya.net.';
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = originalBtnLabel;
      }
    }
  });
});

/* ==========================================================================
   13. ABOUT PAGE: MISSION CARD READ MORE / READ LESS TOGGLE
   ========================================================================== */
const aboutMissionCard = document.getElementById('about-mission-card');
const aboutMissionToggle = document.getElementById('about-mission-toggle');

if (aboutMissionCard && aboutMissionToggle) {
  const labelEl = aboutMissionToggle.querySelector('.about-vm-toggle-btn__label');
  aboutMissionToggle.addEventListener('click', () => {
    const isExpanded = aboutMissionCard.classList.toggle('is-expanded');
    aboutMissionToggle.setAttribute('aria-expanded', String(isExpanded));
    if (labelEl) {
      labelEl.textContent = isExpanded ? 'Read Less' : 'Read More';
    }
  });
}

const aboutChaptersGrid = document.getElementById('about-chapters-grid');

if (aboutChaptersGrid) {
  const chapterCards = Array.from(aboutChaptersGrid.querySelectorAll('.about-chapter-card'));
  let activeChapterIdx = 0;
  let chapterTimer = null;
  let chapterPaused = false;
  const CHAPTER_DURATION_MS = 5000;

  const setActiveChapter = (index) => {
    activeChapterIdx = (index + chapterCards.length) % chapterCards.length;
    chapterCards.forEach((card, idx) => {
      const isMatch = idx === activeChapterIdx;
      card.classList.toggle('is-active', isMatch);
      const fill = card.querySelector('.about-chapter-card__progress-fill');
      if (fill && isMatch) {
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
    });
  };

  const startChapterTimer = () => {
    clearInterval(chapterTimer);
    if (prefersReducedMotion.matches) return;
    chapterTimer = setInterval(() => {
      if (!chapterPaused && !document.hidden) {
        setActiveChapter(activeChapterIdx + 1);
      }
    }, CHAPTER_DURATION_MS);
  };

  chapterCards.forEach((card, idx) => {
    card.addEventListener('click', () => {
      setActiveChapter(idx);
      startChapterTimer();
    });
    card.addEventListener('mouseenter', () => {
      setActiveChapter(idx);
    });
    card.addEventListener('focus', () => {
      setActiveChapter(idx);
    });
  });

  aboutChaptersGrid.addEventListener('mouseenter', () => {
    chapterPaused = true;
  });
  aboutChaptersGrid.addEventListener('mouseleave', () => {
    chapterPaused = false;
  });
  aboutChaptersGrid.addEventListener('focusin', () => {
    chapterPaused = true;
  });
  aboutChaptersGrid.addEventListener('focusout', () => {
    chapterPaused = false;
  });

  startChapterTimer();
}

/* ==========================================================================
   14. ABOUT PAGE: 4-PILLAR ARCHITECTURAL HOVER-REVEAL LEDGER
   ========================================================================== */
const aboutLedgerList = document.getElementById('about-ledger-list');
const aboutLedgerStage = document.getElementById('about-ledger-stage');

if (aboutLedgerList && aboutLedgerStage) {
  const ledgerRows = Array.from(aboutLedgerList.querySelectorAll('.about-ledger-row'));
  const ledgerSlides = Array.from(aboutLedgerStage.querySelectorAll('.about-ledger-slide'));
  const countEl = document.getElementById('about-pillar-count');
  const labelEl = document.getElementById('about-pillar-label');
  const captionEl = document.getElementById('about-pillar-caption');

  const activatePillar = (index) => {
    ledgerRows.forEach((row, idx) => {
      const isMatch = idx === index;
      row.classList.toggle('is-active', isMatch);
      if (isMatch) {
        if (countEl && row.dataset.pillarCount) countEl.textContent = row.dataset.pillarCount;
        if (labelEl && row.dataset.pillarTitle) labelEl.textContent = row.dataset.pillarTitle;
        if (captionEl && row.dataset.pillarCaption) captionEl.textContent = row.dataset.pillarCaption;
      }
    });

    ledgerSlides.forEach((slide, idx) => {
      slide.classList.toggle('is-active', idx === index);
    });
  };

  ledgerRows.forEach((row, idx) => {
    row.addEventListener('mouseenter', () => activatePillar(idx));
    row.addEventListener('focus', () => activatePillar(idx));
    row.addEventListener('click', () => activatePillar(idx));
  });
}

/* ==========================================================================
   15. LOCAL ROUTE NORMALIZER (Ensures No Nav Link Ever Redirects to Live Site)
   ========================================================================== */
const LOCAL_ROUTE_MAP = {
  'https://www.karthikeya.net/': 'index.html',
  'https://www.karthikeya.net': 'index.html',
  'https://www.karthikeya.net/about': 'about.html',
  'https://www.karthikeya.net/our-projects/ongoing': 'ongoing-projects.html',
  'https://www.karthikeya.net/our-projects/completed': 'completed-projects.html',
  'https://www.karthikeya.net/blogs': 'blogs.html',
  'https://www.karthikeya.net/contact-us': 'contact-us.html',
};

document.querySelectorAll('a[href]').forEach((anchor) => {
  const rawHref = anchor.getAttribute('href')?.trim();
  if (rawHref && LOCAL_ROUTE_MAP[rawHref]) {
    anchor.setAttribute('href', LOCAL_ROUTE_MAP[rawHref]);
  }
});

/* ==========================================================================
   15B. M2 RED COLOR THEME SWITCHER ("Dark" #800a0f default vs "Bright" #ed1c24)
   ========================================================================== */
const versionSwitcherPill = document.querySelector('.version-switcher-pill');
const RED_THEME_STORAGE_KEY = 'skd-m2-red-theme-v2';

const applyRedTheme = (theme, persist = false) => {
  const normalized = theme === 'bright' ? 'bright' : 'dark';
  document.documentElement.setAttribute('data-red-theme', normalized);
  if (persist) {
    try {
      localStorage.setItem(RED_THEME_STORAGE_KEY, normalized);
    } catch {}
  }
  document.querySelectorAll('[data-red-option]').forEach((btn) => {
    const isMatch = btn.getAttribute('data-red-option') === normalized;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-pressed', String(isMatch));
  });
};

// Default to Dark Brand Red (#800a0f) unless user explicitly chose Bright via switcher
let initialRedTheme = 'dark';
try {
  initialRedTheme = localStorage.getItem(RED_THEME_STORAGE_KEY) || 'dark';
} catch {}
applyRedTheme(initialRedTheme, false);

if (versionSwitcherPill && !versionSwitcherPill.querySelector('[data-red-option]')) {
  const divider = document.createElement('span');
  divider.className = 'version-switcher-divider';
  divider.setAttribute('aria-hidden', 'true');

  const brightBtn = document.createElement('button');
  brightBtn.type = 'button';
  brightBtn.className = 'version-switch-btn version-red-btn';
  brightBtn.setAttribute('data-red-option', 'bright');
  brightBtn.innerHTML = '<span class="red-swatch red-swatch--bright" aria-hidden="true"></span>Bright';

  const darkBtn = document.createElement('button');
  darkBtn.type = 'button';
  darkBtn.className = 'version-switch-btn version-red-btn';
  darkBtn.setAttribute('data-red-option', 'dark');
  darkBtn.innerHTML = '<span class="red-swatch red-swatch--dark" aria-hidden="true"></span>Dark';

  brightBtn.addEventListener('click', () => applyRedTheme('bright', true));
  darkBtn.addEventListener('click', () => applyRedTheme('dark', true));

  versionSwitcherPill.append(divider, brightBtn, darkBtn);
  applyRedTheme(initialRedTheme, false);
}

/* ==========================================================================
   16. ONGOING PROJECTS: UNIFIED 2-CONTAINER FLOOR PLAN EXPLORER (East/West + 200/180/167 SQ. YD + 2x2 Stack)
   ========================================================================== */
const fpExplorer = document.getElementById('floorplan-unified-explorer');

const VILLA_CONFIG_DATA = {
  East: {
    badge: '100% Vaastu Compliant · Morning Sun',
    desc: 'Wake up to the first rays of the sun in our beautifully designed East-Facing Villas — a perfect blend of luxury, light, and positive energy. Built as per Vastu principles, each villa is thoughtfully planned to welcome natural brightness and ventilation throughout the day.',
    mainImages: {
      elevation: 'assets/images/fp-east-elevation-16x9.jpg',
      ground: 'assets/images/fp-east-ground-upright.jpg',
      first: 'assets/images/fp-east-first-upright.jpg',
      second: 'assets/images/fp-east-second-upright.jpg',
    },
    thumbImages: {
      elevation: 'assets/images/fp-east-elevation-16x9.jpg',
      ground: 'assets/images/fp-east-ground.jpg',
      first: 'assets/images/fp-east-first.jpg',
      second: 'assets/images/fp-east-second.jpg',
    },
    specs: {
      200: { ground: '1361 Sft', first: '1416 SFT', second: '1301 Sft', parking: '199 Sft', total: '2700 Sft' },
      180: { ground: '959 Sft', first: '1092 SFT', second: '890 Sft', parking: '122 Sft', total: '2442 Sft' },
      167: { ground: '959 Sft', first: '1092 SFT', second: '890 Sft', parking: '122 Sft', total: '2442 Sft' },
    },
  },
  West: {
    badge: '100% Vaastu Compliant · Golden Sunset',
    desc: 'Experience stunning evening views and golden sunsets from the West-Facing Villas at Rock Palms Abound Serenity. Designed to capture the beauty of the setting sun, these villas offer warmth, energy, and a vibrant ambiance that lasts through the day.',
    mainImages: {
      elevation: 'assets/images/fp-west-elevation-16x9.jpg',
      ground: 'assets/images/fp-west-ground-upright.jpg',
      first: 'assets/images/fp-west-first-upright.jpg',
      second: 'assets/images/fp-west-second-upright.jpg',
    },
    thumbImages: {
      elevation: 'assets/images/fp-west-elevation-16x9.jpg',
      ground: 'assets/images/fp-west-ground.jpg',
      first: 'assets/images/fp-west-first.jpg',
      second: 'assets/images/fp-west-second.jpg',
    },
    specs: {
      200: { ground: '1361 Sft', first: '1419 SFT', second: '1301 Sft', parking: '191 Sft', total: '2700 Sft' },
      180: { ground: '959 Sft', first: '1092 SFT', second: '890 Sft', parking: '122 Sft', total: '2442 Sft' },
      167: { ground: '959 Sft', first: '1082 SFT', second: '916 Sft', parking: '122 Sft', total: '2442 Sft' },
    },
  },
};

const LEVEL_LABELS = {
  elevation: '3D Elevation',
  ground: 'Ground Floor',
  first: 'First Floor',
  second: 'Second Floor',
};

if (fpExplorer) {
  const facingBtns = Array.from(document.querySelectorAll('[data-villa-facing]'));
  const plotBtns = Array.from(document.querySelectorAll('#floorplan-plot-tabs [data-plot-size]'));
  const thumbBtns = Array.from(document.querySelectorAll('#fp-thumbs-grid [data-fp-level]'));

  const mainImg = document.getElementById('fp-main-img');
  const stagePill = document.getElementById('fp-stage-pill');
  const zoomBtn = document.getElementById('fp-zoom-btn');
  const vaastuBadge = document.getElementById('fp-vaastu-badge');
  const configTitle = document.getElementById('fp-config-title');
  const configDesc = document.getElementById('fp-config-desc');

  const thumbElevation = document.getElementById('fp-thumb-img-elevation');
  const thumbGround = document.getElementById('fp-thumb-img-ground');
  const thumbFirst = document.getElementById('fp-thumb-img-first');
  const thumbSecond = document.getElementById('fp-thumb-img-second');

  const compassTitle = document.getElementById('fp-compass-title');
  const compassSub = document.getElementById('fp-compass-sub');
  const buaGround = document.getElementById('fp-bua-ground');
  const buaFirst = document.getElementById('fp-bua-first');
  const buaSecond = document.getElementById('fp-bua-second');
  const buaParking = document.getElementById('fp-bua-parking');
  const buaTotal = document.getElementById('fp-bua-total');

  let currentFacing = 'East';
  let currentPlot = '200';
  let currentLevel = 'elevation';

  const syncFloorPlanExplorer = () => {
    const data = VILLA_CONFIG_DATA[currentFacing];
    if (!data) return;
    const spec = data.specs[currentPlot];
    const activeImgUrl = data.mainImages[currentLevel];
    const levelLabel = LEVEL_LABELS[currentLevel] || '3D Elevation';
    const fullHeading = `${currentPlot} SQ.YD ${currentFacing} Facing Villa`;

    if (vaastuBadge) vaastuBadge.textContent = data.badge;
    if (configTitle) configTitle.textContent = fullHeading;
    if (configDesc) configDesc.textContent = data.desc;

    if (thumbElevation) thumbElevation.src = data.thumbImages.elevation;
    if (thumbGround) thumbGround.src = data.thumbImages.ground;
    if (thumbFirst) thumbFirst.src = data.thumbImages.first;
    if (thumbSecond) thumbSecond.src = data.thumbImages.second;

    if (mainImg && activeImgUrl) {
      mainImg.src = activeImgUrl;
      mainImg.alt = `${fullHeading} — ${levelLabel}`;
      const mainStage = mainImg.closest('.villa-plan-main-stage');
      if (mainStage) {
        mainStage.classList.toggle('is-floorplan-diagram', currentLevel !== 'elevation');
      }
    }
    if (stagePill) {
      stagePill.textContent = `${fullHeading} · ${levelLabel}`;
    }
    if (zoomBtn && activeImgUrl) {
      zoomBtn.setAttribute('data-lightbox-src', activeImgUrl);
      zoomBtn.setAttribute('data-lightbox-title', `${fullHeading} (${levelLabel}) — Rock Palms Abound Serenity`);
    }

    if (compassTitle) compassTitle.textContent = `${currentPlot} SQ.YD`;
    if (compassSub) compassSub.textContent = `${currentFacing.toUpperCase()} FACING`;

    if (spec) {
      if (buaGround) buaGround.textContent = spec.ground;
      if (buaFirst) buaFirst.textContent = spec.first;
      if (buaSecond) buaSecond.textContent = spec.second;
      if (buaParking) buaParking.textContent = spec.parking;
      if (buaTotal) buaTotal.textContent = spec.total;
    }

    facingBtns.forEach((btn) => {
      const isMatch = btn.getAttribute('data-villa-facing') === currentFacing;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });

    plotBtns.forEach((btn) => {
      const isMatch = btn.getAttribute('data-plot-size') === currentPlot;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });

    thumbBtns.forEach((btn) => {
      const isMatch = btn.getAttribute('data-fp-level') === currentLevel;
      btn.classList.toggle('is-active', isMatch);
    });
  };

  facingBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFacing = btn.getAttribute('data-villa-facing') || 'East';
      syncFloorPlanExplorer();
    });
  });

  plotBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPlot = btn.getAttribute('data-plot-size') || '200';
      syncFloorPlanExplorer();
    });
  });

  thumbBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentLevel = btn.getAttribute('data-fp-level') || 'elevation';
      syncFloorPlanExplorer();
    });
  });
}

/* ==========================================================================
   17. FULL-VIEW PLAN & MAP LIGHTBOX MODAL (<dialog id="plan-lightbox-modal">)
   ========================================================================== */
const planLightboxModal = document.getElementById('plan-lightbox-modal');
const lightboxModalImg = document.getElementById('lightbox-modal-img');
const lightboxModalTitle = document.getElementById('lightbox-modal-title');

if (planLightboxModal && lightboxModalImg) {
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-lightbox-src]');
    if (!trigger) return;
    const src = trigger.getAttribute('data-lightbox-src');
    const title = trigger.getAttribute('data-lightbox-title') || 'Full View';
    if (src) {
      lightboxModalImg.src = src;
      lightboxModalImg.alt = title;
      if (lightboxModalTitle) lightboxModalTitle.textContent = title;
      if (typeof planLightboxModal.showModal === 'function') {
        planLightboxModal.showModal();
      }
    }
  });
}

/* ==========================================================================
   18. BLOGS PAGE: PAGINATION (Page 1 / Page 2 / All 6) & FULL ARTICLE READER VIEW
   (100% Verbatim Articles From Live Site Module 9166)
   ========================================================================== */
const SKD_BLOGS_DATA = [
  {
    id: 1,
    slug: 'dundigal-connectivity-infrastructure-blueprint-hyderabad-investment-hub',
    name: "The Infrastructure Blueprint: How Dundigal's Connectivity (ORR, RRR) is Forging Hyderabad's Next Great Investment Hub",
    date: '02 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/clubhouse-aerial.jpg',
    article: {
      introduction: [
        'In the world of real estate, the age-old mantra is "location, location, location." But in Hyderabad, a city expanding at an unprecedented rate, that mantra has evolved. Today, the winning formula is "connectivity, connectivity, connectivity." No other region in the city embodies this new truth more powerfully than Dundigal.',
        "For years, Dundigal was a distant name, known primarily as the prestigious home of the Indian Air Force Academy. Today, it stands as one of the most strategic and intelligent investment locations in the entire Hyderabad Metropolitan Region (HMR). This transformation hasn't been accidental; it's the direct result of a massive, state-backed infrastructure blueprint that has turned a once-remote area into a hyper-connected nexus.",
        'For the savvy investor, understanding this infrastructure is key to understanding why Dundigal isn\'t just a "good" investment—it\'s arguably the best long-term bet in the city right now. This is a deep dive into the concrete, steel, and tarmac that is paving the way for Dundigal\'s explosive growth.',
      ],
      parts: [
        {
          label: 'Part 1: The Game-Changer (The ORR)',
          aboveParas: [
            "The first and most critical piece of the puzzle is the 158-kilometer, 8-lane marvel known as the Nehru Outer Ring Road (ORR). The ORR isn't just a road; it's an economic artery that has fundamentally redefined Hyderabad's geography.",
            "Dundigal's golden ticket is its direct access to this artery via Exit 5 (Dundigal/Medchal). This exit doesn't just put Dundigal on the map; it links it, via a high-speed, signal-free corridor, to every major economic hub in the city.",
          ],
          listParas: [
            {
              type: 'disc',
              para: "Let's quantify this impact:",
              list: [
                'To the IT Corridor: From the Dundigal ORR entry, an employee can reach the Gachibowli and Financial District exits in approximately 30-40 minutes. This single fact has transformed the region. It is no longer a remote outpost; it is now a viable and peaceful "commuter suburb" for the city\'s 600,000+ IT workforce. Professionals can now realistically work in the congested IT hub but live in the serene, green, and spacious environment of Dundigal.',
                'To the Airport: The ORR provides a seamless 45-50 minute drive to the Rajiv Gandhi International Airport (RGIA) in Shamshabad. This is a crucial factor for business travelers, NRIs, and the logistics industry.',
                "To Other Hubs: Its proximity to the Kompally exit (10-15 minutes) connects it to one of North Hyderabad's biggest commercial and retail zones",
              ],
            },
          ],
          belowParas: [
            "The ORR has already completed its primary mission: it unlocked the land's value and made it accessible. This accessibility triggered the first wave of residential development, primarily in the form of the gated villa and plotted communities that now define the area.",
          ],
        },
        {
          label: 'Part 2: The Future Multiplier (The RRR)',
          aboveParas: [
            'If the ORR was the match that lit the fire, the upcoming Regional Ring Road (RRR) is the fuel that will turn it into an inferno of growth.',
            "The RRR is a colossal 340-kilometer, 4-lane access-controlled expressway that will encircle Hyderabad outside the ORR. This project is the single largest infrastructure undertaking in Telangana's history and is a core component of the HMDA's long-term master plan.",
          ],
          listParas: [
            {
              type: 'numeric',
              para: 'Here’s why this is a generational opportunity for Dundigal investors:',
              list: [
                'Strategic Alignment: The RRR is being built in two parts: Northern (Sangareddy to Choutuppal) and Southern. The Northern part is the priority, and its alignment passes directly through this greater Dundigal-Medchal belt.',
                "Decongestion and New Hubs: The RRR's primary purpose is to divert all inter-state highway truck and cargo traffic away from the ORR, freeing the ORR to become a true intra-city expressway.",
                'Creation of Satellite Townships: The government\'s stated plan for the RRR is not just to build a road, but to create "new urban nodes and centres" and "satellite townships" all along its corridor [3]. These nodes are designated for massive industrial clusters, logistics parks, and IT centers.',
              ],
            },
          ],
          belowParas: [
            'Dundigal is perfectly positioned at the intersection of the existing ORR and the upcoming RRR. This creates a "growth sandwich," where the region benefits from both immediate city connectivity (ORR) and future regional economic connectivity (RRR).',
            'As of late 2024 and early 2025, the Northern segment of the RRR is in the advanced stages of tendering and land acquisition, with the foundation stone already laid [3]. Investors who buy in Dundigal now are buying at pre-RRR completion prices. The appreciation cycle that the ORR triggered in Kokapet and Narsingi from 2008 to 2018 is poised to repeat itself here, but on an even grander scale.',
          ],
        },
        {
          label: 'Part 3: The Arterial Network That Binds It Together',
          listParas: [
            {
              type: 'disc',
              para: 'Beyond the two "ring roads," Dundigal\'s connectivity is further strengthened by a robust network of national and state highways:',
              list: [
                'NH-44 (Srinagar-Kanyakumaru Highway): This major national highway runs through the adjacent Medchal area, providing a direct link to the northern states and the industrial belts of Kompally and Jeedimetla.',
                "Internal Master Plan Roads: As part of the HMDA's planned development, the area is seeing a rapid expansion of its internal road network, with 100-foot and 80-foot arterial roads connecting the ORR service road to the burgeoning residential layouts. This ensures that the region grows in an organized, grid-like fashion, preventing the chaotic bottlenecks seen in older parts of the city.",
              ],
            },
          ],
        },
      ],
      conclusion: {
        label: 'Conclusion: An Investment Paved in Concrete',
        paras: [
          'In real estate, speculation can be dangerous. But investing based on tangible, funded, and under-construction infrastructure is the safest and smartest form of strategic investment.',
          "The case for Dundigal is not built on hype; it's built on a foundation of asphalt and concrete.",
          'The ORR has already made it accessible and desirable. The RRR is set to make it a critical economic and logistics hub for the entire state. This "infrastructure-led" development ensures that the demand for property in Dundigal will be sustainable and multi-faceted, driven not just by residential demand but by the thousands of jobs the RRR corridor will create.',
          "Buying in Dundigal today is the equivalent of buying in Gachibowli in the early 2000s or Kokapet in 2010. The blueprint for its future is already drawn, and the machines are already on the ground. The only question is whether you'll be a part of it.",
        ],
      },
      references: [
        '[1] Aparna Constructions. (n.d.). "The Perfect Place for Open Plots Investment in Dundigal." [2] Housing.com. (Oct 2025). "Regional ring road (RRR) Hyderabad map, route and real estate impact." [3] HMDA. (n.d.). "Master Plan."',
      ],
    },
  },
  {
    id: 2,
    slug: 'dundigal-economic-anchor-new-frontier',
    name: "Beyond Residential: Dundigal's Rise as an Economic Anchor (Aerospace, Logistics, and IT's New Frontier)",
    date: '04 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/best-location.jpg',
    article: {
      introduction: [
        'When investors evaluate a real estate market, they often look at the "pull factors"—the fundamental economic drivers that create jobs and pull a population to an area. For decades, Hyderabad\'s story had one pull factor: IT. This concentrated all growth in the western corridor, from HITEC City to Gachibowli.',
        'Today, a far more resilient and diverse economic story is unfolding in North-West Hyderabad, and Dundigal is at its epicenter. This region is not a sleepy suburb; it is a powerful economic anchor being fueled by a "triple-threat" of industry: Aerospace & Defence, Logistics & Warehousing, and the new, decentralized IT frontier.',
        'This diversified economy makes Dundigal one of the most stable and high-potential investment destinations in the city. A region with multiple job engines is insulated from the slumps of any single sector, ensuring consistent and long-term demand for housing.',
      ],
      parts: [
        {
          label: 'Part 1: The "Anchor" Tenant - Aerospace & Defence',
          listParas: [
            {
              type: 'disc',
              para: 'Long before it was a real estate hotspot, Dundigal was, and still is, the home of the prestigious Indian Air Force Academy (AFA). This massive defence installation acts as a powerful "anchor tenant" for the entire region, much like a major university or hospital. It provides:',
              list: [
                'Economic Stability: The AFA brings thousands of high-income, permanent personnel and their families to the area, creating a baseline of stable, non-speculative demand for housing and services.',
                "A High-Tech Ecosystem: The AFA's presence has naturally attracted a cluster of ancillary aerospace and defence industries. Hyderabad is one of India's biggest aerospace hubs, home to giants like Lockheed Martin, Boeing, TATA Advanced Systems, and GE Aviation [4]. Many of the MSMEs and component suppliers that form the backbone of this ecosystem are located in the northern belt, leveraging the proximity to both the AFA and the industrial parks of Medchal and Patancheru.",
              ],
            },
          ],
          belowParas: [
            "This defence and aerospace presence gives the region an economic identity that is separate from IT and provides a high-value, high-skill employment base that continues to grow as India's defence manufacturing sector expands.",
          ],
        },
        {
          label: 'Part 2: The "Growth Engine" - Logistics & Warehousing',
          listParas: [
            {
              type: 'disc',
              para: "This is the region's single biggest commercial driver. Dundigal's location is a logistician's dream, perfectly situated at the intersection of:",
              list: [
                'The Outer Ring Road (ORR): For fast, intra-city distribution.',
                'National Highway 44 (NH-44): The main highway connecting Hyderabad to North India.',
                'The upcoming Regional Ring Road (RRR): Designed specifically to be a freight and logistics corridor.',
              ],
            },
            {
              type: 'disc',
              para: "Because of this unparalleled connectivity, the Medchal-Dundigal-Kompally belt has exploded into Hyderabad's primary logistics and warehousing triangle. Reports from real estate consultancies like JLL and Knight Frank consistently highlight this zone as the leader in warehousing absorption. What does this mean for an investor?",
              list: [
                'Massive Job Creation: Logistics parks are not just empty sheds. They are sophisticated operations run by companies like Amazon, Flipkart, DHL, and countless 3PL (Third-Party Logistics) providers. These hubs create thousands of jobs, from warehouse managers and supply chain analysts to technicians and operations staff.',
                'Commercial Land Value: The demand for large-scale warehousing has driven up commercial land values, which has a positive "ripple effect" on adjacent residential plot values.',
                "A Self-Sustaining Economy: This logistics boom creates a massive B2B and B2C ecosystem. This isn't a future promise; it's a visible reality. A drive along the Medchal highway reveals massive warehouses and logistics parks already in full operation [5].",
              ],
            },
          ],
        },
        {
          label: 'Part 3: The "New Frontier" - IT and Education',
          listParas: [
            {
              type: 'numeric',
              para: 'While Dundigal is not Gachibowli, it is rapidly becoming a vital satellite hub for the IT sector, thanks to two major trends:',
              list: [
                'Decentralized Development: The Telangana government is actively promoting a "Look East" and "Look North" policy to de-congest the western IT corridor. The most prominent example of this in the north is the Gateway IT Park at Kandlakoya, just a 15-20 minute drive from Dundigal. This park is designed to host IT and ITeS companies, bringing thousands of tech jobs to the region\'s doorstep.',
                'The "Work-from-Near-Home" Model: The IT workforce, now highly mobile, is moving away from the congested core. They are seeking locations like Dundigal where they can get a larger home and a better quality of life, connected to their Gachibowli office via the ORR for the 2-3 days a week they need to commute.',
              ],
            },
          ],
          belowParas: [
            "Furthermore, Dundigal is a major educational hub. It is home to some of the city's largest and most respected engineering colleges, including the Institute of Aeronautical Engineering (IARE) and the MLR Institute of Technology (MLRIT). These institutions collectively have tens of thousands of students and faculty, creating an incredibly strong and consistent rental market for apartments and villas, independent of the IT cycle.",
          ],
        },
        {
          label: 'Conclusion: The Power of a Diversified Portfolio',
          listParas: [
            {
              type: 'disc',
              para: 'The real estate story of the old West (Gachibowli/Kokapet) is a story of a single engine: IT. The real estate story of Dundigal is that of a modern, resilient, multi-engine economy. When you invest in Dundigal, you are buying into a region supported by:',
              list: [
                'The stability of Government & Defence (AFA).',
                'The high-growth, high-tech industry of Aerospace.',
                'The explosive, job-creating engine of Logistics & Warehousing.',
                'The emerging wave of decentralized IT (Kandlakoya).',
                'The consistent rental demand from a massive Educational base (IARE, MLRIT).',
              ],
            },
          ],
          belowParas: [
            "This economic diversity is what makes Dundigal a uniquely secure and high-growth investment. It is not reliant on a single sector's fortunes but is instead built on the fundamental, interconnected pillars of the modern Hyderabad economy.",
          ],
        },
      ],
      references: [
        '[4] Property Adviser. (Mar 2021). "Hyderabad Has Emerged as a Hub of Aerospace Technology." [5] MagicBricks. (Oct 2025). "Warehouse/Godown For Rent in Medchal, Hyderabad." [14] Justdial. (n.d.). "Multinational Companies in Kandlakoya, Rangareddy."',
      ],
    },
  },
  {
    id: 3,
    slug: 'roi-analysis-dundigal-vs-hyderabad',
    name: "The ROI Deep Dive: A Data-Driven Analysis of Dundigal vs. Hyderabad's Saturated Corridors",
    date: '06 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/about-pillar-value.jpg',
    article: {
      introduction: [
        'In real estate investment, the ultimate goal is a strong Return on Investment (ROI). This return is a simple equation: high capital appreciation + stable rental income, all relative to a low acquisition cost.',
        'For the past decade, investors flocked to Hyderabad\'s western hubs like Gachibowli, Kokapet, and the Financial District. They paid a premium, and they saw good returns. But today, that market is mature. The entry barrier is astronomically high, and the percentage-wise growth has naturally slowed. The "10x" growth story in Kokapet is a story of the past. For the investor seeking the next 10x opportunity, the data points decisively to North-West Hyderabad, specifically the Dundigal-Bowrampet corridor. This region offers what the saturated west no longer can: a low entry point, a proven track record of high appreciation, and a future powered by massive infrastructure growth. This is a data-driven breakdown of why Dundigal is Hyderabad\'s new ROI champion.',
      ],
      parts: [
        {
          label: 'Part 1: The Affordability Advantage (The "Low Entry")',
          aboveParas: [
            "The first rule of high-growth investing is to buy before the market peaks. Dundigal's primary advantage is its affordability relative to the established hubs.",
          ],
          listParas: [
            {
              type: 'disc',
              para: "Let's compare the cost of a 200-square-yard plot, the standard for investment:",
              list: [
                'In Kokapet / Neopolis: A 200 sq. yd. plot in a new layout would cost upwards of ₹1.5 - ₹2.0 Lakhs per square yard. Total Investment: ₹3.0 Cr - ₹4.0 Cr.',
                'In Dundigal: A 200 sq. yd. plot in a premium, HMDA-approved, gated community layout costs between ₹30,000 - ₹40,000 per square yard [1, 12]. Total Investment: ₹60 L - ₹80 L.',
              ],
            },
          ],
          belowParas: [
            'The difference is staggering. For the price of one plot in Kokapet, an investor can acquire a portfolio of 4 to 5 plots in Dundigal. This diversification mitigates risk and multiplies the potential for upside. Even in the villa market, the story is the same. A 4BHK villa in Kokapet can easily breach ₹8 Cr - ₹10 Cr [15]. In Dundigal, brand new 3BHK and 4BHK villas from top developers are available in the ₹1.1 Cr - ₹2.5 Cr range [12]. This low acquisition cost is the foundation of a high-ROI strategy.',
          ],
        },
        {
          label: 'Part 2: The Proven Track Record (The "High Appreciation")',
          listParas: [
            {
              type: 'disc',
              para: 'A low entry price is only good if the value actually goes up. Dundigal is not a speculative "future" market; it has a proven 5-year track record of robust appreciation, backed by Hyderabad\'s overall market strength.',
              list: [
                "City-Wide Growth: According to research from ANAROCK, Hyderabad as a whole has seen some of the highest property price increases among India's top cities, with a consistent 10% average annual increase over the last five years [6].",
                'District-Level Dominance: A January 2025 report from Knight Frank, as cited by the New Indian Express, revealed that the Medchal-Malkajgiri district (where Dundigal is located) witnessed the highest price appreciation in all of Hyderabad, clocking an impressive 11% year-on-year price rise [8].',
              ],
            },
          ],
          belowParas: [
            "This isn't a projection; this is a historical fact. Dundigal is in the fastest-appreciating district in the entire city. While prices in mature areas grew by 5-7%, this region led the pack. Investors who bought a plot for ₹15,000/sq.yd in 2019 are seeing it valued at over ₹30,000/sq.yd today—a 100% return in 5 years.",
          ],
        },
        {
          label: 'Part 3: The Rental Yield Equation (The "Stable Income")',
          listParas: [
            {
              type: 'disc',
              para: "A common criticism of emerging markets is low rental yield. However, Dundigal's unique economic drivers create a surprisingly stable rental market:",
              list: [
                'The Educational Hub: The presence of massive engineering colleges (IARE, MLRIT) creates a captive audience of tens of thousands of students and faculty, all needing rental accommodation.',
                'The Industrial/Logistics Workforce: The growing logistics parks in Medchal and the industrial belt create strong rental demand from managers, analysts, and skilled workers.',
                'The IT "Spillover": Professionals working in Gachibowli are increasingly renting villas in the Dundigal/Bowrampet area, trading a small commute on the ORR for a much larger house at a lower rent.',
              ],
            },
          ],
          belowParas: [
            'A 2025 report on rental yields in Hyderabad places Bachupally (Dundigal\'s direct neighbor) at a healthy 3-4% rental yield [13]. While this may be a percentage point lower than Kokapet\'s 4-6%, the acquisition cost is 3-4 times lower. A 3.5% yield on a ₹1.5 Cr villa is a far more attractive and achievable proposition than a 5% yield on an ₹8 Cr villa.',
          ],
        },
        {
          label: 'Part 4: The X-Factor (The "Future Growth")',
          aboveParas: [
            'The final component of ROI is future potential. The 11% YoY growth seen so far was driven almost entirely by the ORR. The next wave of growth will be driven by the Regional Ring Road (RRR).',
          ],
          listParas: [
            {
              type: 'disc',
              para: 'As the RRR becomes operational, Dundigal will transform from a "commuter suburb" to a "critical economic node."',
              list: [
                'The Parallel: Investors in Kokapet saw their land values multiply when the ORR became operational and the Financial District was built.',
                'The Opportunity: Investors in Dundigal are in the same position today. They are buying before the RRR is operational and before the new logistics and IT parks (like Kandlakoya) are fully occupied.',
              ],
            },
          ],
        },
        {
          label: 'Conclusion: The Smart Money is Moving North-West',
          listParas: [
            {
              type: 'disc',
              para: 'When you run the numbers, the investment thesis for Dundigal is undeniable:',
              list: [
                'Low Acquisition Cost: 4-5 times cheaper than saturated western hubs.',
                'Highest Capital Appreciation: Already performing, with a proven 11% YoY growth, the highest in Hyderabad.',
                'Stable Rental Yield: A solid 3-4% return, supported by a diverse economy of education, logistics, and IT.',
                'Massive Future Upside: The RRR provides a clear, government-backed catalyst for the next wave of 10x growth.',
              ],
            },
          ],
          belowParas: [
            "The saturated markets of Kokapet and Gachibowli are a safe place to park money. Dundigal is the strategic location to grow it. The data shows the smart money is no longer just looking west; it's looking North-West.",
          ],
        },
      ],
      references: [
        '[1] MagicBricks. (Oct 2025). "Plots for Sale in Dundigal, Hyderabad." [6] The Hans India. (Feb 2023). "Hyderabad property prices up 10% yearly in last 5 years." [8] New Indian Express. (Feb 2025). "Hyderabad records 24 per cent YoY surge in value of homes in January 2025." [12] Housing.com. (Oct 2025). "New Residential Projects in Dundigal, Hyderabad." [13] Address Advisors. (Oct 2025). "Rental Yield in Hyderabad 2025."',
      ],
    },
  },
  {
    id: 4,
    slug: 'work-life-paradigm-families-professionals-choosing-dundigal-serenity',
    name: 'The New "Work-Life" Paradigm: Why Families and Professionals are Choosing Dundigal\'s Serenity Over City Congestion',
    date: '08 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/nature-into-home.jpg',
    article: {
      introduction: [
        'For the past decade, the Hyderabad dream was a 2BHK apartment in a high-rise, as close as possible to the IT corridor. The dream was about minimizing the commute. But this came at a cost: traffic, pollution, noise, and a life lived in "concrete boxes" with no room to breathe. The post-pandemic world has fundamentally changed this dream. The new "Hyderabad Dream" is no longer just about the commute; it\'s about quality of life. It\'s about space, clean air, a private garden, and a safe community for children to grow. And as professionals and families begin this search for a "no-compromise" lifestyle, one region is emerging as the clear answer: Dundigal.',
        'Dundigal\'s investment potential isn\'t just built on infrastructure and economics; it\'s built on a superior "lifestyle product" that is in high demand. It offers the perfect, and perhaps only, blend of urban connectivity and serene, spacious living.',
      ],
      parts: [
        {
          label: 'Part 1: Escaping the Concrete Jungle',
          aboveParas: [
            'The core appeal of Dundigal is its environment. The region is characterized by its rolling green landscapes, open spaces, and a naturally lower-density development profile. A significant reason for this is the "green buffer" created by the massive, 7,000-acre campus of the Dundigal Air Force Academy (AFA).',
          ],
          listParas: [
            {
              type: 'disc',
              para: 'This results in:',
              list: [
                "Cleaner Air: Being on the city's outskirts, with less traffic and more green cover, the air quality is measurably better.",
                'Less Noise Pollution: The region is free from the 24/7 din of city traffic, offering a tranquility that is impossible to find in Gachibowli or Kukatpally.',
                'A Room to Breathe: The skyline is open, the roads are wide, and the sense of space is immediate.',
              ],
            },
          ],
          belowParas: [
            'This is a powerful "pull factor" for families looking to escape the urban burnout and for professionals (especially in the hybrid work model) who no longer need to live five minutes from their office.',
          ],
        },
        {
          label: 'Part 2: The Rise of the Villa & Gated Community',
          listParas: [
            {
              type: 'disc',
              para: "Dundigal's real estate market is perfectly aligned with the new post-COVID demand for more space. The market here is dominated by:",
              list: [
                'Luxury Villas: Sprawling gated communities with 3, 4, and 5-BHK villas offer private gardens, home-office space, and premium amenities (clubhouses, pools, sports facilities) that families crave.',
                'Premium Plotted Layouts: Large, HMDA-approved plotted layouts give buyers the freedom to design their own dream homes in a secure, well-planned community.',
              ],
            },
          ],
          belowParas: [
            'This "product-market fit" is a key investment driver. The demand for spacious villas and plots is at an all-time high, and Dundigal is one of the few well-connected areas that can deliver this product at an accessible price point.',
          ],
        },
        {
          label: 'Part 3: The Myth of Isolation (The Social Infrastructure)',
          listParas: [
            {
              type: 'disc',
              para: "Anchored between the established Kompally and Bachupally corridors, Dundigal is not isolated; it is simply peaceful:",
              list: [
                'A Hub of Top-Tier Schools: The region is a 15-20 minute drive from some of the best educational institutions in Hyderabad.',
                "International Schools: DRS International, St. Peter's International, Delhi International (all in nearby Kompally) [9].",
                'CBSE/ICSE Schools: Oakridge International (Bachupally), Silver Oaks International (Bachupally), and many more are within an easy commute.',
                "Accessible Healthcare: Major multi-specialty hospitals like SLG Hospitals, Usha Mullapudi Cardiac Centre, and People's Hospital are all within a 20-25 minute drive.",
                'Retail & Entertainment: The entire commercial and retail hub of Kompally is just 15 minutes away, including multiplexes, malls, restaurants, and cafes.',
              ],
            },
          ],
        },
      ],
      conclusion: {
        label: 'Conclusion: Investing in a Better "Why"',
        paras: [
          'The "what" of the Dundigal investment is the land or the villa. The "where" is the high-growth North-West corridor. But the "why" is the lifestyle.',
          'Dundigal is at the forefront of this new paradigm. It offers the "no-compromise" solution: a spacious, serene, and green lifestyle for your family, backed by top-tier social infrastructure, and all connected to the city\'s economic heart by the ORR. For an end-user, it\'s an investment in your family\'s well-being. For a pure investor, it\'s a smart bet on the most in-demand real estate "product" in the market today: quality of life.',
        ],
      },
      references: [
        '[1] Housing.com. (Oct 2025). "Property Price & Trends in Dundigal, Hyderabad." [2] Aparna Constructions. (n.d.). "The Perfect Place for Open Plots Investment in Dundigal." [9] Sulekha.com. (Aug 2025). "Top International Schools in Dundigal, Hyderabad." [12] Housing.com. (Oct 2025). "New Residential Projects in Dundigal, Hyderabad."',
      ],
    },
  },
  {
    id: 5,
    slug: 'dundigal-hmda-2041-master-plan',
    name: "Future-Proofing Your Portfolio: Dundigal's Strategic Role in the HMDA 2041 Master Plan",
    date: '10 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/about-pillar-infrastructure.jpg',
    article: {
      introduction: [
        'A smart real estate investment isn\'t just a bet on current trends; it\'s an alignment with a long-term, official vision. The biggest investment wins don\'t come from chasing hype—they come from understanding a city\'s master plan and buying into a future that is already being built. In Hyderabad, that blueprint is the HMDA Master Plan, a comprehensive document that outlines the city\'s zoning, infrastructure, and growth trajectory until 2041. A close look at this master plan reveals that Dundigal\'s rise is not an accident. It is a deliberate and strategic component of the government\'s plan to de-congest Hyderabad and create new, self-sustaining economic hubs. For an investor, this means your investment is "future-proofed"—it is backed by government policy, aligned with planned infrastructure, and designed for sustainable, long-term growth.',
      ],
      parts: [
        {
          label: 'Part 1: What is the HMDA Master Plan?',
          listParas: [
            {
              type: 'disc',
              para: 'The Hyderabad Metropolitan Development Authority (HMDA) Master Plan is the statutory document that governs the development of the entire 7,257 sq. km. metropolitan region. It dictates:',
              list: [
                'Zoning: What land can be used for (Residential, Commercial, Industrial, Peri-Urban, Green Belt, etc.).',
                'Infrastructure: The alignment of major roads (like the ORR and RRR), metro lines, and logistics hubs.',
                'Growth Corridors: It identifies new areas for focused development to ensure the city grows in a planned manner, not a chaotic sprawl.',
              ],
            },
          ],
          belowParas: [
            'Investing in an area that is not aligned with the master plan is a gamble. Investing in a "growth corridor" designated by the plan is the safest bet you can make.',
          ],
        },
        {
          label: 'Part 2: Dundigal\'s Role: A "New Urban Node"',
          aboveParas: [
            'The core policy of the new HMDA Master Plan is decentralized development. The planners recognize that the western corridor (Gachibowli/Kukatpally) is overburdened. The only sustainable solution is to create new, self-sufficient "satellite townships" or "urban nodes" that have their own economic engines and social infrastructure.',
            'This is where the Regional Ring Road (RRR) comes in. The RRR is the primary tool for creating these new nodes. The HMDA plan explicitly states that the RRR corridor will be flanked by industrial clusters, logistics parks, IT centers, and satellite townships [3].',
          ],
          listParas: [
            {
              type: 'disc',
              para: 'Dundigal is not just near this new corridor; it is part of it. The Master Plan has zoned the Dundigal-Medchal belt for a mix of residential, institutional, and high-tech industrial use. This means:',
              list: [
                'Growth is Guaranteed: The government is actively pushing industries (logistics, aerospace, light manufacturing) to this region.',
                'Growth is Organized: The plan provides for wide 100-ft and 80-ft internal roads, green buffer zones, and designated commercial areas. This prevents the haphazard development that plagues older parts of the city and ensures a higher quality of life.',
                'Value is Protected: Your residential investment is protected from having a heavy industrial plant or a chaotic market pop up next to it, as all development must follow this zoning map.',
              ],
            },
          ],
        },
        {
          label: 'Part 3: The "Look North" Policy in Action',
          listParas: [
            {
              type: 'disc',
              para: "Beyond the RRR, the government's commitment to Dundigal's future is visible in its active promotion of non-IT and decentralized IT hubs in the area:",
              list: [
                'Gateway IT Park (Kandlakoya): Located just 15-20 minutes from Dundigal, this IT park is a flagship project of the "Look North" policy. It is designed to attract IT and ITeS companies, creating a tech-job ecosystem right at Dundigal\'s doorstep.',
                'Aerospace & Defence Hub: The state government has consistently promoted Hyderabad as India\'s "Aerospace Capital." The ecosystem anchored by the Dundigal Air Force Academy is a key part of this industrial policy, ensuring long-term state support and investment in the region\'s high-tech manufacturing base [4].',
              ],
            },
          ],
          belowParas: [
            'This policy-driven development is what "future-proofs" your investment. You are not just buying into a residential layout; you are buying into a comprehensive, government-backed economic plan that is already in motion.',
          ],
        },
        {
          label: 'Conclusion: Invest with Confidence, Invest with the Plan',
          aboveParas: [
            'A real estate "bubble" happens when prices are driven purely by speculation and hype, with no underlying economic or infrastructure fundamentals. Dundigal is the opposite of a bubble.',
          ],
          listParas: [
            {
              type: 'numeric',
              para: 'Its growth is fundamentally sound, built on two unshakable pillars:',
              list: [
                'Massive, Funded Infrastructure: The operational ORR and the under-construction RRR.',
                'A Deliberate Master Plan: The HMDA\'s official designation of the region as a new "Urban Node" for decentralized development (logistics, IT, aerospace).',
              ],
            },
          ],
          belowParas: [
            'When you invest in an HMDA-approved layout in Dundigal, you are doing more than just buying a piece of land. You are becoming a stakeholder in the official, long-term, and sustainable future of Hyderabad. The master plan provides a clear roadmap for appreciation, and all signs on that map point directly to Dundigal.',
          ],
        },
      ],
      references: [
        '[3] Housing.com. (Oct 2025). "Regional ring road (RRR) Hyderabad map, route and real estate impact." [4] Property Adviser. (Mar 2021). "Hyderabad Has Emerged as a Hub of Aerospace Technology." [11] HMDA. (n.d.). "Master Plan." [14] Justdial. (n.d.). "Multinational Companies in Kandlakoya, Rangareddy."',
      ],
    },
  },
  {
    id: 6,
    slug: 'dundigal-investor-playbook-plots-vs-villas-afa-noc',
    name: "The Investor's Playbook for Dundigal: Plots vs. Villas and the Critical Due Diligence (The AFA NOC Explained)",
    date: '12 October, 2025',
    timeReq: '5 min Read',
    coverImage: 'assets/images/aerial-masterplan.jpg',
    article: {
      introduction: [
        "You've seen the data. You understand the infrastructure, the economic drivers, and the long-term master plan. You are convinced that Dundigal is Hyderabad's next great real estate frontier.",
        'Now comes the most important part: the how. How do you execute this investment safely and profitably?',
        'The Dundigal market is booming, but this very boom creates noise and attracts all kinds of players. A smart investor is a diligent investor. This is your practical playbook for investing in Dundigal, covering the two main investment choices (Plots vs. Villas) and the single most critical piece of due diligence unique to this area: the Air Force Academy (AFA) No Objection Certificate (NOC).',
      ],
      parts: [
        {
          label: 'Part 1: The Great Debate - Plots vs. Villas',
          aboveParas: [
            'Your first decision is what to buy. Your choice depends on your budget, timeline, and investment goals.',
          ],
          listParas: [
            {
              type: 'disc',
              para: 'Choice A: The Investment Plot (The "High-Growth" Play)',
              list: [
                'What it is: A piece of land, typically 150-300 square yards, in an HMDA-approved and RERA-registered gated layout [1, 12].',
                'Highest Capital Appreciation: Land is the asset that appreciates the most. As infrastructure (like the RRR) develops, the value of the land itself multiplies.',
                'Lower Entry Cost: A plot is 4-5 times cheaper than a villa, allowing you to enter the market for ₹60-80 Lakhs.',
                'Flexibility: You can hold it for 5-10 years and sell, or build your own custom home later.',
                'Lower Maintenance: No significant carrying costs beyond basic property taxes.',
              ],
            },
            {
              type: 'disc',
              para: 'Choice B: The Gated Villa (The "Lifestyle & Income" Play)',
              list: [
                'Immediate Lifestyle & Rental Utility: Move into a completed resort-style community or lease to families and professionals commuting via ORR Exit 5.',
                'Long-Term Horizon: Combines land appreciation with built-space utility.',
              ],
            },
          ],
        },
        {
          label: 'Part 2: The Critical Hurdle - The Air Force Academy (AFA) NOC',
          listParas: [
            {
              type: 'disc',
              para: 'This is the most important section of this playbook. You must understand this before you sign any cheque in Dundigal:',
              list: [
                'What is it? Dundigal is home to the Indian Air Force Academy (AFA), a sensitive and active defence installation. To ensure the safety of flight operations, the Government of India, under the Indian Aircraft Act, legally restricts construction within a certain radius of all aerodromes [10].',
                'What are the Rules? Any construction within a 20-kilometer radius of an IAF aerodrome requires a "No Objection Certificate" (NOC) from the Ministry of Defence / local AFA authorities [10]. This NOC primarily governs the maximum permissible height of the building.',
                'What is the Risk? If a developer builds a high-rise where the AFA NOC only permits low-rise villas, that project is non-compliant.',
                'What is the Investor\'s "Shield"? When evaluating any project in Dundigal—whether it\'s an apartment, a villa, or a plotted layout—always verify the HMDA, RERA, and AFA NOC approvals.',
              ],
            },
          ],
          belowParas: [
            'This single piece of paper is your proof that the project is compliant and that your investment is safe from this specific regional risk.',
          ],
        },
        {
          label: 'Part 3: Your 5-Point Due Diligence Checklist',
          listParas: [
            {
              type: 'numeric',
              para: 'Do not invest in Dundigal (or anywhere) without this 5-point check:',
              list: [
                'HMDA / RERA Approval: Is the layout 100% approved by HMDA and registered with Telangana RERA? Verify the RERA number on the official portal.',
                'AFA NOC: Verify the project has valid height clearance/NOC compliance.',
                'Clear Title & Link Documents: Perform a title search verifying an unbroken chain of ownership documents.',
                'Master Plan Alignment: Check the HMDA Master Plan to ensure the land is in a Residential (R1, R2) zone.',
                'Developer Reputation: Choose a developer with a proven track record of delivered communities in Hyderabad.',
              ],
            },
          ],
        },
      ],
      conclusion: {
        label: 'Conclusion: The Confident Investor',
        paras: [
          'Dundigal is a land of incredible opportunity, but it is not a "get rich quick" scheme. It is a strategic investment that rewards patience and diligence.',
          'By choosing the right asset for your goals (plot or villa) and, most importantly, by meticulously completing your due diligence (HMDA, RERA, and the AFA NOC), you mitigate your risk entirely. You transform from a speculator into a confident investor, ready to capitalize on what is verifiably one of the best real estate opportunities in India today.',
        ],
      },
      references: [
        '[1] MagicBricks. (Oct 2025). "Plots for Sale in Dundigal, Hyderabad." [10] "NOC Procedure for Civil Aerodromes" (IAF Policy Document ASI PART III/ATS/02/2006). [12] Housing.com. (Oct 2025). "New Residential Projects in Dundigal, Hyderabad." [13] Address Advisors. (Oct 2025). "Rental Yield in Hyderabad 2025."',
      ],
    },
  },
  {
    id: 7,
    slug: 'best-real-estate-developers-in-hyderabad',
    name: 'How to Choose the Best Real Estate Developers in Hyderabad for Your Dream Home',
    date: '30 November, 2026',
    timeReq: '6 min Read',
    coverImage: 'assets/images/villa-elevation-2.jpg',
    seo: {
      title: 'Best Real Estate Developers in Hyderabad | SKD',
      description:
        'Discover how to choose the best real estate developers in Hyderabad. Explore premium villas, gated communities and luxury homes with SKD.',
      keywords: 'Real Estate Developers in Hyderabad',
      schemas: [
        {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: 'How to Choose the Best Real Estate Developers in Hyderabad for Your Dream Home',
          description:
            'Discover how to choose reliable real estate developers in Hyderabad and explore premium villas, gated communities and luxury residential projects.',
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': 'https://www.karthikeya.net/best-real-estate-developers-in-hyderabad/',
          },
          author: {
            '@type': 'Organization',
            name: 'Sri Karthikeya Developers',
            url: 'https://www.karthikeya.net/',
          },
          publisher: {
            '@type': 'Organization',
            name: 'Sri Karthikeya Developers',
            url: 'https://www.karthikeya.net/',
          },
          articleSection: 'Real Estate',
          keywords: [
            'Real Estate Developers in Hyderabad',
            'Premium Villas in Hyderabad',
            'Premium Residential Projects',
            'Gated Community Villas',
            'Luxury Homes in Hyderabad',
          ],
          inLanguage: 'en',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'How do I choose the best real estate developers in Hyderabad?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: "Check the developer's experience, previous projects, customer reviews, construction quality, legal approvals and project location before making a decision.",
              },
            },
            {
              '@type': 'Question',
              name: 'What should I look for when buying premium villas in Hyderabad?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Look for spacious layouts, construction quality, location connectivity, modern amenities, security and proper legal documentation.',
              },
            },
            {
              '@type': 'Question',
              name: 'Are gated community villas a good choice for families?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes. Gated community villas can offer organised residential spaces, shared amenities, security arrangements and a comfortable environment for families.',
              },
            },
            {
              '@type': 'Question',
              name: 'Why choose Sri Karthikeya Developers?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Sri Karthikeya Developers offers residential opportunities such as Rock Palms, featuring 75 villas, four parks and more than 20 amenities across a 5-acre development.',
              },
            },
            {
              '@type': 'Question',
              name: 'What documents should I verify before purchasing a villa?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Check land ownership documents, applicable approvals, RERA registration where applicable, sale agreements and other relevant legal documents with professional guidance.',
              },
            },
          ],
        },
      ],
    },
    article: {
      introduction: [
        'Buying a dream home is one of the most important decisions in life. With Hyderabad growing rapidly as a residential and commercial destination, many people are looking for quality homes that offer comfort, convenience, security and long-term value. However, choosing the right property is not just about location or price. It is equally important to select reliable <a href="about.html">Real Estate Developers in Hyderabad</a> who understand your expectations and deliver quality projects.',
        'Whether you are planning to purchase a villa for your family or invest in a premium residential property, choosing the right developer can make your home-buying journey easier. Here are some important factors to consider before selecting a real estate developer in Hyderabad.',
      ],
      parts: [
        {
          label: "1. Check the Developer's Experience and Reputation",
          aboveParas: [
            "The first step in choosing a reliable real estate developer is understanding their experience and reputation in the market. A developer's previous projects can help you evaluate their construction quality, planning standards and commitment to customers.",
          ],
          listParas: [
            {
              para: 'Before making a decision, consider checking:',
              type: 'bullet',
              list: [
                'Previous residential and villa projects.',
                'Customer reviews and feedback.',
                'Construction quality and finishing.',
                'Project completion history.',
                'Transparency in communication.',
              ],
            },
          ],
          belowParas: [
            "Established Real Estate Developers in Hyderabad focus on delivering properties that meet customer expectations while maintaining professional standards. Researching the developer's background helps you make a more confident decision.",
          ],
        },
        {
          label: '2. Explore Premium Villas and Residential Projects',
          aboveParas: [
            'The type of property you choose should match your lifestyle, family requirements and future plans. Hyderabad offers different residential options, including independent houses, apartments, villas and gated community developments.',
            'If you prefer privacy, spacious interiors and a comfortable lifestyle, exploring Premium Villas in Hyderabad can be a suitable choice.',
          ],
          listParas: [
            {
              para: 'When comparing Premium Residential Projects, consider the following features:',
              type: 'bullet',
              list: [
                'Spacious layouts and practical floor plans.',
                'Quality construction materials.',
                'Proper ventilation and natural lighting.',
                'Green spaces and landscaped areas.',
                'Convenient access to schools, hospitals and shopping centres.',
                'Modern amenities for everyday comfort.',
              ],
            },
          ],
          belowParas: [
            'A well-planned residential project should offer more than just a house. It should provide an environment where families can enjoy a comfortable and convenient lifestyle.',
          ],
        },
        {
          label: '3. Look for Location, Amenities and Gated Community Facilities',
          aboveParas: [
            'Location plays an important role when purchasing a home. A property in a developing area with good road connectivity and access to essential facilities can offer better convenience for everyday living.',
            'Many homebuyers prefer Gated Community Villas because they provide a planned residential environment with shared facilities and organised spaces.',
          ],
          listParas: [
            {
              para: 'Before finalising a property, check:',
              type: 'bullet',
              list: [
                'Connectivity to major roads and highways.',
                'Availability of schools and healthcare facilities.',
                'Nearby shopping and entertainment options.',
                'Security arrangements and community management.',
                'Parks, walking areas and recreational spaces.',
              ],
            },
          ],
          belowParas: [
            'A gated community with thoughtfully planned amenities can make everyday life more comfortable for families. Always visit the property location to understand the surroundings and check whether it suits your lifestyle.',
          ],
        },
        {
          label: '4. Verify Legal Approvals, Construction Quality and Future Value',
          aboveParas: [
            'Apart from design and amenities, legal verification and construction standards are essential when purchasing a property. Never make a decision based only on brochures or promotional offers.',
            'Check important documents such as land ownership records, applicable layout and building approvals, RERA registration where applicable, and the agreement terms. You can also consult a qualified legal professional before signing any property-related documents.',
            'Construction quality is another important factor. Look at the materials used, structural planning, finishing and overall project maintenance.',
            "If you are considering Luxury Homes in Hyderabad, evaluate both present-day comfort and long-term usability. A property that combines a suitable location, quality construction and proper documentation can be a better choice for your family's future.",
          ],
        },
        {
          label: 'Why Choose Sri Karthikeya Developers for Your Dream Home?',
          aboveParas: [
            'Choosing the right developer is an important step towards owning a home that matches your expectations. <a href="index.html">Sri Karthikeya Developers</a> focuses on creating residential spaces that bring together thoughtful planning, modern amenities and comfortable living environments.',
            "For homebuyers exploring Premium Villas in Hyderabad, the developer's Rock Palms project in Dundigal, Gandimaisamma, offers a residential community spread across 5 acres with 75 villas, four parks and more than 20 amenities.",
            'The project is designed for people looking for a planned community environment with space for family living and everyday convenience.',
            'Whether you are exploring Premium Residential Projects, Gated Community Villas or Luxury Homes in Hyderabad, take time to understand the project details, location, amenities and documentation before making your decision.',
          ],
        },
      ],
      conclusion: {
        label: 'Make the Right Choice for Your Dream Home',
        paras: [
          "Finding the right home requires careful research, proper planning and choosing a developer you can trust. By checking the developer's reputation, exploring residential options, evaluating location advantages and verifying legal documents, you can make a more informed property decision.",
          'Sri Karthikeya Developers aims to help homebuyers explore residential opportunities that match their lifestyle and expectations. Take the next step towards finding your dream home with a project that offers thoughtful planning and comfortable living.',
        ],
      },
      faqs: {
        heading: 'Frequently Asked Questions About Real Estate Developers in Hyderabad',
        items: [
          {
            question: '1. How do I choose the best real estate developers in Hyderabad?',
            answer:
              "Check the developer's experience, previous projects, customer reviews, construction quality, legal approvals and project location before making a decision.",
          },
          {
            question: '2. What should I look for when buying premium villas in Hyderabad?',
            answer:
              'Look for spacious layouts, construction quality, location connectivity, modern amenities, security and proper legal documentation.',
          },
          {
            question: '3. Are gated community villas a good choice for families?',
            answer:
              'Yes. Gated community villas can offer organised residential spaces, shared amenities, security arrangements and a comfortable environment for families.',
          },
          {
            question: '4. Why choose Sri Karthikeya Developers?',
            answer:
              '<strong>Sri Karthikeya Developers</strong> offers residential opportunities such as Rock Palms, featuring 75 villas, four parks and more than 20 amenities across a 5-acre development.',
          },
          {
            question: '5. What documents should I verify before purchasing a villa?',
            answer:
              'Check land ownership documents, applicable approvals, RERA registration where applicable, sale agreements and other relevant legal documents with professional guidance.',
          },
        ],
      },
      contactCta: {
        heading: 'Contact Us Today!',
        body: 'Looking for well-planned Premium Villas in Hyderabad? Get in touch with Sri Karthikeya Developers to learn more about Rock Palms, project features, available villa options and site visits. Connect with our team today and take the first step towards your dream home.',
      },
    },
  },
  {
    id: 8,
    slug: 'premium-residential-property-developers-hyderabad',
    name: 'How to Choose the Best Premium Residential Property Developers in Hyderabad',
    date: '07 December, 2026',
    timeReq: '6 min Read',
    coverImage: 'assets/images/twilight-villas.jpg',
    seo: {
      title: 'Premium Residential Property Developers in Hyderabad',
      description:
        'Choose trusted premium residential property developers in Hyderabad. Explore quality construction, luxury villas, and customer-focused real estate.',
      keywords: 'Premium Residential Property Developers',
      schemas: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: 'How to Choose the Best Premium Residential Property Developers in Hyderabad',
          description:
            'Learn how to choose premium residential property developers in Hyderabad by evaluating reputation, luxury villas, construction quality, location and customer service.',
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': 'https://www.karthikeya.net/premium-residential-property-developers-hyderabad',
          },
          author: {
            '@type': 'Organization',
            name: 'Sri Karthikeya Developers',
          },
          publisher: {
            '@type': 'Organization',
            name: 'Sri Karthikeya Developers',
            url: 'https://www.karthikeya.net/',
          },
          articleSection: 'Real Estate',
          keywords: [
            'Trusted Real Estate Developers',
            'Luxury Villa Developers',
            'Premium Residential Property Developers',
            'Quality Construction Developers',
            'Customer-Focused Real Estate Company',
          ],
          inLanguage: 'en',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'How do I choose the best premium residential property developers in Hyderabad?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: "Check the developer's reputation, previous projects, construction quality, legal approvals, location, amenities and customer reviews before selecting a premium residential property developer in Hyderabad.",
              },
            },
            {
              '@type': 'Question',
              name: 'What should I check before buying a luxury villa in Hyderabad?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: "Check the villa's location, construction materials, layout, ventilation, amenities, connectivity, RERA registration where applicable and legal documentation before purchasing.",
              },
            },
            {
              '@type': 'Question',
              name: 'Why is construction quality important when choosing a real estate developer?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Good construction quality supports structural durability, safety, comfort and long-term property value. Buyers should review construction specifications and materials before making a decision.',
              },
            },
            {
              '@type': 'Question',
              name: 'Why consider Sri Karthikeya Developers for premium residential properties?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Sri Karthikeya Developers focuses on residential development, quality construction, customer satisfaction and comfortable living. Its Rock Palms Abound Serenity project offers 75 villas, 4 parks and more than 20 amenities.',
              },
            },
          ],
        },
      ],
    },
    article: {
      introduction: [
        "Hyderabad has become one of India's fastest-growing real estate destinations, attracting homebuyers and investors looking for quality residential properties. With several residential projects and villa communities available, choosing the right developer is an important decision. A home is more than just a property; it is a long-term investment that offers comfort, security, and a better lifestyle.",
        'When searching for Premium Residential Property Developers in Hyderabad, buyers should consider several factors, including construction quality, project location, developer reputation, legal approvals, and customer support. Selecting the right developer helps ensure a smooth buying experience and long-term property value.',
        '<a href="index.html">Sri Karthikeya Developers</a> understands the importance of quality living and aims to create residential spaces that combine thoughtful planning, modern amenities, and comfortable lifestyles.',
      ],
      parts: [
        {
          label: '1. Check The Reputation Of Trusted Real Estate Developers',
          aboveParas: [
            "The first step in selecting a residential property developer is understanding their reputation and experience. <strong>Trusted Real Estate Developers</strong> maintain transparency throughout the buying process and focus on delivering projects that meet homebuyers' expectations.",
          ],
          listParas: [
            {
              para: 'Before making a decision, consider the following:',
              type: 'bullet',
              list: [
                "Check the developer's experience in the real estate industry.",
                'Review completed and ongoing residential projects.',
                'Look for genuine customer feedback and testimonials.',
                'Verify project approvals and RERA registration, where applicable.',
                "Understand the developer's commitment to quality and timely delivery.",
              ],
            },
          ],
          belowParas: [
            'A developer with a transparent approach gives buyers greater confidence in their investment. <strong>Sri Karthikeya Developers</strong> focuses on building trust through planned residential developments and a commitment to customer satisfaction.',
          ],
        },
        {
          label: '2. Look For Experienced Luxury Villa Developers',
          aboveParas: [
            'Luxury villas are becoming increasingly popular among homebuyers in Hyderabad because they offer privacy, spacious living areas, and a comfortable residential environment. However, not every villa project provides the same level of planning and quality.',
            'Choosing experienced <strong>Luxury Villa Developers</strong> helps buyers find properties that match their lifestyle and future requirements.',
          ],
          listParas: [
            {
              para: 'Before selecting a villa project, evaluate:',
              type: 'bullet',
              list: [
                '<strong>Location:</strong> Choose a property with convenient access to schools, hospitals, shopping centres, and major roads.',
                '<strong>Design:</strong> Check the layout, ventilation, natural lighting, and space utilization.',
                '<strong>Amenities:</strong> Look for landscaped spaces, parks, security, and other lifestyle facilities.',
                '<strong>Connectivity:</strong> Consider access to important employment and commercial areas.',
                "<strong>Future Value:</strong> Evaluate the area's development potential and infrastructure growth.",
              ],
            },
          ],
          belowParas: [
            'A well-planned villa community should provide more than attractive architecture. It should create a comfortable environment where families can enjoy privacy, convenience, and community living.',
          ],
        },
        {
          label: '3. Evaluate Construction Standards And Quality',
          aboveParas: [
            'Construction quality is one of the most important factors when purchasing a premium residential property. Even a beautifully designed home may not offer long-term value if the construction materials and building standards are poor.',
            '<strong>Quality Construction Developers</strong> prioritize durable materials, proper construction methods, and attention to detail at every stage of development.',
          ],
          listParas: [
            {
              para: 'Here are some important things buyers should inspect:',
              type: 'bullet',
              list: [
                'Quality of construction materials.',
                'Structural design and building standards.',
                'Electrical and plumbing installations.',
                'Flooring, fittings, and finishing quality.',
                'Water supply and drainage facilities.',
                'Overall project planning and maintenance arrangements.',
              ],
            },
          ],
          belowParas: [
            'Homebuyers should also request project specifications and understand what is included in the property price. Comparing these details across different projects helps buyers make an informed decision.',
            "At <strong>Sri Karthikeya Developers</strong>, quality-focused planning and residential development are important considerations in creating homes that meet modern homebuyers' expectations.",
          ],
        },
        {
          label: '4. Choose A Customer-Focused Real Estate Company',
          aboveParas: [
            'Buying a home involves several stages, from selecting a property and understanding documentation to completing the purchase. A developer who offers proper guidance throughout this process can make the experience easier for buyers.',
            'A <a href="contact-us.html">Customer-Focused Real Estate Company</a> values transparency, communication, and long-term customer relationships.',
          ],
          listParas: [
            {
              para: 'Look for a developer that provides:',
              type: 'bullet',
              list: [
                'Clear information about pricing and payment schedules.',
                'Guidance regarding property documentation.',
                'Transparent communication about project progress.',
                'Assistance with site visits and property details.',
                'Support in understanding project features and amenities.',
              ],
            },
          ],
          belowParas: [
            'Buyers should never hesitate to ask questions about ownership documents, approvals, maintenance charges, and possession timelines before making a financial commitment.',
            'Sri Karthikeya Developers aims to make the property-buying journey more convenient by focusing on customer requirements, clear communication, and quality residential development.',
          ],
        },
        {
          label: '5. Compare Location, Amenities, And Long-Term Property Value',
          aboveParas: [
            'Location plays a major role in determining the convenience and future potential of a residential property. Hyderabad has several developing residential destinations, including Dundigal, Bachupally, Mallampet, and Pragathi Nagar.',
            'When comparing properties, buyers should consider road connectivity, nearby educational institutions, healthcare facilities, employment hubs, and essential services.',
            'For example, Sri Karthikeya Developers presents its <a href="ongoing-projects.html">Rock Palms Abound Serenity</a> project as a residential community spread across 5 acres, featuring 75 villas, 4 parks, and more than 20 amenities. Its location near ORR Exit 5 offers connectivity to important parts of Hyderabad.',
            "Before finalizing a property, visit the project location, explore the surroundings, and compare the available facilities with your family's requirements.",
            'You can also explore the <a href="index.html">Sri Karthikeya Developers Website</a> to learn more about its residential development approach.',
          ],
        },
        {
          label: 'Why Choose Sri Karthikeya Developers For Your Dream Home?',
          aboveParas: [
            'Finding the right residential developer requires careful research and comparison. Sri Karthikeya Developers focuses on trust, transparency, quality construction, and customer satisfaction to create residential spaces for modern families.',
            'The company emphasizes thoughtful planning, comfortable living environments, and lifestyle-oriented amenities. Its Rock Palms Abound Serenity project brings together residential convenience and nature-inspired surroundings.',
            "Whether you are searching for a premium villa or exploring residential investment opportunities, understanding the developer's approach and project features can help you make a confident decision.",
            'Homebuyers can also visit the <a href="https://www.karthikeya.net/faq" target="_blank" rel="noopener noreferrer">Frequently Asked Questions Page</a> to understand more about the company and its residential offerings.',
          ],
        },
      ],
      conclusion: {
        label: 'Conclusion: Make The Right Choice For Your Future Home',
        paras: [
          'Choosing the right Premium Residential Property Developers in Hyderabad requires attention to reputation, construction quality, location, amenities, legal documentation, and customer support. A reliable developer should offer more than just a residential property; it should provide a comfortable living environment and a transparent buying experience.',
          'Sri Karthikeya Developers aims to bring these qualities together through its residential developments and customer-focused approach. Take the time to explore the project, understand its features, and make an informed decision before investing.',
        ],
      },
      faqs: {
        heading: 'Frequently Asked Questions (FAQs)',
        items: [
          {
            question: '1. How Do I Choose The Best Premium Residential Property Developers In Hyderabad?',
            answer:
              'Choose developers based on their reputation, previous projects, construction quality, legal approvals, location, amenities, and customer reviews.',
          },
          {
            question: '2. What Should I Check Before Buying A Luxury Villa In Hyderabad?',
            answer:
              "Check the villa's location, construction materials, floor plan, ventilation, amenities, connectivity, RERA registration, and legal documents before purchasing.",
          },
          {
            question: '3. Why Is Construction Quality Important When Choosing A Real Estate Developer?',
            answer:
              'Quality construction ensures durability, safety, comfort, and long-term property value. Always review the construction specifications before investing.',
          },
          {
            question: '4. Why Consider Sri Karthikeya Developers For Premium Residential Properties?',
            answer:
              '<strong>Sri Karthikeya Developers</strong> focuses on quality residential development and customer satisfaction. Its Rock Palms Abound Serenity project features 75 villas, 4 parks, and more than 20 amenities.',
          },
        ],
      },
      contactCta: {
        heading: 'Contact Us Today!',
        body: 'Are you planning to own a premium villa in Hyderabad? Connect with Sri Karthikeya Developers to learn more about Rock Palms Abound Serenity, explore project details, and arrange a site visit.',
        bullets: [
          '<strong>Website:</strong> <a href="https://www.karthikeya.net/">https://www.karthikeya.net/</a>',
          '<strong>Phone:</strong> <a href="tel:+919526456789">+91 952 645 6789</a>',
          '<strong>Email:</strong> <a href="mailto:sales@karthikeya.net">sales@karthikeya.net</a>',
          '<strong>Contact Page:</strong> <a href="contact-us.html">Get In Touch With Sri Karthikeya Developers</a>',
        ],
      },
    },
  },
];

const blogsDirectoryView = document.getElementById('blogs-directory-view');
const blogArticleView = document.getElementById('blog-article-view');

if (blogsDirectoryView && blogArticleView) {
  const blogsGridEl = document.getElementById('blogs-cards-grid');
  const topPaginationEl = document.getElementById('blogs-page-tabs');
  const bottomPaginationEl = document.getElementById('blogs-bottom-pagination');
  const BLOG_PAGINATION_THRESHOLD = 10;
  const BLOGS_PER_PAGE = 9;

  const escBlogText = (str = '') =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');

  const sanitizeCmsHtml = (raw = '') =>
    String(raw || '')
      .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|style|link|meta|base)[^>]*\/?>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html):[^"']*\2/gi, '$1="#"');

  const normalizeCmsBlog = (item) => {
    const slug = item.slug || '';
    const title = item.title || item.name || 'Untitled Article';
    const date = item.displayDate || item.date || item.publishDate || '';
    const timeReq = item.readTime || item.timeReq || '5 min Read';
    const coverImage = item.coverImage || 'assets/images/twilight-villas.jpg';
    const coverImageAlt = item.coverImageAlt || title;

    const schemas = [];
    const canonical = `https://www.karthikeya.net/blogs?slug=${encodeURIComponent(slug)}`;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: title,
      description: item.metaDescription || item.subtitle || '',
      image: coverImage.startsWith('http') ? coverImage : `https://www.karthikeya.net/${coverImage.replace(/^\/+/, '')}`,
      datePublished: item.publishDate || '',
      dateModified: (item.updatedAt || item.publishDate || '').slice(0, 10),
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      author: { '@type': 'Organization', name: item.authorName || 'Sri Karthikeya Developers', url: 'https://www.karthikeya.net/' },
      publisher: { '@type': 'Organization', name: 'Sri Karthikeya Developers', url: 'https://www.karthikeya.net/' },
      articleSection: item.category || 'Real Estate',
      keywords: Array.isArray(item.keywords) ? item.keywords : [],
      inLanguage: 'en-IN',
    });

    if (Array.isArray(item.faqs) && item.faqs.length) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: item.faqs
          .filter((f) => f && f.question)
          .map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer || '' },
          })),
      });
    }

    return {
      isCmsFormat: true,
      id: item.id,
      slug,
      name: title,
      category: item.category || 'Real Estate Insights',
      publishDate: item.publishDate || '',
      date,
      timeReq,
      coverImage,
      coverImageAlt,
      coverImageCaption: item.coverImageCaption || '',
      introHtml: item.introHtml || '',
      sections: Array.isArray(item.sections) ? item.sections : [],
      conclusionHeading: item.conclusionHeading || 'Conclusion',
      conclusionHtml: item.conclusionHtml || '',
      includeContactCta: Boolean(item.includeContactCta),
      contactCta: item.contactCta || null,
      faqsHeading: item.faqsHeading || 'Frequently Asked Questions',
      faqs: Array.isArray(item.faqs) ? item.faqs : [],
      references: Array.isArray(item.references) ? item.references : [],
      seo: {
        title: item.metaTitle || `${title} | Sri Karthikeya Developers`,
        description: item.metaDescription || item.subtitle || '',
        schemas,
      },
      status: item.status || 'published',
    };
  };

  let activeBlogsData = [...SKD_BLOGS_DATA].reverse();

  const setupBlogPagination = () => {
    const blogCards = Array.from(blogsDirectoryView.querySelectorAll('.blog-card'));
    if (blogCards.length < BLOG_PAGINATION_THRESHOLD) {
      blogCards.forEach((card) => card.classList.remove('is-hidden-page'));
      if (topPaginationEl) {
        topPaginationEl.classList.add('is-hidden');
        topPaginationEl.hidden = true;
      }
      if (bottomPaginationEl) {
        bottomPaginationEl.classList.add('is-hidden');
        bottomPaginationEl.hidden = true;
      }
      return;
    }

    const totalPages = Math.ceil(blogCards.length / BLOGS_PER_PAGE);
    let currentBlogPage = 1;

    const buildPaginationButtons = (includeViewAll) => {
      const btns = [
        `<button type="button" class="floorplan-size-btn" data-blog-page="prev" disabled>Prev</button>`,
      ];
      for (let p = 1; p <= totalPages; p += 1) {
        btns.push(
          `<button type="button" class="floorplan-size-btn${p === 1 ? ' is-active' : ''}" data-blog-page="${p}">${p}</button>`
        );
      }
      btns.push(`<button type="button" class="floorplan-size-btn" data-blog-page="next">Next</button>`);
      if (includeViewAll) {
        btns.push(
          `<button type="button" class="floorplan-size-btn" data-blog-page="all">View All (${blogCards.length})</button>`
        );
      }
      return btns.join('');
    };

    if (topPaginationEl) {
      topPaginationEl.innerHTML = buildPaginationButtons(true);
      topPaginationEl.classList.remove('is-hidden');
      topPaginationEl.hidden = false;
    }
    if (bottomPaginationEl) {
      bottomPaginationEl.innerHTML = buildPaginationButtons(false);
      bottomPaginationEl.classList.remove('is-hidden');
      bottomPaginationEl.hidden = false;
    }

    const pageBtns = Array.from(blogsDirectoryView.querySelectorAll('[data-blog-page]'));

    const setBlogPage = (targetPage) => {
      if (targetPage === 'prev') {
        currentBlogPage = Math.max(1, (Number(currentBlogPage) || 1) - 1);
      } else if (targetPage === 'next') {
        currentBlogPage = Math.min(totalPages, (Number(currentBlogPage) || 1) + 1);
      } else if (targetPage === 'all') {
        currentBlogPage = 'all';
      } else {
        currentBlogPage = Number(targetPage) || 1;
      }

      blogCards.forEach((card, idx) => {
        if (currentBlogPage === 'all') {
          card.classList.remove('is-hidden-page');
        } else {
          const start = (currentBlogPage - 1) * BLOGS_PER_PAGE;
          const visible = idx >= start && idx < start + BLOGS_PER_PAGE;
          card.classList.toggle('is-hidden-page', !visible);
        }
      });

      pageBtns.forEach((btn) => {
        const val = btn.getAttribute('data-blog-page');
        if (val === 'prev') {
          btn.disabled = currentBlogPage === 1 || currentBlogPage === 'all';
        } else if (val === 'next') {
          btn.disabled = currentBlogPage === totalPages || currentBlogPage === 'all';
        } else if (val === 'all') {
          btn.classList.toggle('is-active', currentBlogPage === 'all');
        } else {
          const num = Number(val);
          btn.classList.toggle('is-active', currentBlogPage === num);
        }
      });
    };

    pageBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setBlogPage(btn.getAttribute('data-blog-page'));
      });
    });

    setBlogPage(1);
  };

  const renderDirectoryCardsFromData = (blogs) => {
    if (!blogsGridEl || !blogs.length) return;
    blogsGridEl.innerHTML = blogs
      .map((blog, idx) => {
        const slug = escBlogText(blog.slug);
        const title = escBlogText(blog.name);
        const alt = escBlogText(blog.coverImageAlt || blog.name);
        const img = escBlogText(blog.coverImage);
        const isoDate = escBlogText(blog.publishDate || '');
        const displayDate = escBlogText(blog.date);
        const timeReq = escBlogText(blog.timeReq);
        const priorityAttr = idx < 3 ? 'fetchpriority="high"' : 'loading="lazy"';
        return `
          <article class="blog-card" data-blog-index="${idx}" data-blog-slug="${slug}">
            <a href="?slug=${slug}" class="blog-card__media" data-open-blog="${slug}">
              <img src="${img}" alt="${alt}" width="1600" height="1066" ${priorityAttr} decoding="async">
            </a>
            <div class="blog-card__body">
              <div class="blog-card__meta">
                <time datetime="${isoDate}">${displayDate}</time>
                <span>${timeReq}</span>
              </div>
              <h2 class="blog-card__title">
                <a href="?slug=${slug}" data-open-blog="${slug}">${title}</a>
              </h2>
              <div class="blog-card__footer">
                <a href="?slug=${slug}" class="btn btn--outline-red btn--pill" data-open-blog="${slug}">Read More</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
    setupBlogPagination();
  };

  setupBlogPagination();

  const renderBlogArticle = (slug, pushHistory = true) => {
    const blog = activeBlogsData.find((b) => b.slug === slug);
    if (!blog) {
      blogsDirectoryView.classList.remove('is-hidden');
      blogArticleView.classList.add('is-hidden');
      return;
    }

    document.getElementById('blog-article-kicker-text').textContent = blog.category || blog.name;
    document.getElementById('blog-article-title').textContent = blog.name;
    document.getElementById('blog-breadcrumb-current').textContent =
      blog.name.length > 42 ? `${blog.name.slice(0, 42)}...` : blog.name;
    document.getElementById('blog-article-date').textContent = blog.date;
    document.getElementById('blog-article-time').textContent = blog.timeReq;

    const coverEl = document.getElementById('blog-article-cover');
    if (coverEl) {
      coverEl.src = blog.coverImage;
      coverEl.alt = blog.coverImageAlt || blog.name;
    }

    const proseEl = document.getElementById('blog-article-prose');
    if (proseEl) {
      const htmlParts = [];

      if (blog.isCmsFormat) {
        if (blog.introHtml) htmlParts.push(sanitizeCmsHtml(blog.introHtml));
        blog.sections.forEach((sec) => {
          if (sec.heading) htmlParts.push(`<h2>${escBlogText(sec.heading)}</h2>`);
          if (sec.bodyHtml) htmlParts.push(sanitizeCmsHtml(sec.bodyHtml));
        });
        if (blog.conclusionHtml) {
          htmlParts.push(`<h2>${escBlogText(blog.conclusionHeading || 'Conclusion')}</h2>`);
          htmlParts.push(sanitizeCmsHtml(blog.conclusionHtml));
        }
        if (blog.faqs.length) {
          const faqItemsHtml = blog.faqs
            .map(
              (faq) => `
                <div class="blog-faq-item">
                  <h3>${escBlogText(faq.question)}</h3>
                  <p>${escBlogText(faq.answer)}</p>
                </div>`
            )
            .join('');
          htmlParts.push(
            `<section class="blog-faq-section" aria-label="Frequently Asked Questions"><h2>${escBlogText(blog.faqsHeading || 'Frequently Asked Questions')}</h2><div class="blog-faq-list">${faqItemsHtml}</div></section>`
          );
        }
        if (blog.includeContactCta && blog.contactCta) {
          const bulletsHtml = blog.contactCta.bullets?.length
            ? `<ul>${blog.contactCta.bullets.map((b) => `<li>${escBlogText(b)}</li>`).join('')}</ul>`
            : '';
          htmlParts.push(
            `<div class="blog-contact-callout"><h2>${escBlogText(blog.contactCta.heading)}</h2><p>${escBlogText(blog.contactCta.body)}</p>${bulletsHtml}<div class="blog-contact-callout__actions"><a href="contact-us.html" class="btn btn--primary btn--pill">Contact Us</a><a href="tel:+919526456789" class="btn btn--outline-dark btn--pill">+91 952 645 6789</a></div></div>`
          );
        }
        if (blog.references.length) {
          htmlParts.push(
            `<div class="blog-references-box"><strong>References:</strong><br>${blog.references.map(escBlogText).join('<br>')}</div>`
          );
        }
      } else {
        blog.article.introduction?.forEach((p) => {
          htmlParts.push(`<p>${p}</p>`);
        });

        blog.article.parts?.forEach((part) => {
          htmlParts.push(`<h2>${part.label}</h2>`);
          part.aboveParas?.forEach((p) => htmlParts.push(`<p>${p}</p>`));
          part.listParas?.forEach((lp) => {
            if (lp.para) htmlParts.push(`<p>${lp.para}</p>`);
            if (lp.list?.length) {
              const tag = lp.type === 'numeric' ? 'ol' : 'ul';
              const items = lp.list.filter(Boolean).map((li) => `<li>${li}</li>`).join('');
              htmlParts.push(`<${tag}>${items}</${tag}>`);
            }
          });
          part.belowParas?.forEach((p) => htmlParts.push(`<p>${p}</p>`));
        });

        if (blog.article.conclusion) {
          htmlParts.push(`<h2>${blog.article.conclusion.label}</h2>`);
          blog.article.conclusion.paras?.forEach((p) => htmlParts.push(`<p>${p}</p>`));
        }

        if (blog.article.faqs?.items?.length) {
          const faqItemsHtml = blog.article.faqs.items
            .map(
              (faq) => `
                <div class="blog-faq-item">
                  <h3>${faq.question}</h3>
                  <p>${faq.answer}</p>
                </div>
              `
            )
            .join('');
          htmlParts.push(
            `<section class="blog-faq-section" aria-label="Frequently Asked Questions"><h2>${blog.article.faqs.heading}</h2><div class="blog-faq-list">${faqItemsHtml}</div></section>`
          );
        }

        if (blog.article.contactCta) {
          const bulletsHtml = blog.article.contactCta.bullets?.length
            ? `<ul>${blog.article.contactCta.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`
            : '';
          htmlParts.push(
            `<div class="blog-contact-callout"><h2>${blog.article.contactCta.heading}</h2><p>${blog.article.contactCta.body}</p>${bulletsHtml}<div class="blog-contact-callout__actions"><a href="contact-us.html" class="btn btn--primary btn--pill">Contact Us</a><a href="tel:+919526456789" class="btn btn--outline-dark btn--pill">+91 952 645 6789</a></div></div>`
          );
        }

        if (blog.article.references?.length) {
          htmlParts.push(
            `<div class="blog-references-box"><strong>References:</strong><br>${blog.article.references.join('<br>')}</div>`
          );
        }
      }

      proseEl.innerHTML = htmlParts.join('');
    }

    // Apply article-specific SEO meta tags & Article/FAQ JSON-LD schema when provided
    const metaDescEl = document.querySelector('meta[name="description"]');
    if (!document.documentElement.dataset.blogsDirTitle) {
      document.documentElement.dataset.blogsDirTitle = document.title;
      document.documentElement.dataset.blogsDirDesc = metaDescEl?.getAttribute('content') || '';
    }
    document.title = blog.seo?.title || `${blog.name} | Sri Karthikeya Developers`;
    if (metaDescEl && blog.seo?.description) {
      metaDescEl.setAttribute('content', blog.seo.description);
    }
    let dynamicSchemaEl = document.getElementById('blog-dynamic-schema');
    if (blog.seo?.schemas?.length) {
      if (!dynamicSchemaEl) {
        dynamicSchemaEl = document.createElement('script');
        dynamicSchemaEl.type = 'application/ld+json';
        dynamicSchemaEl.id = 'blog-dynamic-schema';
        document.head.appendChild(dynamicSchemaEl);
      }
      dynamicSchemaEl.textContent = JSON.stringify(
        blog.seo.schemas.length === 1 ? blog.seo.schemas[0] : blog.seo.schemas
      );
    } else if (dynamicSchemaEl) {
      dynamicSchemaEl.remove();
    }

    // Populate "Latest Posts" sidebar with the 2 most recent other posts
    const sidebarPostsEl = document.getElementById('blog-sidebar-posts');
    if (sidebarPostsEl) {
      const others = activeBlogsData.filter((b) => b.slug !== slug).slice(0, 2);
      sidebarPostsEl.innerHTML = others
        .map(
          (item) => `
          <a href="?slug=${escBlogText(item.slug)}" class="blog-sidebar-item" data-open-blog="${escBlogText(item.slug)}">
            <img src="${escBlogText(item.coverImage)}" alt="${escBlogText(item.coverImageAlt || item.name)}" loading="lazy">
            <h3 class="blog-sidebar-item__title">${escBlogText(item.name)}</h3>
            <div class="blog-sidebar-item__meta">
              <span>${escBlogText(item.date)}</span>
              <span>${escBlogText(item.timeReq)}</span>
            </div>
          </a>
        `
        )
        .join('');
    }

    blogsDirectoryView.classList.add('is-hidden');
    blogArticleView.classList.remove('is-hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (pushHistory) {
      const nextUrl = `${window.location.pathname}?slug=${encodeURIComponent(slug)}`;
      window.history.pushState({ blogSlug: slug }, '', nextUrl);
    }
  };

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-open-blog]');
    if (!trigger) return;
    event.preventDefault();
    const slug = trigger.getAttribute('data-open-blog');
    if (slug) renderBlogArticle(slug, true);
  });

  const backBtn = document.getElementById('blog-back-to-list');
  const breadcrumbRoot = document.getElementById('blog-breadcrumb-root');
  const closeReader = (event) => {
    if (event) event.preventDefault();
    blogArticleView.classList.add('is-hidden');
    blogsDirectoryView.classList.remove('is-hidden');
    if (document.documentElement.dataset.blogsDirTitle) {
      document.title = document.documentElement.dataset.blogsDirTitle;
      const metaDescEl = document.querySelector('meta[name="description"]');
      if (metaDescEl && document.documentElement.dataset.blogsDirDesc) {
        metaDescEl.setAttribute('content', document.documentElement.dataset.blogsDirDesc);
      }
    }
    document.getElementById('blog-dynamic-schema')?.remove();
    window.history.pushState({}, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (backBtn) backBtn.addEventListener('click', closeReader);
  if (breadcrumbRoot) breadcrumbRoot.addEventListener('click', closeReader);

  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const slugFromQuery = params.get('slug');
    if (slugFromQuery) {
      renderBlogArticle(slugFromQuery, false);
    } else {
      blogArticleView.classList.add('is-hidden');
      blogsDirectoryView.classList.remove('is-hidden');
    }
  });

  const openInitialSlugIfPresent = () => {
    const initialParams = new URLSearchParams(window.location.search);
    const initialSlug =
      initialParams.get('slug') ||
      activeBlogsData.find((b) => window.location.pathname.endsWith(b.slug))?.slug;
    if (initialSlug) {
      renderBlogArticle(initialSlug, false);
    }
  };

  // Load live data/blogs.json (published via SKD Blog Studio); fallback seamlessly to SKD_BLOGS_DATA
  fetch('data/blogs.json', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('No blogs.json'))))
    .then((json) => {
      if (!Array.isArray(json) || !json.length) {
        openInitialSlugIfPresent();
        return;
      }
      const published = json
        .filter((b) => (b.status || 'published') === 'published')
        .sort((a, b) => String(b.publishDate || '').localeCompare(String(a.publishDate || '')))
        .map(normalizeCmsBlog);
      if (published.length) {
        activeBlogsData = published;
        renderDirectoryCardsFromData(published);
      }
      openInitialSlugIfPresent();
    })
    .catch(() => {
      openInitialSlugIfPresent();
    });
}

/* ==========================================================================
   17. ONGOING PROJECTS: CLUBHOUSE & AMENITIES AERIAL MAP PINPOINTS (OPTION A) + SPLIT LIST (OPTION B)
   ========================================================================== */
const amenitiesViewSwitcher = document.getElementById('amenities-view-switcher');
const amenitiesOptionA = document.getElementById('amenities-option-a');
const amenitiesOptionB = document.getElementById('amenities-option-b');
const amenitiesHeaderCopy = document.getElementById('amenities-header-copy');
const amenitiesMapHeader = document.getElementById('amenities-map-header');
const aerialMapStage = document.getElementById('aerial-map-stage');

if (amenitiesViewSwitcher && amenitiesOptionA && amenitiesOptionB) {
  const viewBtns = Array.from(amenitiesViewSwitcher.querySelectorAll('[data-amenities-view]'));
  viewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetView = btn.getAttribute('data-amenities-view');
      const isOptionA = targetView === 'option-a';
      viewBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      amenitiesOptionA.classList.toggle('is-hidden', !isOptionA);
      amenitiesOptionA.hidden = !isOptionA;
      amenitiesOptionB.classList.toggle('is-hidden', isOptionA);
      amenitiesOptionB.hidden = isOptionA;
      if (amenitiesHeaderCopy) {
        amenitiesHeaderCopy.classList.toggle('is-hidden', !isOptionA);
        amenitiesHeaderCopy.hidden = !isOptionA;
      }
      if (amenitiesMapHeader) {
        amenitiesMapHeader.classList.toggle('is-option-b', !isOptionA);
      }
    });
  });
}

if (aerialMapStage) {
  const zonePanels = Array.from(aerialMapStage.querySelectorAll('[data-zone-panel]'));
  const zoneSwitchBtns = Array.from(aerialMapStage.querySelectorAll('[data-aerial-zone-switch]'));
  const aerialPins = Array.from(aerialMapStage.querySelectorAll('.aerial-pin'));

  // Make map pins keyboard & touch accessible for mobile tap-to-inspect
  aerialPins.forEach((pin, idx) => {
    if (!pin.hasAttribute('tabindex')) pin.setAttribute('tabindex', '0');
    if (!pin.hasAttribute('role')) pin.setAttribute('role', 'button');
    if (idx === 0 || idx === 9) pin.classList.add('is-active');

    const activatePin = (event) => {
      event.stopPropagation();
      const parentPanel = pin.closest('[data-zone-panel]');
      const siblingPins = parentPanel
        ? Array.from(parentPanel.querySelectorAll('.aerial-pin'))
        : aerialPins;
      siblingPins.forEach((p) => p.classList.toggle('is-active', p === pin));
    };

    pin.addEventListener('click', activatePin);
    pin.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activatePin(event);
      }
    });
  });

  zoneSwitchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetZone = btn.getAttribute('data-aerial-zone-switch');
      zoneSwitchBtns.forEach((b) => {
        const isMatch = b === btn;
        b.classList.toggle('is-active', isMatch);
        b.setAttribute('aria-pressed', String(isMatch));
      });
      zonePanels.forEach((panel) => {
        panel.classList.toggle('is-active', panel.getAttribute('data-zone-panel') === targetZone);
      });
    });
  });
}

/* ==========================================================================
   21. GET DIRECTIONS: OPEN WITH OR SHARE MODAL (WhatsApp, Google Maps, Apple Maps, Copy, Native Share)
   ========================================================================== */
const directionsLinks = Array.from(document.querySelectorAll('.directions-link'));

if (directionsLinks.length > 0) {
  const LOCATION_TITLE = 'Karthikeya Rock Palms — Dundigal Site & Sales Office';
  const LOCATION_ADDRESS = 'Sy.No 347/P, Dundigal, Gandimaisamma Mandal, Telangana 501401';
  const DEFAULT_MAPS_URL =
    'https://www.google.com/maps/search/?api=1&query=Karthikeya+Rock+Palms+Sy.No+347%2FP+Dundigal+Gandimaisamma+Mandal+Telangana+501401';
  const APPLE_MAPS_URL =
    'https://maps.apple.com/?q=' + encodeURIComponent('Karthikeya Rock Palms, ' + LOCATION_ADDRESS);

  let directionsModal = null;

  const ensureDirectionsModal = (mapsUrl) => {
    const shareText = `${LOCATION_TITLE}\n${LOCATION_ADDRESS}\nDirections: ${mapsUrl}`;
    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

    if (!directionsModal) {
      directionsModal = document.createElement('dialog');
      directionsModal.className = 'site-modal directions-modal';
      directionsModal.id = 'directions-share-modal';
      directionsModal.setAttribute('closedby', 'any');
      directionsModal.setAttribute('aria-labelledby', 'directions-modal-title');

      const hasNativeShare = typeof navigator.share === 'function';

      directionsModal.innerHTML = `
        <div class="site-modal__inner">
          <div class="site-modal__header">
            <div>
              <p class="eyebrow" style="margin-bottom: 0.25rem;">Dundigal Site &amp; Sales Office</p>
              <h2 class="visit-form-title" id="directions-modal-title">Open or Share Directions</h2>
            </div>
            <button type="button" class="modal-close-btn" data-directions-close aria-label="Close Open or Share Directions dialog">✕</button>
          </div>

          <div class="directions-address-box">
            <p class="directions-address-box__name">Karthikeya Rock Palms</p>
            <p class="directions-address-box__text">${LOCATION_ADDRESS}</p>
          </div>

          <div class="directions-action-list" role="group" aria-label="Choose how to open or share directions">
            <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer" class="directions-option directions-option--whatsapp" data-directions-whatsapp>
              <span class="directions-option__icon directions-option__icon--whatsapp" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
                </svg>
              </span>
              <span class="directions-option__content">
                <strong>Share on WhatsApp</strong>
                <span>Send location &amp; directions link to a chat</span>
              </span>
              <span class="directions-option__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            </a>

            <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="directions-option" data-directions-gmaps>
              <span class="directions-option__icon directions-option__icon--maps" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
              </span>
              <span class="directions-option__content">
                <strong>Open in Google Maps</strong>
                <span>Get turn-by-turn navigation</span>
              </span>
              <span class="directions-option__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            </a>

            <a href="${APPLE_MAPS_URL}" target="_blank" rel="noopener noreferrer" class="directions-option" data-directions-amaps>
              <span class="directions-option__icon directions-option__icon--apple" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>
                </svg>
              </span>
              <span class="directions-option__content">
                <strong>Open in Apple Maps</strong>
                <span>Best for iPhone, iPad &amp; Mac</span>
              </span>
              <span class="directions-option__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            </a>

            ${
              hasNativeShare
                ? `<button type="button" class="directions-option" data-directions-native-share>
              <span class="directions-option__icon directions-option__icon--share" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="18" cy="5" r="3"></circle>
                  <circle cx="6" cy="12" r="3"></circle>
                  <circle cx="18" cy="19" r="3"></circle>
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                  <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
                </svg>
              </span>
              <span class="directions-option__content">
                <strong>Share via Other Apps</strong>
                <span>Choose an app on your device</span>
              </span>
              <span class="directions-option__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            </button>`
                : ''
            }

            <button type="button" class="directions-option" data-directions-copy>
              <span class="directions-option__icon directions-option__icon--copy" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </span>
              <span class="directions-option__content">
                <strong data-directions-copy-label>Copy Location &amp; Link</strong>
                <span>Paste directly into WhatsApp or Messages</span>
              </span>
              <span class="directions-option__arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(directionsModal);

      // Close button & backdrop click
      directionsModal.querySelector('[data-directions-close]')?.addEventListener('click', () => {
        directionsModal.close();
      });

      directionsModal.addEventListener('click', (event) => {
        if (event.target === directionsModal) {
          directionsModal.close();
        }
      });

      // Native Web Share API
      directionsModal.querySelector('[data-directions-native-share]')?.addEventListener('click', async () => {
        const currentUrl = directionsModal.dataset.mapsUrl || DEFAULT_MAPS_URL;
        try {
          await navigator.share({
            title: LOCATION_TITLE,
            text: `${LOCATION_TITLE}\n${LOCATION_ADDRESS}`,
            url: currentUrl,
          });
          directionsModal.close();
        } catch {
          // User cancelled native share sheet; keep modal open cleanly
        }
      });

      // Copy Location & Link
      directionsModal.querySelector('[data-directions-copy]')?.addEventListener('click', async () => {
        const currentUrl = directionsModal.dataset.mapsUrl || DEFAULT_MAPS_URL;
        const textToCopy = `${LOCATION_TITLE}\n${LOCATION_ADDRESS}\n${currentUrl}`;
        const labelEl = directionsModal.querySelector('[data-directions-copy-label]');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(textToCopy);
          } else {
            const tempInput = document.createElement('textarea');
            tempInput.value = textToCopy;
            tempInput.setAttribute('readonly', '');
            tempInput.style.position = 'fixed';
            tempInput.style.opacity = '0';
            document.body.appendChild(tempInput);
            tempInput.select();
            document.execCommand('copy');
            document.body.removeChild(tempInput);
          }
          if (labelEl) {
            labelEl.textContent = 'Copied to Clipboard ✓';
            setTimeout(() => {
              labelEl.textContent = 'Copy Location & Link';
            }, 2200);
          }
        } catch {
          if (labelEl) {
            labelEl.textContent = 'Unable to Copy — Use WhatsApp or Maps';
          }
        }
      });
    }

    directionsModal.dataset.mapsUrl = mapsUrl;
    const waLink = directionsModal.querySelector('[data-directions-whatsapp]');
    const gmLink = directionsModal.querySelector('[data-directions-gmaps]');
    if (waLink) waLink.setAttribute('href', whatsappUrl);
    if (gmLink) gmLink.setAttribute('href', mapsUrl);

    return directionsModal;
  };

  directionsLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const mapsUrl = link.getAttribute('href') || DEFAULT_MAPS_URL;
      const modal = ensureDirectionsModal(mapsUrl);
      if (typeof modal.showModal === 'function') {
        if (!modal.open) modal.showModal();
      } else {
        window.open(mapsUrl, '_blank', 'noopener,noreferrer');
      }
    });
  });
}
