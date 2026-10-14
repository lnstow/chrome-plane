import type { CardTypeItem } from '../../model';
import { dateStr, getHref, relativeUrl } from '../utils';

function parseCategories(root: Document | Element, pageUrl: string): CardTypeItem['info'][number]['tag'] {
    return Array.from(root.querySelectorAll<HTMLAnchorElement>('.post-meta-span.post-meta-span-category a'))
        .map((a) => ({ label: a.textContent.trim(), url: relativeUrl(getHref(a, pageUrl), pageUrl) }))
        .filter((tag) => !tag.label.includes('SFW') && !tag.label.includes('Requested'));
}

function parseJapaneseAsmrItem(doc: Document, pageUrl: string): CardTypeItem | undefined {
    const paragraphs = Array.from(doc.querySelectorAll('.entry-content p'));
    const key = paragraphs
        .map((p) => p.textContent.match(/RJ Code:\s*(RJ\d+)\b/)?.[1])
        .find(Boolean);
    if (!key) return;

    const tags = Array.from(doc.querySelectorAll<HTMLAnchorElement>('p.post-meta.post-tags a')).map((a) => {
        const text = a.textContent.replace(/\s+/g, ' ').trim();
        return {
            text,
            label: text.match(/【([^】]+)】/)?.[1].trim() || text,
            url: relativeUrl(getHref(a, pageUrl), pageUrl),
        };
    });
    const voices = (paragraphs.find((p) => /^\s*CV\s*[:：]/i.test(p.textContent))?.textContent ?? '')
        .replace(/^\s*CV\s*[:：]\s*/i, '')
        .split(/[,、，]/)
        .map((name) => name.trim())
        .filter(Boolean);
    const cv = voices.map((name) => {
        const tag = tags.find((tag) => tag.text.toLowerCase().includes(name.toLowerCase()));
        if (!tag) return { label: name, url: '' };
        return { label: tag.label, url: tag.url };
    });

    return {
        key,
        title: '',
        type: 'item',
        updateDate: dateStr(),
        updateCount: 1,
        cover: '',
        info: [{
            url: pageUrl,
            tag: [
                ...parseCategories(doc, pageUrl),
                ...cv,
            ],
        }],
    };
}

export function parseJapaneseAsmr(doc: Document = document, pageUrl = location.href): CardTypeItem[] | CardTypeItem | undefined {
    if (doc.querySelector('#cleanp_audio') !== null) {
        // 进入详情页面，拦截链接点击，解析详情数据
        doc.addEventListener('click', (event) => {
            if (event.target instanceof Element && event.target.matches('a')) {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation();
                console.log('拦截到了动态生成的按钮点击！');
            }
        }, true);
        return parseJapaneseAsmrItem(doc, pageUrl);
    }

    const data: CardTypeItem[] = [];
    const list = doc.querySelectorAll('div.entry-preview-wrapper.clearfix');
    list.forEach((item) => {
        let cv: CardTypeItem['info'][number]['tag'] = [];
        let rj = '';
        item.querySelectorAll('p').forEach((p) => {
            if (p.textContent.includes('CV: ')) {
                cv = p.textContent.substring(4).split(', ').map((label) => ({ label, url: '' }));
            }
            const rjMatch = p.textContent.match(/\[(RJ\d+)\]/)
                ?? p.textContent.match(/RJ Code:\s*(RJ\d+)\b/);
            if (rjMatch) {
                rj = rjMatch[1];
            }
        });

        const link = item.querySelector<HTMLAnchorElement>('.entry-title > a')!;
        data.push({
            key: rj,
            title: '',
            type: 'item',
            updateDate: dateStr(),
            updateCount: 1,
            cover: item.querySelector('img.lazy')!.getAttribute('data-src')!,
            info: [{
                url: getHref(link, pageUrl),
                tag: [
                    ...parseCategories(item, pageUrl),
                    ...cv,
                ],
            }],
        });
    });
    return data;
}
