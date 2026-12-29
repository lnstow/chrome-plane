import type { ParsedName } from '../model'

export function clean(text?: string | null) {
    return text?.trim().replace(/\s+/g, ' ') ?? ''
}

export function absoluteUrl(value: string | null | undefined, base: string) {
    if (!value?.trim()) return undefined
    const url = URL.parse(value, base)
    return url && /^https?:$/.test(url.protocol) ? url.href : undefined
}

export function getHref(a: Element | null, base: string) {
    const url = absoluteUrl(a?.getAttribute('href'), base)
    return url && new URL(url).origin === new URL(base).origin ? url : undefined
}

export function parseLinks(anchors: Iterable<Element>, pageUrl: string): ParsedName[] {
    return Array.from(anchors).flatMap(a => {
        const name = clean(a.textContent)
        const url = getHref(a, pageUrl)
        return name ? [url ? { name, url } : { name }] : []
    })
}

export function imageUrl(img: Element | null, base: string) {
    return absoluteUrl(img?.getAttribute('data-src') || img?.getAttribute('src'), base)
}
