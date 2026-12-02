(() => {
    if (window.__cardvalFastNav) return;
    window.__cardvalFastNav = true;

    const CACHE_MAX_ENTRIES = 25;
    const CACHE_TTL_MS = 20000;
    const MAX_CONCURRENT_PREFETCHES = 2;
    const HOVER_DEBOUNCE_MS = 80;
    const PROGRESS_ID = 'cardval-nav-progress';

    const pageCache = new Map();
    const inflightFetches = new Map();
    const prefetchedHeadUrls = new Set();
    let cacheGeneration = 0;

    function invalidateClientNavCache() {
        cacheGeneration++;
        pageCache.clear();
        inflightFetches.clear();
    }

    let activePrefetches = 0;
    let activeNavController = null;
    let navToken = 0;
    let hoverTimer = null;
    let progressShowTimer = null;
    let progressHideTimer = null;
    let progressBarEl = null;
    let actionToastTimer = null;
    let cardModalCssPromise = null;
    let cardModalJsPromise = null;
    const initialAssetRev = document.getElementById('printModal')?.dataset?.assetRev || '';

    function showActionToast(message, isError = true) {
        if (!document.body || !message) return;
        clearTimeout(actionToastTimer);

        let toast = document.getElementById('cardval-action-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'cardval-action-toast';
            toast.setAttribute('role', 'alert');
            document.body.appendChild(toast);
        }

        const bg = isError ? '#fef2f2' : '#ecfdf5';
        const border = isError ? '#fca5a5' : '#6ee7b7';
        const color = isError ? '#991b1b' : '#065f46';
        toast.style.cssText = [
            'position: fixed',
            'top: 1rem',
            'left: 50%',
            'transform: translateX(-50%)',
            'z-index: 100000',
            'max-width: min(92vw, 32rem)',
            'padding: 0.75rem 1.1rem',
            'border-radius: 0.5rem',
            `background-color: ${bg}`,
            `border: 1px solid ${border}`,
            `color: ${color}`,
            'font-size: 0.875rem',
            'font-weight: 600',
            'line-height: 1.4',
            'box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.15)',
            'text-align: center',
            'opacity: 1',
            'transition: opacity 180ms ease'
        ].join('; ');
        toast.textContent = String(message);
        toast.style.display = 'block';

        actionToastTimer = setTimeout(() => {
            if (!toast) return;
            toast.style.opacity = '0';
            setTimeout(() => {
                if (toast && toast.style.opacity === '0') {
                    toast.style.display = 'none';
                }
            }, 200);
        }, 4500);
    }

    function isAssetRevStale(remoteRev) {
        return Boolean(initialAssetRev && remoteRev && remoteRev !== initialAssetRev);
    }

    function getCacheKey(urlObj) {
        return `${urlObj.origin}${urlObj.pathname}${urlObj.search}`;
    }

    let currentPageKey = (() => {
        try {
            return getCacheKey(new URL(window.location.href));
        } catch (_) {
            return '';
        }
    })();

    const LIST_SECTIONS = new Set(['/traders', '/brokers', '/companies']);

    function rememberListPosition(urlLike) {
        try {
            const u = new URL(urlLike || window.location.href, window.location.origin);
            const cleanPath = (u.pathname || '/').replace(/\/+$/, '') || '/';
            if (LIST_SECTIONS.has(cleanPath)) {
                sessionStorage.setItem('cardval_return_' + cleanPath, cleanPath + (u.search || ''));
            }
        } catch (_) {}
    }

    function syncFormReturnLinks() {
        document.querySelectorAll('a[data-return-link]').forEach((link) => {
            const section = (link.getAttribute('data-return-section') || '').replace(/\/+$/, '');
            if (!section || !LIST_SECTIONS.has(section)) return;
            const isDeletedRecord = link.getAttribute('data-record-deleted') === '1';
            try {
                const stored = sessionStorage.getItem('cardval_return_' + section);
                if (!stored || !stored.startsWith(section)) return;
                if (isDeletedRecord && !stored.includes('status=deleted') && !stored.includes('status=all')) {
                    return;
                }
                link.setAttribute('href', stored);
            } catch (_) {}
        });
    }

    function showMemberFormFeedback(form, message, isError = false) {
        const container = form.closest('main') || document;
        const banner = container.querySelector('[data-save-feedback]');
        const inlineBadge = form.querySelector('[data-save-inline-status]');

        const bg = isError ? '#fef2f2' : '#ecfdf5';
        const border = isError ? '#fca5a5' : '#6ee7b7';
        const color = isError ? '#991b1b' : '#065f46';
        const icon = isError ? '✕' : '✓';

        if (banner) {
            const iconEl = banner.querySelector('[data-save-feedback-icon]');
            const textEl = banner.querySelector('[data-save-feedback-text]');
            if (iconEl) iconEl.textContent = icon;
            if (textEl) textEl.textContent = message;
            banner.style.backgroundColor = bg;
            banner.style.borderColor = border;
            banner.style.color = color;
            banner.style.display = 'flex';
            banner.style.transition = 'none';
            banner.style.opacity = '0.45';
            void banner.offsetWidth;
            banner.style.transition = 'opacity 180ms ease';
            banner.style.opacity = '1';
            if (isError && typeof banner.scrollIntoView === 'function') {
                banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }

        if (inlineBadge) {
            inlineBadge.textContent = icon + ' ' + message;
            inlineBadge.style.backgroundColor = bg;
            inlineBadge.style.borderColor = border;
            inlineBadge.style.color = color;
            inlineBadge.style.display = 'inline-flex';
            inlineBadge.style.transition = 'none';
            inlineBadge.style.opacity = '0.4';
            inlineBadge.style.transform = 'scale(0.97)';
            void inlineBadge.offsetWidth;
            inlineBadge.style.transition = 'opacity 180ms ease, transform 180ms ease';
            inlineBadge.style.opacity = '1';
            inlineBadge.style.transform = 'scale(1)';
        }
    }

    rememberListPosition(window.location.href);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', syncFormReturnLinks, { once: true });
    } else {
        syncFormReturnLinks();
    }

    window.cardvalClearNavCache = () => {
        invalidateClientNavCache();
    };

    function getCachedPage(key) {
        const entry = pageCache.get(key);
        if (!entry) return null;
        if (entry.expiresAt <= Date.now()) {
            pageCache.delete(key);
            return null;
        }
        return entry;
    }

    function setCachedPage(key, html, finalUrl) {
        if (pageCache.has(key)) {
            pageCache.delete(key);
        }
        while (pageCache.size >= CACHE_MAX_ENTRIES) {
            const oldestKey = pageCache.keys().next().value;
            pageCache.delete(oldestKey);
        }
        pageCache.set(key, {
            html,
            finalUrl,
            expiresAt: Date.now() + CACHE_TTL_MS
        });
    }

    function isPjaxEligibleUrl(urlObj) {
        if (!urlObj || urlObj.origin !== window.location.origin) return false;
        if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') return false;
        if (!document.getElementById('pjax-container')) return false;

        const pathname = urlObj.pathname || '';
        if (
            pathname === '/login' ||
            pathname.startsWith('/login/') ||
            pathname === '/logout' ||
            pathname.startsWith('/logout/') ||
            pathname.startsWith('/profile') ||
            pathname.startsWith('/traders/validate/') ||
            pathname.startsWith('/uploads/') ||
            pathname.startsWith('/api/') ||
            pathname.startsWith('/language/') ||
            pathname.includes('/language/') ||
            pathname.includes('export/csv') ||
            (urlObj.search && urlObj.search.includes('export/csv'))
        ) {
            return false;
        }
        return true;
    }

    function getProgressBar() {
        if (progressBarEl && document.body && document.body.contains(progressBarEl)) {
            return progressBarEl;
        }
        if (!document.body) return null;

        let el = document.getElementById(PROGRESS_ID);
        if (!el) {
            el = document.createElement('div');
            el.id = PROGRESS_ID;
            el.setAttribute('aria-hidden', 'true');
            el.style.cssText = [
                'position: fixed',
                'top: 0',
                'left: 0',
                'width: 0%',
                'height: 2px',
                'background-color: #4f46e5',
                'z-index: 99999',
                'pointer-events: none',
                'opacity: 0',
                'transition: width 180ms ease, opacity 180ms ease'
            ].join('; ');
            document.body.appendChild(el);
        }
        progressBarEl = el;
        return el;
    }

    function startProgress() {
        clearTimeout(progressShowTimer);
        clearTimeout(progressHideTimer);
        const bar = getProgressBar();
        if (bar) {
            bar.style.transition = 'none';
            bar.style.width = '0%';
            bar.style.opacity = '0';
            void bar.offsetWidth;
            bar.style.transition = 'width 260ms ease, opacity 150ms ease';
        }
        progressShowTimer = setTimeout(() => {
            const el = getProgressBar();
            if (!el) return;
            el.style.opacity = '1';
            el.style.width = '68%';
        }, 100);
    }

    function finishProgress() {
        clearTimeout(progressShowTimer);
        progressShowTimer = null;
        const bar = getProgressBar();
        if (!bar) return;
        if (bar.style.opacity === '1') {
            bar.style.transition = 'width 140ms ease, opacity 180ms ease';
            bar.style.width = '100%';
            progressHideTimer = setTimeout(() => {
                bar.style.opacity = '0';
                progressHideTimer = setTimeout(() => {
                    bar.style.transition = 'none';
                    bar.style.width = '0%';
                }, 190);
            }, 140);
        } else {
            bar.style.width = '0%';
            bar.style.opacity = '0';
        }
    }

    function fetchPjaxHtml(urlObj, signal) {
        const key = getCacheKey(urlObj);
        const reqGen = cacheGeneration;
        const promise = (async () => {
            const res = await fetch(urlObj.href, {
                method: 'GET',
                headers: {
                    'X-PJAX': '1',
                    'Accept': 'text/html'
                },
                credentials: 'same-origin',
                signal
            });

            const finalUrl = res.url || urlObj.href;
            const finalUrlObj = new URL(finalUrl, window.location.href);
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            const remoteRev = res.headers.get('x-cardval-asset-rev') || '';

            if (isAssetRevStale(remoteRev)) {
                invalidateClientNavCache();
                const err = new Error('Asset revision updated');
                err.fallbackUrl = finalUrlObj.href;
                throw err;
            }

            if (res.status === 401 || finalUrlObj.pathname === '/login' || finalUrlObj.pathname.startsWith('/login/')) {
                invalidateClientNavCache();
                const err = new Error('Authentication required');
                err.fallbackUrl = finalUrlObj.href;
                throw err;
            }

            if (!res.ok || !contentType.includes('text/html') || !isPjaxEligibleUrl(finalUrlObj)) {
                const err = new Error('PJAX fallback');
                err.fallbackUrl = finalUrlObj.href;
                throw err;
            }

            const html = await res.text();
            if (reqGen === cacheGeneration) {
                const finalKey = getCacheKey(finalUrlObj);
                setCachedPage(finalKey, html, finalUrlObj.href);
                if (key !== finalKey) {
                    setCachedPage(key, html, finalUrlObj.href);
                }
            }
            return html;
        })();

        inflightFetches.set(key, promise);
        promise.finally(() => {
            if (inflightFetches.get(key) === promise) {
                inflightFetches.delete(key);
            }
        });
        return promise;
    }

    function parseCandidateAnchor(a) {
        if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) {
            return null;
        }
        const rawHref = a.getAttribute('href');
        if (!rawHref) return null;
        const trimmed = rawHref.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.toLowerCase().startsWith('javascript:')) {
            return null;
        }

        let urlObj;
        try {
            urlObj = new URL(a.href, window.location.href);
        } catch (_) {
            return null;
        }

        if (urlObj.origin !== window.location.origin) return null;
        if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') return null;

        const pathname = urlObj.pathname || '';
        if (
            pathname === '/login' ||
            pathname.startsWith('/login/') ||
            pathname === '/logout' ||
            pathname.startsWith('/logout/') ||
            pathname.includes('export/csv') ||
            (urlObj.search && urlObj.search.includes('export/csv')) ||
            pathname.startsWith('/traders/validate/') ||
            pathname.startsWith('/uploads/') ||
            pathname.startsWith('/api/') ||
            pathname.startsWith('/language/') ||
            pathname.includes('/language/')
        ) {
            return null;
        }
        return urlObj;
    }

    function prefetchUrl(urlObj) {
        if (!urlObj) return;
        const key = getCacheKey(urlObj);

        if (isPjaxEligibleUrl(urlObj)) {
            if (getCachedPage(key) || inflightFetches.has(key)) return;
            if (activePrefetches >= MAX_CONCURRENT_PREFETCHES) return;

            activePrefetches++;
            fetchPjaxHtml(urlObj, undefined)
                .catch(() => {})
                .finally(() => {
                    activePrefetches = Math.max(0, activePrefetches - 1);
                });
            return;
        }

        // Standard prefetch once for non-PJAX pages (e.g. /profile or leaving /profile)
        if (!prefetchedHeadUrls.has(key) && document.head) {
            prefetchedHeadUrls.add(key);
            const link = document.createElement('link');
            link.rel = 'prefetch';
            link.href = urlObj.href;
            document.head.appendChild(link);
        }
    }

    const DESKTOP_ACTIVE_CLASSES = ['border-indigo-400', 'text-gray-900'];
    const DESKTOP_INACTIVE_CLASSES = ['border-transparent', 'text-gray-500', 'hover:text-gray-700', 'hover:border-gray-300'];
    const MOBILE_ACTIVE_CLASSES = ['border-indigo-400', 'text-indigo-700', 'bg-indigo-50'];
    const MOBILE_INACTIVE_CLASSES = ['border-transparent', 'text-gray-600', 'hover:text-gray-800', 'hover:bg-gray-50', 'hover:border-gray-300'];

    function updateActiveNavLinks(activePath) {
        const normalizedActive = (activePath || '/').replace(/\/+$/, '') || '/';
        const navLinks = document.querySelectorAll('[data-nav-link]');
        navLinks.forEach((link) => {
            const targetPath = (link.getAttribute('data-nav-link') || '').replace(/\/+$/, '') || '/';
            const variant = link.getAttribute('data-nav-variant');
            const isActive = normalizedActive === targetPath;

            if (variant === 'mobile') {
                link.classList.remove(...MOBILE_ACTIVE_CLASSES, ...MOBILE_INACTIVE_CLASSES);
                link.classList.add(...(isActive ? MOBILE_ACTIVE_CLASSES : MOBILE_INACTIVE_CLASSES));
            } else {
                link.classList.remove(...DESKTOP_ACTIVE_CLASSES, ...DESKTOP_INACTIVE_CLASSES);
                link.classList.add(...(isActive ? DESKTOP_ACTIVE_CLASSES : DESKTOP_INACTIVE_CLASSES));
            }
        });
    }

    async function navigateTo(href, { pushState = true, fromPopstate = false } = {}) {
        let urlObj;
        try {
            urlObj = new URL(href, window.location.href);
        } catch (_) {
            window.location.assign(href);
            return;
        }

        if (!isPjaxEligibleUrl(urlObj)) {
            window.location.assign(urlObj.href);
            return;
        }

        if (activeNavController) {
            activeNavController.abort();
            activeNavController = null;
        }

        const controller = new AbortController();
        activeNavController = controller;
        const myToken = ++navToken;
        const key = getCacheKey(urlObj);

        startProgress();

        try {
            let html = null;
            let finalUrl = urlObj.href;

            const cached = getCachedPage(key);
            if (cached) {
                html = cached.html;
                finalUrl = cached.finalUrl || urlObj.href;
            } else {
                const existingInflight = inflightFetches.get(key);
                if (existingInflight) {
                    try {
                        html = await existingInflight;
                        const cachedAfter = getCachedPage(key);
                        if (cachedAfter && cachedAfter.finalUrl) {
                            finalUrl = cachedAfter.finalUrl;
                        }
                    } catch (err) {
                        if (err && err.fallbackUrl) {
                            if (myToken === navToken && !controller.signal.aborted) {
                                window.location.assign(err.fallbackUrl);
                            }
                            return;
                        }
                        html = null;
                    }
                }

                if (html === null) {
                    if (myToken !== navToken || controller.signal.aborted) return;
                    try {
                        html = await fetchPjaxHtml(urlObj, controller.signal);
                        const cachedAfter = getCachedPage(key);
                        if (cachedAfter && cachedAfter.finalUrl) {
                            finalUrl = cachedAfter.finalUrl;
                        }
                    } catch (err) {
                        if (err && err.name === 'AbortError') return;
                        if (myToken !== navToken || controller.signal.aborted) return;
                        window.location.assign((err && err.fallbackUrl) || urlObj.href);
                        return;
                    }
                }
            }

            if (myToken !== navToken || controller.signal.aborted) return;

            const finalUrlObj = new URL(finalUrl, window.location.href);
            if (!isPjaxEligibleUrl(finalUrlObj)) {
                window.location.assign(finalUrlObj.href);
                return;
            }

            const nextDoc = new DOMParser().parseFromString(html, 'text/html');
            const nextModalRev = nextDoc.getElementById('printModal')?.dataset?.assetRev || '';
            const nextContainer = nextDoc.getElementById('pjax-container');
            const currentContainer = document.getElementById('pjax-container');
            if (!nextContainer || !currentContainer || isAssetRevStale(nextModalRev)) {
                invalidateClientNavCache();
                window.location.assign(finalUrlObj.href);
                return;
            }

            const printModal = document.getElementById('printModal');
            if (printModal && printModal.style.display !== 'none' && !printModal.classList.contains('hidden')) {
                window.closePrintModal?.();
            }

            currentContainer.innerHTML = nextContainer.innerHTML;
            currentContainer.dataset.navPath = nextContainer.dataset.navPath || '';

            if (nextDoc.title) {
                document.title = nextDoc.title;
            }

            const navPath = nextContainer.dataset.navPath || finalUrlObj.pathname;
            updateActiveNavLinks(navPath);

            const targetFullUrl = urlObj.hash && finalUrlObj.href === urlObj.href.split('#')[0]
                ? `${finalUrlObj.href}${urlObj.hash}`
                : finalUrlObj.href;

            if (pushState && !fromPopstate && targetFullUrl !== window.location.href) {
                history.pushState({ pjax: true, url: targetFullUrl }, '', targetFullUrl);
            }

            currentPageKey = getCacheKey(finalUrlObj);
            rememberListPosition(finalUrlObj.href);
            syncFormReturnLinks();

            if (!fromPopstate) {
                window.scrollTo(0, 0);
            }
        } finally {
            if (myToken === navToken) {
                activeNavController = null;
                finishProgress();
            }
        }
    }

    // Hover / Pointerdown / Touchstart Prefetch
    document.addEventListener('mouseover', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        if (e.relatedTarget && a.contains(e.relatedTarget)) return;
        const urlObj = parseCandidateAnchor(a);
        if (!urlObj) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => prefetchUrl(urlObj), HOVER_DEBOUNCE_MS);
    }, { passive: true });

    document.addEventListener('mouseout', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        if (e.relatedTarget && a.contains(e.relatedTarget)) return;
        clearTimeout(hoverTimer);
    }, { passive: true });

    document.addEventListener('pointerdown', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        const urlObj = parseCandidateAnchor(a);
        if (urlObj) prefetchUrl(urlObj);
    }, { passive: true });

    document.addEventListener('touchstart', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        const urlObj = parseCandidateAnchor(a);
        if (urlObj) prefetchUrl(urlObj);
    }, { passive: true });

    // Click Interception
    document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
            return;
        }
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        const urlObj = parseCandidateAnchor(a);
        if (!urlObj || !isPjaxEligibleUrl(urlObj)) return;

        // Allow native same-page hash scrolling
        if (
            urlObj.hash &&
            urlObj.pathname === window.location.pathname &&
            urlObj.search === window.location.search
        ) {
            return;
        }

        e.preventDefault();
        navigateTo(urlObj.href);
    });

    // Browser Back/Forward
    window.addEventListener('popstate', () => {
        if (!document.getElementById('pjax-container')) return;
        let currentUrlObj;
        try {
            currentUrlObj = new URL(window.location.href);
        } catch (_) {
            return;
        }
        const nextKey = getCacheKey(currentUrlObj);
        if (nextKey === currentPageKey && currentUrlObj.hash) {
            return;
        }
        navigateTo(window.location.href, { pushState: false, fromPopstate: true });
    });

    // Form Interception: Instant AJAX Delete, Mutation Cache Clear, GET Search PJAX
    document.addEventListener('submit', async (e) => {
        const form = e.target;
        if (!form || form.tagName !== 'FORM' || e.defaultPrevented) return;

        const methodInput = form.querySelector('input[name="_method"]');
        const overrideMethod = methodInput ? String(methodInput.value || '').trim().toLowerCase() : '';
        const formMethod = String(form.getAttribute('method') || 'get').trim().toLowerCase();

        // 1. Instant AJAX Delete
        if (overrideMethod === 'delete') {
            e.preventDefault();
            const rowEl = form.closest('.p-6.flex.space-x-2');
            if (rowEl) {
                rowEl.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
                rowEl.style.opacity = '0.35';
                rowEl.style.pointerEvents = 'none';
            }

            try {
                const res = await fetch(form.action, {
                    method: 'DELETE',
                    headers: {
                        'Accept': 'application/json',
                        'X-Requested-With': 'fetch'
                    },
                    credentials: 'same-origin'
                });
                const data = await res.json().catch(() => null);
                if (res.status === 401) {
                    invalidateClientNavCache();
                    window.location.assign((data && data.loginUrl) || '/login');
                    return;
                }
                if (res.status === 403 || (!res.ok && data && data.error)) {
                    if (rowEl) {
                        rowEl.style.opacity = '1';
                        rowEl.style.pointerEvents = '';
                    }
                    invalidateClientNavCache();
                    showActionToast((data && data.error) || 'Access denied', true);
                    return;
                }
                if (res.ok && data && data.success) {
                    invalidateClientNavCache();
                    if (rowEl) {
                        rowEl.style.opacity = '0';
                        rowEl.style.transform = 'translateX(12px)';
                        setTimeout(() => rowEl.remove(), 160);
                    } else {
                        window.location.reload();
                    }
                    return;
                }
            } catch (_) {}

            if (rowEl) {
                rowEl.style.opacity = '1';
                rowEl.style.pointerEvents = '';
            }
            invalidateClientNavCache();
            form.submit();
            return;
        }

        // 1b. Instant AJAX Restore & Permanent Delete
        const isRestore = form.hasAttribute('data-restore-form');
        const isPermanentDelete = form.hasAttribute('data-permanent-delete-form');
        if (isRestore || isPermanentDelete) {
            e.preventDefault();
            const rowEl = form.closest('.p-6.flex.space-x-2');
            const isDeletedFilter = new URLSearchParams(window.location.search).get('status') === 'deleted';
            if (rowEl) {
                rowEl.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
                rowEl.style.opacity = '0.35';
                rowEl.style.pointerEvents = 'none';
            }

            try {
                const res = await fetch(form.action, {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'X-Requested-With': 'fetch'
                    },
                    credentials: 'same-origin'
                });
                const data = await res.json().catch(() => null);
                if (res.status === 401) {
                    invalidateClientNavCache();
                    window.location.assign((data && data.loginUrl) || '/login');
                    return;
                }
                if (res.status === 403 || (!res.ok && data && data.error)) {
                    if (rowEl) {
                        rowEl.style.opacity = '1';
                        rowEl.style.pointerEvents = '';
                    }
                    invalidateClientNavCache();
                    showActionToast((data && data.error) || 'Access denied', true);
                    return;
                }
                if (res.ok && data && data.success) {
                    invalidateClientNavCache();
                    if (rowEl && (isPermanentDelete || isDeletedFilter)) {
                        rowEl.style.opacity = '0';
                        rowEl.style.transform = 'translateX(12px)';
                        setTimeout(() => rowEl.remove(), 160);
                    } else if (isPermanentDelete && data.redirectUrl) {
                        window.location.assign(data.redirectUrl);
                    } else {
                        window.location.reload();
                    }
                    return;
                }
            } catch (_) {}

            if (rowEl) {
                rowEl.style.opacity = '1';
                rowEl.style.pointerEvents = '';
            }
            invalidateClientNavCache();
            form.submit();
            return;
        }

        // 1c. Instant In-Place Save for Member Create / Edit Forms (stays on page until user chooses to go back)
        if (form.hasAttribute('data-member-form')) {
            e.preventDefault();
            if (form.__cardvalSaving) return;
            form.__cardvalSaving = true;

            const submitBtn = form.querySelector('button[type="submit"]');
            const origBtnText = submitBtn ? submitBtn.textContent : '';
            const savingLabel = form.getAttribute('data-saving-label') || 'جاري الحفظ...';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.style.opacity = '0.7';
                submitBtn.textContent = savingLabel;
            }

            startProgress();

            try {
                const fd = new FormData(form);
                const res = await fetch(form.action, {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'X-Requested-With': 'fetch'
                    },
                    body: fd,
                    credentials: 'same-origin'
                });

                const data = await res.json().catch(() => null);
                if (!res.ok || !data || !data.success) {
                    const errMsg = (data && data.error)
                        ? data.error
                        : 'حدث خطأ أثناء الحفظ، يرجى المحاولة مرة أخرى.';
                    showMemberFormFeedback(form, errMsg, true);
                    return;
                }

                // Invalidate client PJAX list cache so returning to list shows fresh data immediately
                invalidateClientNavCache();

                // Update photo preview, remove button state, and reset file input so repeat saves behave cleanly
                const fileInput = form.querySelector('input[type="file"][name="person_pic"]');
                if (fileInput) {
                    fileInput.value = '';
                }
                const savedPhotoPath = (data.trader && data.trader.photo_path) ? String(data.trader.photo_path) : '';
                const preview = form.querySelector('#pp_preview') || document.getElementById('pp_preview');
                if (preview) {
                    preview.dataset.savedPhoto = savedPhotoPath;
                    preview.src = savedPhotoPath || '/templates/avatar_placeholder.png';
                }
                const removePhotoBtn = form.querySelector('[data-remove-photo-btn]');
                if (removePhotoBtn) {
                    if (data.trader && data.trader.uuid) {
                        removePhotoBtn.dataset.traderUuid = String(data.trader.uuid);
                    }
                    removePhotoBtn.style.display = savedPhotoPath ? 'inline-flex' : 'none';
                }

                // Switch Cancel label to Back ("رجوع" / "Back") after saving
                const returnLink = form.querySelector('a[data-return-link]');
                const backLabel = data.backLabel || form.getAttribute('data-back-label') || '';
                if (returnLink && backLabel) {
                    returnLink.textContent = backLabel;
                }

                // If saved from Create page, upgrade form in-place to Edit mode so data stays & Print ID activates
                if (data.created && data.trader && data.trader.uuid) {
                    form.setAttribute('data-member-form', 'edit');
                    if (data.updateActionUrl) {
                        form.setAttribute('action', data.updateActionUrl);
                    }
                    let patchInput = form.querySelector('input[name="_method"]');
                    if (!patchInput) {
                        patchInput = document.createElement('input');
                        patchInput.type = 'hidden';
                        patchInput.name = '_method';
                        form.prepend(patchInput);
                    }
                    patchInput.value = 'patch';

                    const printBtn = form.querySelector('[data-print-btn]');
                    if (printBtn) {
                        printBtn.dataset.traderId = String(data.trader.id ?? '');
                        printBtn.dataset.traderUuid = String(data.trader.uuid || '');
                        printBtn.style.display = 'inline-flex';
                    }

                    if (data.pageTitle) {
                        const headingEl = document.querySelector('#pjax-container header h2');
                        if (headingEl) headingEl.textContent = data.pageTitle;
                        document.title = data.pageTitle + ' - Cardval';
                    }

                    if (data.editUrl) {
                        try {
                            const editUrlObj = new URL(data.editUrl, window.location.origin);
                            history.replaceState({ pjax: true, url: editUrlObj.href }, '', editUrlObj.href);
                            currentPageKey = getCacheKey(editUrlObj);
                        } catch (_) {}
                    }
                }

                showMemberFormFeedback(form, data.message || 'تم الحفظ بنجاح', false);
            } catch (_) {
                showMemberFormFeedback(form, 'تعذر الاتصال بالخادم أثناء الحفظ، يرجى المحاولة مرة أخرى.', true);
            } finally {
                form.__cardvalSaving = false;
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.style.opacity = '';
                    submitBtn.textContent = origBtnText;
                }
                finishProgress();
            }
            return;
        }

        // 2. Non-GET Mutations: clear nav cache and allow normal submission
        if (formMethod !== 'get' || (overrideMethod && overrideMethod !== 'get')) {
            invalidateClientNavCache();
            return;
        }

        // 3. GET Search Forms
        const formTarget = e.submitter?.getAttribute('formtarget') || form.getAttribute('target');
        if (formTarget === '_blank') return;

        const actionAttr = e.submitter?.getAttribute('formaction') || form.getAttribute('action') || window.location.pathname;
        if (actionAttr.includes('export/csv')) return;

        let resolvedAction;
        try {
            resolvedAction = new URL(actionAttr, window.location.href);
        } catch (_) {
            return;
        }

        if (!isPjaxEligibleUrl(resolvedAction)) return;

        const params = new URLSearchParams();
        const fd = new FormData(form);
        for (const [k, v] of fd.entries()) {
            if (typeof v === 'string') {
                params.append(k, v);
            }
        }
        const qs = params.toString();
        const targetUrl = qs
            ? `${resolvedAction.origin}${resolvedAction.pathname}?${qs}`
            : `${resolvedAction.origin}${resolvedAction.pathname}`;

        e.preventDefault();
        navigateTo(targetUrl);
    });

    // Delegated Photo Preview & Confirmed Immediate Delete (#person_pic)
    window.readURL = function (input) {
        if (!input || !input.files || !input.files[0]) return;
        if (input.__cardvalReadPending) return;
        input.__cardvalReadPending = true;
        queueMicrotask(() => {
            input.__cardvalReadPending = false;
        });

        const form = input.closest ? input.closest('form') : null;
        const removeBtn = (form || document).querySelector('[data-remove-photo-btn]');
        if (removeBtn) removeBtn.style.display = 'inline-flex';

        const preview = (form || document).querySelector('#pp_preview') || document.getElementById('pp_preview');
        if (!preview) return;
        const reader = new FileReader();
        reader.onload = function (e) {
            const targetPreview = (form || document).querySelector('#pp_preview') || document.getElementById('pp_preview');
            if (targetPreview && e.target && e.target.result) {
                targetPreview.src = e.target.result;
            }
        };
        reader.readAsDataURL(input.files[0]);
    };

    document.addEventListener('change', (e) => {
        const input = e.target;
        if (input && input.id === 'person_pic') {
            window.readURL(input);
        }
    });

    document.addEventListener('click', async (e) => {
        const removeBtn = e.target && e.target.closest ? e.target.closest('[data-remove-photo-btn]') : null;
        if (!removeBtn || removeBtn.__cardvalDeletingPhoto) return;

        const confirmMsg = removeBtn.getAttribute('data-confirm-message') || 'هل أنت متأكد من حذف صورة هذا الشخص؟';
        if (!window.confirm(confirmMsg)) return;

        const form = removeBtn.closest('form') || document;
        const fileInput = form.querySelector('input[type="file"][name="person_pic"]');
        const preview = form.querySelector('#pp_preview') || document.getElementById('pp_preview');
        const savedPhoto = preview ? String(preview.dataset.savedPhoto || '').trim() : '';
        const printBtn = form.querySelector('[data-print-btn]');
        const traderUuid = String(
            removeBtn.dataset.traderUuid || (printBtn && printBtn.dataset.traderUuid) || ''
        ).trim();

        // If no photo is saved in DB yet (only an unsaved local file selection), clear locally immediately
        if (!savedPhoto || !traderUuid) {
            if (fileInput) fileInput.value = '';
            if (preview) preview.src = '/templates/avatar_placeholder.png';
            removeBtn.style.display = 'none';
            return;
        }

        removeBtn.__cardvalDeletingPhoto = true;
        removeBtn.disabled = true;
        removeBtn.style.opacity = '0.65';
        startProgress();

        try {
            const res = await fetch('/api/traders/' + encodeURIComponent(traderUuid) + '/photo', {
                method: 'DELETE',
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'fetch'
                },
                credentials: 'same-origin'
            });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data || !data.success) {
                const errMsg = (data && data.error) ? data.error : 'حدث خطأ أثناء حذف الصورة.';
                if (form.tagName === 'FORM') showMemberFormFeedback(form, errMsg, true);
                return;
            }

            invalidateClientNavCache();
            if (fileInput) fileInput.value = '';
            if (preview) {
                preview.dataset.savedPhoto = '';
                preview.src = '/templates/avatar_placeholder.png';
            }
            removeBtn.style.display = 'none';

            const returnLink = form.querySelector('a[data-return-link]');
            const backLabel = data.backLabel || (form.getAttribute && form.getAttribute('data-back-label')) || '';
            if (returnLink && backLabel) {
                returnLink.textContent = backLabel;
            }
            if (form.tagName === 'FORM') {
                showMemberFormFeedback(form, data.message || 'تم حذف الصورة بنجاح', false);
            }
        } catch (_) {
            if (form.tagName === 'FORM') {
                showMemberFormFeedback(form, 'تعذر الاتصال بالخادم أثناء حذف الصورة.', true);
            }
        } finally {
            removeBtn.__cardvalDeletingPhoto = false;
            removeBtn.disabled = false;
            removeBtn.style.opacity = '';
            finishProgress();
        }
    });

    // Lazy Print Modal Loader
    function ensureCardModalCss() {
        if (document.querySelector('link[href*="/css/cardModal.css"]')) {
            return Promise.resolve();
        }
        if (cardModalCssPromise) return cardModalCssPromise;
        cardModalCssPromise = new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = '/css/cardModal.css?v=10';
            link.onload = () => resolve();
            link.onerror = () => {
                cardModalCssPromise = null;
                link.remove();
                resolve();
            };
            document.head.appendChild(link);
        });
        return cardModalCssPromise;
    }

    function ensureCardModalJs() {
        if (typeof window.__realOpenPrintModal === 'function') {
            return Promise.resolve();
        }
        if (cardModalJsPromise) return cardModalJsPromise;
        cardModalJsPromise = new Promise((resolve, reject) => {
            const modalAssetRev = document.getElementById('printModal')?.dataset?.assetRev || '29';
            const modalScriptSrc = '/js/cardModal.js?v=' + encodeURIComponent(modalAssetRev);
            const script = document.createElement('script');
            script.src = modalScriptSrc;
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => {
                cardModalJsPromise = null;
                reject(new Error('Failed to load ' + modalScriptSrc));
            };
            document.head.appendChild(script);
        });
        return cardModalJsPromise;
    }

    if (typeof window.__realOpenPrintModal !== 'function') {
        let lazyModalToken = 0;

        if (typeof window.closePrintModal !== 'function') {
            window.closePrintModal = function () {
                lazyModalToken++;
                const modalEl = document.getElementById('printModal');
                if (modalEl) {
                    modalEl.style.display = 'none';
                    modalEl.classList.add('hidden');
                }
            };
        }

        const lazyOpenPrintModal = async function (traderId, uuid, options) {
            const token = ++lazyModalToken;
            const modalEl = document.getElementById('printModal');
            const titleEl = document.getElementById('modalTitle');
            const isArUi = String(document.documentElement.lang || 'ar').toLowerCase().startsWith('ar');
            if (modalEl) {
                modalEl.style.display = 'block';
                modalEl.classList.remove('hidden');
            }
            if (titleEl) {
                titleEl.innerText = isArUi ? 'جاري تحميل أداة الطباعة...' : 'Loading print tool...';
            }

            try {
                await Promise.all([ensureCardModalCss(), ensureCardModalJs()]);
                if (token !== lazyModalToken) return;
                if (typeof window.__realOpenPrintModal === 'function') {
                    return window.__realOpenPrintModal(traderId, uuid, options);
                }
                if (typeof window.openPrintModal === 'function' && window.openPrintModal !== lazyOpenPrintModal) {
                    return window.openPrintModal(traderId, uuid, options);
                }
            } catch (err) {
                if (token === lazyModalToken && titleEl) {
                    titleEl.innerText = isArUi ? 'تعذر تحميل أداة الطباعة' : 'Failed to load print tool';
                }
            }
        };

        window.openPrintModal = lazyOpenPrintModal;
    }

    // Reopen pending print modal automatically after an asset-revision reload
    try {
        const rawPending = sessionStorage.getItem('cardval_pending_modal');
        if (rawPending) {
            sessionStorage.removeItem('cardval_pending_modal');
            const pending = JSON.parse(rawPending);
            if (pending && Date.now() - Number(pending.ts || 0) < 15000 && typeof window.openPrintModal === 'function') {
                setTimeout(() => {
                    window.openPrintModal(pending.traderId || '', pending.uuid || '', pending.options || {});
                }, 0);
            }
        }
    } catch (_) {}
})();
