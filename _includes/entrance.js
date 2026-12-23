// Run inline after the markup so there's no extra request before the first reveal.
(function () {
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    if (!motion.matches || !('IntersectionObserver' in window)) return;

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
