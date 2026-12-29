import { normalizeRj, type CreditKind, type ParsedItem } from '../../model'
import { onlineCreditUrl } from '../../sites'
import { clean, getHref, imageUrl } from '../utils'

function parseWork(root: Element, url: string, title: string): ParsedItem | undefined {
    const rj = normalizeRj(new URL(url).pathname.match(/^\/work\/(RJ\d+)\/?$/i)?.[1] ?? '')
    if (!rj) return
    // ASMR Online 的可点击署名是组件，点击后跳转到对应的精确搜索。
    const credits = (kind: CreditKind, selector: string) => [...root.querySelectorAll(selector)].flatMap(element => {
        const name = clean(element.textContent)
        return name ? [{ name, url: onlineCreditUrl(kind, name) }] : []
    })
    return {
        rj, source: { siteId: 'asmrOne', url }, title,
        cover: imageUrl(root.querySelector('.q-img img'), url),
        circle: credits('circle', '.text-subtitle1 .text-grey'),
        cv: credits('cv', '.bg-teal .q-chip__content'),
    }
}

export function parseAsmrOne(doc: Document, pageUrl: string): ParsedItem | ParsedItem[] | undefined {
    if (new URL(pageUrl).pathname.startsWith('/work/')) {
        const heading = doc.querySelector('h1.text-h6')
        const root = heading?.closest('.row')
        if (root) return parseWork(root, pageUrl, clean(heading?.textContent))
        return
    }
    const items = new Map<string, ParsedItem>()
    // 首页的热门推荐也使用 q-card，只有正式结果的外层有 RJ 标识。
    const entries = doc.querySelectorAll('.q-page [id^="RJ" i]')
    for (const root of entries) {
        const anchor = root.querySelector('a[href*="/work/"]')
        const url = getHref(anchor, pageUrl)
        if (!anchor || !url) continue
        const title = clean(root.querySelector('.text-h6 a')?.textContent || anchor.textContent)
        const work = parseWork(root, url, title)
        if (work) items.set(work.rj, work)
    }
    if (entries.length && entries.length > items.size) {
        const pending = [...entries].find(entry => !entry.querySelector('a[href*="/work/"]'))
        if (pending) {
            pending.scrollIntoView?.({ block: 'center' })
            return
        }
    }
    if (items.size) return [...items.values()]
    // 空结果会显示 END。加载过程中也会先渲染一份隐藏的 END。
    if ([...doc.querySelectorAll<HTMLElement>('.q-page .text-h6')].some(
        el => clean(el.textContent) === 'END' && el.style.display !== 'none',
    )) return []
}
