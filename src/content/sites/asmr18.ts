import { normalizeRj, type ParsedItem } from '../../model'
import { absoluteUrl, clean, getHref, imageUrl, parseLinks } from '../utils'

export function parseAsmr18(doc: Document, pageUrl: string): ParsedItem | ParsedItem[] | undefined {
    const detail = doc.querySelector('#post-data')
    if (detail) {
        const rj = normalizeRj(new URL(pageUrl).pathname.match(/\bRJ\d+\b/i)?.[0]
            ?? detail.querySelector('.tab_item')?.textContent ?? '')
        if (!rj) return
        const tags = parseLinks(detail.querySelectorAll('#post-tag a[rel~="tag"]'), pageUrl)
        const links = (path: string) => tags
            .filter(entry => entry.url && new URL(entry.url).pathname.startsWith(path))
        return {
            rj, source: { siteId: 'asmr18', url: pageUrl },
            title: clean(detail.querySelector('h1')?.textContent),
            cover: absoluteUrl(detail.querySelector('video[poster]')?.getAttribute('poster'), pageUrl),
            cv: links('/cv/'), circle: links('/circle/'),
        }
    }
    const main = doc.querySelector('#main')
    if (!main || (!main.querySelector('.post-list') && !doc.querySelector('.page-h'))) return
    const items = new Map<string, ParsedItem>()
    for (const image of main.querySelectorAll('.post-list a .post-list-image')) {
        const anchor = image.closest('a')
        const url = getHref(anchor, pageUrl)
        if (!url) continue
        const img = image.querySelector('img')
        const cover = imageUrl(img, pageUrl)
        const rj = normalizeRj(new URL(url).pathname.match(/\bRJ\d+\b/i)?.[0] ?? cover?.match(/\bRJ\d+/i)?.[0] ?? '')
        if (rj && !items.has(rj)) items.set(rj, {
            rj, source: { siteId: 'asmr18', url }, cover,
            title: clean(anchor?.querySelector('span')?.textContent || img?.getAttribute('alt')),
        })
    }
    return [...items.values()]
}
