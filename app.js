(() => {
  'use strict';

  const DATA_URL = 'data/obras.json';
  const MOBILE_QUERY = window.matchMedia('(max-width: 767px)');

  const dom = {
    filterList: document.getElementById('filterList'),
    brandReset: document.getElementById('brandReset'),
    stage: document.getElementById('stage'),
    galleryTrack: document.getElementById('galleryTrack'),
    worksRail: document.getElementById('worksRail'),
    backToStartBtn: document.getElementById('backToStartBtn'),
    progressFill: document.getElementById('progressFill'),
    counterCurrent: document.getElementById('counterCurrent'),
    counterTotal: document.getElementById('counterTotal'),
    hudActiveCategory: document.getElementById('hudActiveCategory'),
    hudActiveTitle: document.getElementById('hudActiveTitle'),
    hudPrev: document.getElementById('hudPrev'),
    hudNext: document.getElementById('hudNext'),
    // Detail Overlay
    detailOverlay: document.getElementById('detailOverlay'),
    detailBackdrop: document.getElementById('detailBackdrop'),
    detailShell: document.getElementById('detailShell'),
    detailClose: document.getElementById('detailClose'),
    detailCounter: document.getElementById('detailCounter'),
    detailPrev: document.getElementById('detailPrev'),
    detailNext: document.getElementById('detailNext'),
    detailStageFigure: document.getElementById('detailStageFigure'),
    detailMainImg: document.getElementById('detailMainImg'),
    detailFrameCaption: document.getElementById('detailFrameCaption'),
    detailFrameIndex: document.getElementById('detailFrameIndex'),
    detailFilmstrip: document.getElementById('detailFilmstrip'),
    detailKicker: document.getElementById('detailKicker'),
    detailTitle: document.getElementById('detailTitle'),
    specYear: document.getElementById('specYear'),
    specCategory: document.getElementById('specCategory'),
    specDimensions: document.getElementById('specDimensions'),
    specCount: document.getElementById('specCount'),
    detailDescription: document.getElementById('detailDescription'),
    detailVideos: document.getElementById('detailVideos'),
  };

  const state = {
    allObras: [],
    filteredObras: [],
    activeCategory: 'Todos',
    isMobile: MOBILE_QUERY.matches,
    // Horizontal scroll physics
    targetX: 0,
    currentX: 0,
    maxScroll: 0,
    smoothVelocity: 0,
    lerpFactor: 0.085,
    rafId: null,
    // Drag state
    isDragging: false,
    dragStartX: 0,
    dragStartTarget: 0,
    dragMoved: false,
    // Active index tracking
    activeIndex: 0,
    displayedIndex: 1,
    // Detail overlay state
    overlayOpen: false,
    overlayIndex: 0,
    lastFocusedEl: null,
    // Cached card elements for physics loop
    cardEls: [],
    inertiaEls: [],
    revealObserver: null,
  };

  /* ------------------------------------------------------------------------
     HELPERS: FORMATTING, FEATURED IMAGE SELECTION & SPLIT-LINE REVEAL
     ------------------------------------------------------------------------ */

  const pad2 = (n) => String(n).padStart(2, '0');

  /**
   * Returns the featured exhibition frame (first gallery still when available,
   * falling back to the cover for video-only works).
   */
  function getFeaturedMedia(obra) {
    if (Array.isArray(obra.galeria) && obra.galeria.length > 0) {
      return obra.galeria[0];
    }
    return {
      ruta_imagen: obra.ruta_imagen,
      ancho: obra.ancho,
      alto: obra.alto,
    };
  }

  /**
   * Splits text into masked lines/chunks so each line emerges from beneath
   * overflow:hidden with 50ms stagger and cubic-bezier(0.16, 1, 0.3, 1).
   */
  function splitTextIntoMaskedLines(el, maxCharsPerLine = 38, startDelayIndex = 0) {
    if (!el) return 0;
    const explicitChildren = Array.from(el.children);
    let lines = [];

    if (explicitChildren.length > 0 && el.dataset.reveal === 'lines' && explicitChildren.every((c) => c.tagName === 'SPAN')) {
      lines = explicitChildren.map((c) => c.textContent.trim()).filter(Boolean);
    } else {
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      if (!text) return 0;
      const words = text.split(' ');
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length > maxCharsPerLine && current) {
          lines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) lines.push(current);
    }

    el.innerHTML = '';
    lines.forEach((lineText, idx) => {
      const mask = document.createElement('span');
      mask.className = 'reveal-mask reveal-mask--block';
      const inner = document.createElement('span');
      inner.className = 'reveal-line';
      inner.style.setProperty('--i', String(startDelayIndex + idx));
      inner.textContent = lineText;
      mask.appendChild(inner);
      el.appendChild(mask);
    });
    return lines.length;
  }

  function cleanEditorialText(text) {
    return (text || '')
      .replace(/\s+/g, ' ')
      .replace(/"\s*([^"]+?)\s*"(?=\S)/g, '"$1" ')
      .replace(/\.([A-ZÁÉÍÓÚÑ])/g, '. $1')
      .trim();
  }

  function truncateExcerpt(text, maxLen = 88) {
    const clean = cleanEditorialText(text);
    if (clean.length <= maxLen) return clean;
    // Prefer a natural sentence end (ignoring abbreviations like feat. / Ft. / Bs.)
    const sentenceMatches = clean.matchAll(/(?<!\b(?:feat|ft|bs|sr|dr))\.\s+/gi);
    for (const m of sentenceMatches) {
      const endPos = m.index + 1;
      if (endPos >= 32 && endPos <= maxLen) {
        return clean.slice(0, endPos);
      }
    }
    const cut = clean.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(' ');
    return `${cut.slice(0, lastSpace > 60 ? lastSpace : maxLen).replace(/[.,;:\-–]+$/, '')}…`;
  }

  /* ------------------------------------------------------------------------
     RENDERING: CATEGORY FILTERS & GALLERY WORKS
     ------------------------------------------------------------------------ */

  function renderFilters() {
    const counts = new Map();
    counts.set('Todos', state.allObras.length);
    for (const obra of state.allObras) {
      counts.set(obra.categoria, (counts.get(obra.categoria) || 0) + 1);
    }

    dom.filterList.innerHTML = '';
    for (const [cat, count] of counts.entries()) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-btn roll-trigger${cat === state.activeCategory ? ' is-active' : ''}`;
      btn.dataset.category = cat;
      btn.setAttribute('aria-pressed', String(cat === state.activeCategory));

      btn.innerHTML = `
        <span class="roll-wrap">
          <span class="roll-text">${cat}</span>
          <span class="roll-text roll-clone" aria-hidden="true">${cat}</span>
        </span>
        <span class="filter-count">${pad2(count)}</span>
      `;

      btn.addEventListener('click', () => setCategory(cat));
      li.appendChild(btn);
      dom.filterList.appendChild(li);
    }
  }

  function setCategory(category) {
    if (state.activeCategory === category) return;
    state.activeCategory = category;

    // Update active state on filter buttons
    dom.filterList.querySelectorAll('.filter-btn').forEach((btn) => {
      const active = btn.dataset.category === category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    state.filteredObras =
      category === 'Todos'
        ? [...state.allObras]
        : state.allObras.filter((o) => o.categoria === category);

    // Reset scroll position smoothly to beginning of gallery
    state.targetX = 0;
    state.currentX = 0;
    state.smoothVelocity = 0;
    if (state.isMobile) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    renderWorks();
  }

  function setupRevealObserver() {
    if (state.revealObserver) {
      state.revealObserver.disconnect();
    }

    state.revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            state.revealObserver.unobserve(entry.target);
          }
        }
      },
      {
        root: null,
        rootMargin: '0px 80px 0px 80px',
        threshold: 0.08,
      }
    );
  }

  function prepareIntroReveals() {
    const introEls = document.querySelectorAll('.intro-panel [data-reveal="lines"], .outro-panel [data-reveal="lines"]');
    let delayCursor = 0;
    introEls.forEach((el) => {
      if (el.dataset.splitDone) return;
      const isOutro = Boolean(el.closest('.outro-panel'));
      const maxChars = el.classList.contains('intro-display') ? 16 : 36;
      const count = splitTextIntoMaskedLines(el, maxChars, isOutro ? 0 : delayCursor);
      if (!isOutro) delayCursor += count;
      el.dataset.splitDone = '1';
      if (isOutro) {
        state.revealObserver.observe(el);
      } else {
        requestAnimationFrame(() => {
          setTimeout(() => el.classList.add('is-revealed'), 80);
        });
      }
    });
  }

  function renderWorks() {
    setupRevealObserver();
    prepareIntroReveals();

    dom.worksRail.innerHTML = '';
    const total = state.filteredObras.length;
    dom.counterTotal.textContent = pad2(total);

    state.cardEls = [];
    state.inertiaEls = [];

    state.filteredObras.forEach((obra, idx) => {
      const media = getFeaturedMedia(obra);
      const isContain = obra.fit === 'contain';
      const cropFocus = isContain ? '50% 50%' : (obra.crop_focus || '50% 50%');
      const parsedZoom = Number(obra.crop_zoom);
      const cropZoom = isContain ? 1 : (Number.isFinite(parsedZoom) && parsedZoom > 0 ? parsedZoom : 1);
      const figureClass = isContain ? 'work-figure is-contain' : 'work-figure';
      const figureStyle = isContain && obra.bg_color ? ` style="background-color: ${obra.bg_color};"` : '';
      const card = document.createElement('article');
      card.className = 'work-card';
      card.setAttribute('role', 'listitem');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', `${obra.titulo} (${obra.anio}) — ${obra.categoria}`);
      card.dataset.index = String(idx);

      const galCount = Array.isArray(obra.galeria) ? obra.galeria.length : 0;
      const badgeText = galCount > 1 ? `VER FICHA · ${galCount} FRAMES` : 'VER FICHA';

      card.innerHTML = `
        <div class="work-card-index-row">
          <span class="work-card-num">${pad2(idx + 1)}</span>
          <span class="work-card-cat">${obra.categoria}</span>
        </div>
        <div class="work-media-inertia">
          <figure class="${figureClass}"${figureStyle}>
            <img
              class="work-img"
              src="${media.ruta_imagen}"
              alt="${obra.titulo}"
              width="${media.ancho}"
              height="${media.alto}"
              style="--crop-focus: ${cropFocus}; --zoom: ${cropZoom};"
              loading="${idx < 5 ? 'eager' : 'lazy'}"
              decoding="async"
              draggable="false"
            />
            <span class="work-badge">${badgeText}</span>
          </figure>
        </div>
        <div class="work-meta">
          <div class="work-meta-head">
            <h2 class="work-title">${obra.titulo}</h2>
            <span class="work-year">${obra.anio}</span>
          </div>
          <p class="work-excerpt">${truncateExcerpt(obra.descripcion)}</p>
        </div>
      `;

      // Prepare split-line masked text reveals for title & excerpt
      const titleEl = card.querySelector('.work-title');
      const excerptEl = card.querySelector('.work-excerpt');
      const titleLines = splitTextIntoMaskedLines(titleEl, 20, 0);
      splitTextIntoMaskedLines(excerptEl, 38, titleLines);

      const metaEl = card.querySelector('.work-meta');
      state.revealObserver.observe(metaEl);

      // Open detail overlay on click (ignore if user just dragged horizontally)
      card.addEventListener('click', () => {
        if (state.dragMoved) return;
        openDetail(idx, card);
      });

      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDetail(idx, card);
        }
      });

      dom.worksRail.appendChild(card);
      state.cardEls.push(card);
      state.inertiaEls.push(card.querySelector('.work-media-inertia'));
    });

    updateBounds();
    updateActiveObra(0, true);
  }

  /* ------------------------------------------------------------------------
     ANIMATED VERTICAL COUNTER TRANSITION
     ------------------------------------------------------------------------ */

  function animateCounterTo(newNum, immediate = false) {
    const formatted = pad2(newNum);
    const currentEl = dom.counterCurrent.querySelector('.counter-digit.is-current');
    if (currentEl && currentEl.textContent === formatted) return;

    if (immediate || !currentEl) {
      dom.counterCurrent.innerHTML = `<span class="counter-digit is-current">${formatted}</span>`;
      state.displayedIndex = newNum;
      return;
    }

    const goingForward = newNum > state.displayedIndex;
    state.displayedIndex = newNum;

    // Clean up any stale exiting digits
    dom.counterCurrent.querySelectorAll('.counter-digit:not(.is-current)').forEach((el) => el.remove());

    const nextEl = document.createElement('span');
    nextEl.className = `counter-digit ${goingForward ? 'enter-from-bottom' : 'enter-from-top'}`;
    nextEl.textContent = formatted;
    dom.counterCurrent.appendChild(nextEl);

    // Force layout flush so CSS transition animates smoothly
    void nextEl.offsetWidth;

    currentEl.classList.remove('is-current');
    currentEl.classList.add(goingForward ? 'exit-to-top' : 'exit-to-bottom');

    nextEl.classList.remove('enter-from-bottom', 'enter-from-top');
    nextEl.classList.add('is-current');

    window.setTimeout(() => {
      if (currentEl.parentNode) currentEl.remove();
    }, 560);
  }

  function updateActiveObra(idx, immediate = false) {
    if (!state.filteredObras.length) return;
    const clamped = Math.max(0, Math.min(state.filteredObras.length - 1, idx));
    state.activeIndex = clamped;
    const obra = state.filteredObras[clamped];

    animateCounterTo(clamped + 1, immediate);
    dom.hudActiveCategory.textContent = `${obra.categoria} · ${obra.anio}`;
    dom.hudActiveTitle.textContent = obra.titulo;
  }

  /* ------------------------------------------------------------------------
     HORIZONTAL SCROLL PHYSICS (LERP + INERTIA SKEW & DYNAMIC SCALE)
     ------------------------------------------------------------------------ */

  function updateBounds() {
    state.isMobile = MOBILE_QUERY.matches;
    if (state.isMobile) {
      state.maxScroll = 0;
      dom.galleryTrack.style.transform = '';
      state.inertiaEls.forEach((el) => {
        el.style.transform = '';
      });
      return;
    }

    const trackWidth = dom.galleryTrack.scrollWidth;
    state.maxScroll = Math.max(0, trackWidth - window.innerWidth);
    state.targetX = Math.max(0, Math.min(state.maxScroll, state.targetX));
    state.currentX = Math.max(0, Math.min(state.maxScroll, state.currentX));
  }

  function tick() {
    if (!state.isMobile && !state.overlayOpen) {
      const diff = state.targetX - state.currentX;
      state.currentX += diff * state.lerpFactor;
      if (Math.abs(diff) < 0.05) {
        state.currentX = state.targetX;
      }

      const velocity = state.targetX - state.currentX;
      state.smoothVelocity += (velocity - state.smoothVelocity) * 0.14;

      // Apply horizontal translation
      dom.galleryTrack.style.transform = `translate3d(${-state.currentX.toFixed(2)}px, 0, 0)`;

      // Subtle velocity-proportional skewX & dynamic scale on artwork media
      const skewDeg = Math.max(-4.2, Math.min(4.2, -state.smoothVelocity * 0.011));
      const dynScale = 1 - Math.min(0.038, Math.abs(state.smoothVelocity) * 0.00014);
      const transformStr =
        Math.abs(skewDeg) < 0.02 && Math.abs(1 - dynScale) < 0.0005
          ? 'skewX(0deg) scale(1)'
          : `skewX(${skewDeg.toFixed(3)}deg) scale(${dynScale.toFixed(4)})`;

      for (let i = 0; i < state.inertiaEls.length; i++) {
        state.inertiaEls[i].style.transform = transformStr;
      }

      // Progress bar
      const progress = state.maxScroll > 0 ? state.currentX / state.maxScroll : 0;
      dom.progressFill.style.transform = `scaleX(${Math.max(0.02, Math.min(1, progress)).toFixed(4)})`;

      // Detect active card closest to focal line (44% viewport width)
      const focalX = window.innerWidth * 0.44;
      let bestIdx = state.activeIndex;
      let bestDist = Infinity;
      for (let i = 0; i < state.cardEls.length; i++) {
        const rect = state.cardEls[i].getBoundingClientRect();
        const center = rect.left + rect.width * 0.5;
        const dist = Math.abs(center - focalX);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      if (bestIdx !== state.activeIndex) {
        updateActiveObra(bestIdx);
      }
    }

    state.rafId = requestAnimationFrame(tick);
  }

  function scrollByStep(delta) {
    if (state.isMobile) return;
    state.targetX = Math.max(0, Math.min(state.maxScroll, state.targetX + delta));
  }

  /* ------------------------------------------------------------------------
     DETAIL OVERLAY (EXPANDED EDITORIAL VIEW + KEYBOARD NAVIGATION)
     ------------------------------------------------------------------------ */

  function openDetail(index, triggerEl) {
    state.overlayOpen = true;
    state.overlayIndex = index;
    state.lastFocusedEl = triggerEl || document.activeElement;

    populateDetail(index);

    dom.detailOverlay.classList.add('is-open');
    dom.detailOverlay.setAttribute('aria-hidden', 'false');
    if (state.isMobile) {
      document.body.style.overflow = 'hidden';
    }
    dom.detailShell.scrollTop = 0;

    window.setTimeout(() => {
      dom.detailClose.focus({ preventScroll: true });
    }, 120);
  }

  function closeDetail() {
    if (!state.overlayOpen) return;
    state.overlayOpen = false;
    dom.detailOverlay.classList.remove('is-open');
    dom.detailOverlay.setAttribute('aria-hidden', 'true');
    if (state.isMobile) {
      document.body.style.overflow = '';
    }
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus({ preventScroll: true });
    }
  }

  function populateDetail(index) {
    const total = state.filteredObras.length;
    const safeIdx = ((index % total) + total) % total;
    state.overlayIndex = safeIdx;
    const obra = state.filteredObras[safeIdx];

    dom.detailCounter.textContent = `${pad2(safeIdx + 1)} / ${pad2(total)}`;

    // Build complete ordered frames list (full gallery stills + cover if no stills)
    const frames =
      Array.isArray(obra.galeria) && obra.galeria.length > 0
        ? obra.galeria.map((g, i) => ({
            ruta_imagen: g.ruta_imagen,
            ancho: g.ancho,
            alto: g.alto,
            descripcion: g.descripcion || `${obra.titulo} — Fotograma ${pad2(i + 1)}`,
          }))
        : [
            {
              ruta_imagen: obra.ruta_imagen,
              ancho: obra.ancho,
              alto: obra.alto,
              descripcion: `${obra.titulo} — Portada del archivo`,
            },
          ];

    // Stage entrance animation
    dom.detailStageFigure.classList.add('is-entering');
    setDetailMainFrame(frames[0], 0, frames.length, false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dom.detailStageFigure.classList.remove('is-entering');
      });
    });

    // Contact-sheet filmstrip if multiple frames exist
    dom.detailFilmstrip.innerHTML = '';
    if (frames.length > 1) {
      frames.forEach((frame, fIdx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `filmstrip-thumb${fIdx === 0 ? ' is-active' : ''}`;
        btn.setAttribute('aria-label', `Ver fotograma ${fIdx + 1} de ${frames.length}`);
        btn.innerHTML = `<img src="${frame.ruta_imagen}" alt="" width="${frame.ancho}" height="${frame.alto}" loading="lazy" decoding="async" />`;
        btn.addEventListener('click', () => {
          dom.detailFilmstrip.querySelectorAll('.filmstrip-thumb').forEach((t, ti) => {
            t.classList.toggle('is-active', ti === fIdx);
          });
          setDetailMainFrame(frame, fIdx, frames.length, true);
        });
        dom.detailFilmstrip.appendChild(btn);
      });
    }

    // Technical sheet texts — reset and run sequential masked reveal
    const infoCol = dom.detailOverlay.querySelector('.detail-info-col');
    infoCol.classList.remove('is-revealed');

    dom.detailKicker.textContent = `${pad2(safeIdx + 1)} · ${obra.categoria}`;
    dom.detailTitle.textContent = obra.titulo;
    dom.specYear.textContent = String(obra.anio);
    dom.specCategory.textContent = obra.categoria;
    dom.specDimensions.textContent = `${frames[0].ancho} × ${frames[0].alto} px (WebP)`;
    dom.specCount.textContent =
      frames.length > 1 ? `${frames.length} fotogramas en alta resolución` : '1 pieza gráfica de archivo';
    dom.detailDescription.textContent = cleanEditorialText(obra.descripcion);

    // Apply sequential split-line masks across kicker -> title -> description
    let cursor = 0;
    cursor += splitTextIntoMaskedLines(dom.detailKicker, 40, cursor);
    cursor += splitTextIntoMaskedLines(dom.detailTitle, 18, cursor);
    splitTextIntoMaskedLines(dom.detailDescription, 46, cursor + 1);

    // Optional video links from obras.json
    dom.detailVideos.innerHTML = '';
    if (Array.isArray(obra.videos) && obra.videos.length > 0) {
      obra.videos.forEach((url, vIdx) => {
        const a = document.createElement('a');
        a.className = 'video-link roll-trigger';
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const label = obra.videos.length > 1 ? `VER VIDEO ${pad2(vIdx + 1)} ↗` : 'VER PIEZA DE VIDEO ↗';
        a.innerHTML = `
          <span class="roll-wrap">
            <span class="roll-text">${label}</span>
            <span class="roll-text roll-clone" aria-hidden="true">${label}</span>
          </span>
        `;
        dom.detailVideos.appendChild(a);
      });
    }

    // Trigger masked reveal sequence
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        infoCol.classList.add('is-revealed');
      });
    });

    // Keep gallery counter synced with viewed detail
    updateActiveObra(safeIdx);
  }

  function setDetailMainFrame(frame, frameIdx, totalFrames, animateSwap) {
    const apply = () => {
      dom.detailMainImg.src = frame.ruta_imagen;
      dom.detailMainImg.alt = frame.descripcion || '';
      dom.detailMainImg.width = frame.ancho;
      dom.detailMainImg.height = frame.alto;
      dom.detailFrameCaption.textContent = frame.descripcion || '';
      dom.detailFrameIndex.textContent = totalFrames > 1 ? `${pad2(frameIdx + 1)} / ${pad2(totalFrames)}` : '';
      dom.specDimensions.textContent = `${frame.ancho} × ${frame.alto} px (WebP)`;
    };

    if (!animateSwap) {
      apply();
      return;
    }

    dom.detailStageFigure.classList.add('is-swapping');
    window.setTimeout(() => {
      apply();
      dom.detailStageFigure.classList.remove('is-swapping');
    }, 150);
  }

  /* ------------------------------------------------------------------------
     EVENT LISTENERS (WHEEL, DRAG, KEYBOARD, MOBILE SCROLL, RESIZE)
     ------------------------------------------------------------------------ */

  function bindEvents() {
    // Convert vertical mouse wheel to smooth horizontal scroll on desktop
    window.addEventListener(
      'wheel',
      (e) => {
        if (state.isMobile || state.overlayOpen) return;
        e.preventDefault();
        const modeScale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
        const delta = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * modeScale;
        state.targetX = Math.max(0, Math.min(state.maxScroll, state.targetX + delta * 1.15));
      },
      { passive: false }
    );

    // Pointer drag-to-scroll on desktop stage
    dom.stage.addEventListener('pointerdown', (e) => {
      if (state.isMobile || state.overlayOpen || e.button !== 0) return;
      state.isDragging = true;
      state.dragMoved = false;
      state.dragStartX = e.clientX;
      state.dragStartTarget = state.targetX;
      dom.stage.classList.add('is-dragging');
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.isDragging) return;
      const dx = e.clientX - state.dragStartX;
      if (Math.abs(dx) > 6) state.dragMoved = true;
      state.targetX = Math.max(0, Math.min(state.maxScroll, state.dragStartTarget - dx * 1.6));
    });

    const endDrag = () => {
      if (!state.isDragging) return;
      state.isDragging = false;
      dom.stage.classList.remove('is-dragging');
      window.setTimeout(() => {
        state.dragMoved = false;
      }, 40);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // Mobile vertical scroll tracking for counter + progress
    window.addEventListener(
      'scroll',
      () => {
        if (!state.isMobile || state.overlayOpen) return;
        const docH = document.documentElement.scrollHeight - window.innerHeight;
        const progress = docH > 0 ? window.scrollY / docH : 0;
        dom.progressFill.style.transform = `scaleX(${Math.max(0.02, Math.min(1, progress)).toFixed(4)})`;

        const focalY = window.innerHeight * 0.42;
        let bestIdx = state.activeIndex;
        let bestDist = Infinity;
        for (let i = 0; i < state.cardEls.length; i++) {
          const rect = state.cardEls[i].getBoundingClientRect();
          const center = rect.top + rect.height * 0.5;
          const dist = Math.abs(center - focalY);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        if (bestIdx !== state.activeIndex) {
          updateActiveObra(bestIdx);
        }
      },
      { passive: true }
    );

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (state.overlayOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeDetail();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          populateDetail(state.overlayIndex + 1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          populateDetail(state.overlayIndex - 1);
        }
        return;
      }

      if (!state.isMobile) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          scrollByStep(window.innerWidth * 0.52);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          scrollByStep(-window.innerWidth * 0.52);
        }
      }
    });

    // HUD & navigation controls
    dom.hudPrev.addEventListener('click', () => scrollByStep(-window.innerWidth * 0.55));
    dom.hudNext.addEventListener('click', () => scrollByStep(window.innerWidth * 0.55));
    dom.backToStartBtn.addEventListener('click', () => {
      if (state.isMobile) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        state.targetX = 0;
      }
    });

    dom.brandReset.addEventListener('click', (e) => {
      e.preventDefault();
      if (state.activeCategory !== 'Todos') {
        setCategory('Todos');
      } else if (state.isMobile) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        state.targetX = 0;
      }
    });

    // Overlay buttons
    dom.detailClose.addEventListener('click', closeDetail);
    dom.detailBackdrop.addEventListener('click', closeDetail);
    dom.detailPrev.addEventListener('click', () => populateDetail(state.overlayIndex - 1));
    dom.detailNext.addEventListener('click', () => populateDetail(state.overlayIndex + 1));

    // Resize & breakpoint listener
    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const wasMobile = state.isMobile;
        state.isMobile = MOBILE_QUERY.matches;
        if (wasMobile !== state.isMobile) {
          renderWorks();
        } else {
          updateBounds();
        }
      }, 120);
    };
    window.addEventListener('resize', onResize);
    MOBILE_QUERY.addEventListener('change', onResize);
  }

  /* ------------------------------------------------------------------------
     INITIALIZATION
     ------------------------------------------------------------------------ */

  async function init() {
    try {
      const response = await fetch(DATA_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.allObras = await response.json();
      state.filteredObras = [...state.allObras];

      renderFilters();
      renderWorks();
      bindEvents();
      tick();
    } catch (err) {
      dom.worksRail.innerHTML = `
        <div class="intro-panel">
          <p class="intro-kicker">Error de carga</p>
          <p class="intro-lead">No se pudo cargar <code>${DATA_URL}</code>. Abre el sitio desde un servidor HTTP local.</p>
        </div>
      `;
      console.error('Error cargando obras.json:', err);
    }
  }

  init();
})();
