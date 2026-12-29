import { normalizeName, normalizeRj, type ParsedItem, type ParsedName } from '../../model'
import { clean, getHref, imageUrl, parseLinks } from '../utils'

function circles(root: Document | Element, pageUrl: string) {
    return parseLinks(root.querySelectorAll('.post-meta-span-category a'), pageUrl)
        .filter(entry => !/^(?:n?sfw|requested)\b/i.test(entry.name) && !entry.url?.includes('/category/rating/'))
}

function parseVoices(root: Document | Element, pageUrl: string): ParsedName[] {
    const labels = [...root.querySelectorAll('p')].map(p => clean(p.textContent))
        .filter(text => /^cv\s*[:：]/i.test(text))
        .flatMap(text => text.replace(/^cv\s*[:：]\s*/i, '').split(/[,、，]/))
        .map(clean).filter(Boolean)

    const tags = parseLinks(root.querySelectorAll('p.post-tags a'), pageUrl).map(tag => {
        const label = tag.name.replace(/^cv\s*[:：]\s*/i, '')
        const pair = label.match(/^(.+?)\s*【([^】]+)】$/)
        return { name: clean(pair?.[2] ?? label), alias: clean(pair?.[1]), url: tag.url }
    })
    return labels.map(label => {
        const matches = tags.filter(tag => [tag.name, tag.alias].some(part => normalizeName(part) === normalizeName(label)))
        if (matches.length !== 1) return { name: label }
        const { name, alias, url } = matches[0]
        return { name, ...(alias && { aliases: [alias] }), ...(url && { url }) }
    })
}

function parseEntry(root: Document | Element, pageUrl: string, detail: boolean): ParsedItem | undefined {
    const titleElement = root.querySelector(detail ? 'h1.page-title' : '.entry-title a')
    const url = detail ? pageUrl : getHref(titleElement, pageUrl)
    const text = [...root.querySelectorAll(detail ? '.entry-content p' : 'p')].map(p => p.textContent).join('\n')
    const rj = normalizeRj(text.match(/RJ Code\s*[:：]\s*(RJ\d+)\b/i)?.[1] ?? text.match(/\[(RJ\d+)\]/i)?.[1] ?? '')
    if (!url || !rj) return
    const title = clean(titleElement?.textContent)
    const cover = imageUrl(root.querySelector(detail ? '#img_cover_thumbnail img, .entry-content img.lazy' : 'img.lazy, .op-square img'), pageUrl)
    return {
        rj, source: { siteId: 'japaneseasmr', url },
        ...(title && { title }), ...(cover && { cover }),
        circle: circles(root, pageUrl), cv: parseVoices(root, pageUrl),
    }
}

export function parseJapaneseAsmr(doc: Document, pageUrl: string) {
    if (doc.querySelector('#cleanp_audio, .entry-content')) {
        const entry = parseEntry(doc, pageUrl, true)
        if (entry) return entry
    }
    const cards = [...doc.querySelectorAll('.entry-preview-wrapper')]
    if (!cards.length && !doc.querySelector('.site-archive-posts, .no-results, .search-no-results')) return
    return cards.flatMap(card => parseEntry(card, pageUrl, false) ?? [])
}
