// Run in the head so even a partially downloaded page starts in the right state.
(async function () {
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    const animate = motion.matches && 'IntersectionObserver' in window;
    const classes = document.documentElement.classList;
    if (animate) {
        classes.add('preparing-entrance');
        // If the page is already being read, don't swap fonts or replay the entrance.
        const skip = () => {
            if (document.fonts?.status === 'loading') classes.replace('preparing-entrance', 'use-system-fonts');
            else classes.remove('preparing-entrance');
        };
        setTimeout(skip, 1200);
        document.addEventListener('focusin', skip, {once: true});
        motion.addEventListener('change', skip, {once: true});
    }

    const prose = import("/js/justify-prose.js?v={{ site.time | date: '%s' }}").catch(() => null);
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once: true}));
    // WebKit can hold fonts.ready until unrelated images and scripts finish.
    // Wait only for the font subsets used by the text on this page.
    const font = getComputedStyle(document.body).font;
    const text = document.querySelector('.layout').textContent;
    const [module] = await Promise.all([prose, document.fonts.load(font, text).catch(() => null)]);
    if (animate && !classes.contains('preparing-entrance')) return;

    // Prepare the lines and switch to per-block styles in one frame.
    classes.remove('preparing-entrance');
    module?.justifyProse();
    if (!animate) return;

    // Animate one unit at a time. Keep a paper's figure and description together.
    const blocks = document.querySelectorAll(`
        .site-header, h1.content:not(:empty), .excerpt, .when, .share, .entries > li,
        .home-section > h2, .section-body > :is(p, .pub, .pub-body),
        .talkd, .talkt, .pressdiv > a,
        .post-content > :not(.home-section, .row, ul, ol, hr, script, style),
        .post-content > :is(ul, ol) > li, .art-page .post-content > .row p
    `);

    // Times are in milliseconds before the shared CSS speed adjustment.
    const stepMs = 100;
    const gapMs = 20;

    function finish(block) {
        block.removeAttribute('data-entrance');
        block.style.removeProperty('--entrance-delay');
        block.style.removeProperty('--entrance-elapsed');
        block.style.removeProperty('--sweep-time');
    }

    function start({target, boundingClientRect}, delay, rowStep) {
        observer.unobserve(target);
        target.style.setProperty('--entrance-delay', delay + 'ms');
        const media = target.matches('.pub, .pub-body') || (target.matches('p') && target.querySelector('img, video'));
        target.dataset.entrance = media ? 'media' : 'playing';

        // Pair the section label with its first item.
        if (target.matches('.home-section > h2')) return 0;
        if (target.matches('.site-header')) return stepMs;
        if (!media && !target.matches('p:not([class]), p.pub-intro')) return rowStep;

        // Use displayed area for images and cards, character count for prose.
        const {width, height} = boundingClientRect;
        const sweep = media
            ? Math.min(420, Math.round(width * height / 800))
            : Math.min(200, target.textContent.length * 0.45);
        target.style.setProperty('--sweep-time', sweep + 'ms');
        return media ? Math.min(160, sweep + gapMs) : sweep + gapMs;
    }

    const observer = new IntersectionObserver(entries => {
        const visible = entries.filter(entry => entry.isIntersecting && entry.target.dataset.entrance === 'pending');
        if (!visible.length) return;
        // Shorten the stagger for a screenful of rows.
        const rowStep = Math.min(stepMs, 400 / visible.length);
        let delay = 0;
        for (const entry of visible) delay += start(entry, delay, rowStep);
    });

    for (const block of blocks) {
        if (block.matches(':focus-within')) continue;
        if (!block.textContent.trim() && !block.querySelector('img, video, iframe')) continue;
        block.dataset.entrance = 'pending';
        observer.observe(block);
    }

    document.addEventListener('animationend', event => {
        if (event.animationName === 'block-in') finish(event.target);
    });
    document.addEventListener('focusin', event => {
        const block = event.target.closest('[data-entrance]');
        if (!block) return;
        if (block.dataset.entrance === 'pending') observer.unobserve(block);
        finish(block);
    });
    motion.addEventListener('change', () => {
        observer.disconnect();
        document.querySelectorAll('[data-entrance]').forEach(finish);
    }, {once: true});
})();
