// fast-justify 0.0.1, served locally with the rest of the static site.
import { breakLines, prepare } from './vendor/fast-justify/index.js';

const canvas = document.createElement('canvas').getContext('2d');

function prepareParagraph(paragraph) {
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    const parts = [];
    let offset = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.data;
        if (!text) continue;

        const style = getComputedStyle(node.parentElement);
        parts.push({
            node,
            text,
            start: offset,
            end: offset + text.length,
            style: {
                font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
                letterSpacing: parseFloat(style.letterSpacing) || 0,
            },
            wrapper: document.createElement('span'),
        });
        offset += text.length;
    }

    if (!paragraph.textContent.trim()) return;

    const prepared = prepare(parts, (text, style) => {
        canvas.font = style.font;
        canvas.letterSpacing = `${style.letterSpacing}px`;
        return canvas.measureText(text).width;
    });

    // Keep words intact so the renderer only needs to insert line breaks.
    prepared.hyphenation = undefined;
    const restore = () => {
        paragraph.removeAttribute('data-justified');
        for (const { node, wrapper } of parts) wrapper.replaceWith(node);
    };

    return (width) => {
        const { lines } = breakLines(prepared, width, { hangPunctuation: 0, hangQuotes: 0 });
        if (lines.length < 2 || lines.some((line) => line.residual < -1)) {
            restore();
            return;
        }

        // Split each text node at the chosen breaks without splitting its link or emphasis.
        const entranceState = paragraph.dataset.entrance;
        let lineIndex = 0;
        for (const { node, text, start, end, style, wrapper } of parts) {
            const fragment = document.createDocumentFragment();
            let position = start;
            while (position < end) {
                const line = lines[lineIndex];
                const nextStart = prepared.starts[lines[lineIndex + 1]?.start] ?? offset;
                const pieceEnd = Math.min(end, nextStart);
                const piece = document.createElement('span');
                piece.textContent = text.slice(position - start, pieceEnd - start);
                // Give all fragments on the same line the same reveal time, including links.
                if (entranceState) piece.style.setProperty('--line-start', prepared.starts[line.start] / offset);
                piece.style.wordSpacing = `${line.wordSpacing}px`;
                piece.style.letterSpacing = `${style.letterSpacing + line.letterSpacing}px`;
                fragment.append(piece);
                if (pieceEnd === nextStart && !line.isLast) {
                    fragment.append(document.createElement('br'));
                    lineIndex++;
                }
                position = pieceEnd;
            }
            wrapper.replaceChildren(fragment);
            if (node.parentNode) node.replaceWith(wrapper);
        }

        // Fonts can finish loading after the entrance has already started.
        if (entranceState === 'playing') {
            const entrance = paragraph.getAnimations().find(a => a.animationName === 'block-in');
            if (entrance) paragraph.style.setProperty('--entrance-elapsed', entrance.currentTime + 'ms');
        }
        paragraph.setAttribute('data-justified', '');
        if (paragraph.scrollWidth > paragraph.clientWidth + 1) restore();
    };
}

async function justifyProse() {
    if (!canvas || !('letterSpacing' in canvas) || !('ResizeObserver' in window)) return;

    await document.fonts.ready;
    const layouts = new Map();
    const observer = new ResizeObserver((entries) => {
        for (const { target, contentRect: { width } } of entries) {
            const layout = layouts.get(target);
            if (width <= 0 || width === layout.width) continue;
            layout.width = width;
            requestAnimationFrame(() => layout.render(width));
        }
    });

    const paragraphs = document.querySelectorAll(
        ':is(.post-content, .section-body) > :is(p:not([class]), p.pub-intro)'
    );
    for (const paragraph of paragraphs) {
        if (paragraph.querySelector(':not(a, b, strong, i, em)')) continue;
        const render = prepareParagraph(paragraph);
        if (!render) continue;
        layouts.set(paragraph, { render });
        observer.observe(paragraph);
    }
}

justifyProse();
