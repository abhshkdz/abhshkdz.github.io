// Only magnify in the two-column layout, with a mouse or other hover pointer.
const desktop = matchMedia('(min-width: 561px) and (hover: hover) and (pointer: fine)');
const overlay = document.createElement('div');
overlay.setAttribute('aria-hidden', 'true');
overlay.innerHTML = `
    <div class="figure-mask"><div class="figure-lens"></div></div>
    <div class="figure-detail"><img alt=""></div>`;
const mask = overlay.querySelector('.figure-mask');
const lens = overlay.querySelector('.figure-lens');
const detail = overlay.querySelector('.figure-detail');
const enlarged = detail.querySelector('img');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

let timer, active, pointer;
function hidePreview() {
    clearTimeout(timer);
    timer = active = null;
    mask.hidden = true;
    detail.classList.remove('visible');
}

function pan() {
    const { rect, width, height, zoom } = active;
    const x = clamp(pointer.clientX - rect.left - width / 2, 0, rect.width - width);
    const y = clamp(pointer.clientY - rect.top - height / 2, 0, rect.height - height);
    lens.style.transform = `translate(${x}px, ${y}px)`;
    enlarged.style.transform = `translate(${-x * zoom}px, ${-y * zoom}px)`;
}

function showPreview(image) {
    timer = null;
    // The lens needs the final coordinates even if the paper is still sliding in.
    const paper = image.closest('.pub');
    paper.getAnimations().find(animation => animation.animationName === 'block-in')?.finish();
    const rect = image.getBoundingClientRect();
    if (!image.naturalWidth || pointer.clientX < rect.left || pointer.clientX > rect.right ||
        pointer.clientY < rect.top || pointer.clientY > rect.bottom) return;

    const text = paper.querySelector('.pub-body').getBoundingClientRect();
    const width = text.width;
    const height = Math.min(width * .82, innerHeight - 24);
    if (height <= 0 || text.left < rect.right) return;

    // Preserve the thumbnail crop. Very wide diagrams need extra zoom to fill the preview.
    const { objectFit, objectPosition } = getComputedStyle(image);
    const zoom = Math.max(objectFit === 'cover' ? 2.3 : 3.8, width / rect.width, height / rect.height);
    active = { rect, width: width / zoom, height: height / zoom, zoom };
    enlarged.src = image.currentSrc;
    Object.assign(enlarged.style, {
        width: `${rect.width * zoom}px`, height: `${rect.height * zoom}px`, objectFit, objectPosition,
    });
    const top = clamp(rect.top + (rect.height - height) / 2, 12, innerHeight - height - 12);
    Object.assign(detail.style, {
        width: `${width}px`, height: `${height}px`, left: `${text.left}px`, top: `${top}px`,
    });
    Object.assign(mask.style, {
        width: `${rect.width}px`, height: `${rect.height}px`, left: `${rect.left}px`, top: `${rect.top}px`,
    });
    lens.style.width = `${active.width}px`;
    lens.style.height = `${active.height}px`;
    mask.hidden = false;
    pan();
    detail.classList.add('visible');
}

function track(event) {
    if (event.pointerType === 'touch' || event.buttons) return;
    pointer = event;
    if (active) pan();
    else if (!timer) timer = setTimeout(showPreview, 90, event.currentTarget);
}

function enablePreview() {
    if (!desktop.matches) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    hidePreview();
    document.body.append(overlay);
    for (const image of document.querySelectorAll('.pub-fig img:not([src$=".gif"])')) {
        image.addEventListener('pointermove', track, options);
        image.addEventListener('pointerleave', hidePreview, options);
        image.addEventListener('pointercancel', hidePreview, options);
    }
    window.addEventListener('scroll', () => { if (active) hidePreview(); }, options);
    window.addEventListener('resize', hidePreview, options);
    window.addEventListener('blur', hidePreview, options);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') hidePreview();
    }, options);
    desktop.addEventListener('change', () => {
        controller.abort();
        hidePreview();
        overlay.remove();
    }, { once: true });
}

desktop.addEventListener('change', enablePreview);
enablePreview();
