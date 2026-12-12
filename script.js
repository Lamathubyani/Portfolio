(() => {
    'use strict';

    const $ = (selector, scope = document) => scope.querySelector(selector);
    const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
    const root = document.documentElement;

    /* Mobile menu */
    const menuBtn = $('#menu-btn');
    const mobileMenu = $('#mobile-menu');

    const setMenu = (open) => {
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        mobileMenu.classList.toggle('open', open);
        mobileMenu.inert = !open;
        document.body.classList.toggle('menu-open', open);
    };

    menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
    $$('#mobile-menu a').forEach((link) => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    window.matchMedia('(min-width: 900px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

    /* Theme toggle */
    const themeBtn = $('#theme-toggle');
    const themeMeta = $('meta[name="theme-color"]');

    const syncThemeUI = () => {
        const dark = root.classList.contains('dark');
        themeBtn.setAttribute('aria-pressed', String(dark));
        themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
        if (themeMeta) themeMeta.setAttribute('content', dark ? '#0B1311' : '#F7F7F3');
    };

    const readStoredTheme = () => {
        try { return localStorage.getItem('theme'); } catch (e) { return null; }
    };

    const setTheme = (dark, persist) => {
        root.classList.add('theme-transition');
        root.classList.toggle('dark', dark);
        if (persist) {
            try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) { /* storage unavailable */ }
        }
        syncThemeUI();
        window.setTimeout(() => root.classList.remove('theme-transition'), 350);
    };

    themeBtn.addEventListener('click', () => setTheme(!root.classList.contains('dark'), true));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!readStoredTheme()) setTheme(e.matches, false);
    });
    syncThemeUI();

    /* Header border on scroll */
    const header = $('#site-header');
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* Active section in the navigation */
    const navLinks = $$('.nav-links a');
    const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);

    if ('IntersectionObserver' in window && sections.length) {
        const spy = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                navLinks.forEach((a) => {
                    const active = a.getAttribute('href') === '#' + entry.target.id;
                    a.classList.toggle('is-active', active);
                    if (active) a.setAttribute('aria-current', 'true');
                    else a.removeAttribute('aria-current');
                });
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        sections.forEach((s) => spy.observe(s));
    }

    /* Scroll reveal */
    const items = $$('.reveal');
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
        items.forEach((el) => io.observe(el));
    } else {
        items.forEach((el) => el.classList.add('is-visible'));
    }

    /* Copy email */
    const copyBtn = $('#copy-btn');
    const copyLabel = $('#copy-btn-label');
    const email = $('#email-text').textContent.trim();

    const copied = () => {
        copyBtn.classList.add('is-copied');
        copyLabel.textContent = 'Copied';
        window.setTimeout(() => {
            copyBtn.classList.remove('is-copied');
            copyLabel.textContent = 'Copy';
        }, 2000);
    };

    const legacyCopy = () => {
        const field = document.createElement('textarea');
        field.value = email;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;opacity:0;top:0;';
        document.body.appendChild(field);
        field.select();
        try { if (document.execCommand('copy')) copied(); } catch (e) { /* ignore */ }
        field.remove();
    };

    copyBtn.addEventListener('click', () => {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(email).then(copied).catch(legacyCopy);
        } else {
            legacyCopy();
        }
    });
})();
