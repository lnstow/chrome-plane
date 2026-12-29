import { normalizeName, normalizeRj } from './model'
import type {
    CardType, CardTypeItem, CardTypeList, CreditKind, CrossSiteList,
    HistoryEntry, ParsedItem, ParsedName, SiteList, Source,
} from './model'
import { canonicalUrl, pageUrl } from './sites'

export interface LibraryData {
    items: Map<string, CardTypeItem>
    lists: Map<string, CardTypeList>
    history: HistoryEntry[]
}

function unique(values: string[]) {
    return [...new Set(values)]
}

function mergeSources(sources: Source[], source: Source) {
    return sources.some(s => s.siteId === source.siteId && s.url === source.url)
        ? sources : [...sources, source]
}

function names(list: CrossSiteList) {
    return [list.title, ...list.aliases]
}

function isJapanese(value: string) {
    return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value)
}

function sameEntry(a: HistoryEntry, b: HistoryEntry) {
    return a.type === b.type && a.key === b.key
}

// 一次操作使用一份新快照。仅替换发生变化的对象，方便 IndexedDB 增量写入。
export class Library implements LibraryData {
    items: Map<string, CardTypeItem>
    lists: Map<string, CardTypeList>
    history: HistoryEntry[]
    private byName = new Map<string, Set<string>>()
    private byLink = new Map<string, string>()

    constructor(data?: LibraryData) {
        this.items = new Map(data?.items)
        this.lists = new Map(data?.lists)
        this.history = data?.history ?? []
        for (const list of this.lists.values()) {
            if (list.kind !== 'site') this.index(list)
        }
    }

    private index(list: CrossSiteList) {
        for (const label of names(list)) {
            const key = list.kind + ':' + normalizeName(label)
            const ids = this.byName.get(key) ?? new Set<string>()
            ids.add(list.key)
            this.byName.set(key, ids)
        }
        for (const source of list.sources) this.byLink.set(list.kind + ':' + source.url, list.key)
    }

    get(entry: HistoryEntry) {
        return entry.type === 'item' ? this.items.get(entry.key) : this.lists.get(entry.key)
    }

    // 窗口存续期间，双语别名可能让原来的署名列表并入另一张卡片。
    listForPage(key: string, url: string) {
        const list = this.lists.get(key)
        if (list) return list
        const kind = key.split(':', 1)[0]
        const linked = this.byLink.get(kind + ':' + url)
        return linked ? this.lists.get(linked) : undefined
    }

    add({ type, key }: CardType) {
        const entry = { type, key }
        this.history = [entry, ...this.history.filter(other => !sameEntry(entry, other))]
    }

    remove(entry: HistoryEntry) {
        this.history = this.history.filter(other => !sameEntry(entry, other))
        if (entry.type === 'item') this.items.delete(entry.key)
        else if (this.lists.get(entry.key)?.kind === 'site') this.lists.delete(entry.key)
    }

    viewed(key: string, time = Date.now()) {
        const item = this.items.get(key)
        if (item) this.items.set(key, { ...item, lastViewedAt: time, viewCount: item.viewCount + 1 })
    }

    // 名称仅在同类列表中匹配。同站不同链接视作同名歧义，避免错误合并。
    private matches(kind: CreditKind, parsed: ParsedName, siteId: string) {
        const url = parsed.url && pageUrl(parsed.url)
        const linked = url && this.byLink.get(kind + ':' + url)
        const ids = new Set<string>()
        if (linked) ids.add(linked)
        for (const label of [parsed.name, ...parsed.aliases ?? []]) {
            const found = this.byName.get(kind + ':' + normalizeName(label))
            if (!found) continue
            const candidates = [...found].filter(id => {
                const list = this.lists.get(id)
                if (!list || list.kind === 'site') return false
                const local = list.sources.filter(source => source.siteId === siteId)
                return !url || !local.length || local.some(source => source.url === url)
            })
            if (candidates.length === 1) ids.add(candidates[0])
            else if (!url) {
                const pending = candidates.filter(id => !this.credit(id)?.sources.length)
                if (pending.length === 1) ids.add(pending[0])
            }
        }
        return [...ids].map(id => this.credit(id)!)
    }

    credit(id: string) {
        const list = this.lists.get(id)
        return list?.kind !== 'site' ? list : undefined
    }

    // 左侧临时卡片可以使用全局别名，不会因此保存作品。
    lookup(kind: CreditKind, parsed: ParsedName, siteId: string) {
        return this.matches(kind, parsed, siteId)[0]
    }

    private combineLists(kind: CreditKind, from: CrossSiteList, to: string) {
        this.lists.delete(from.key)
        for (const name of names(from)) this.byName.get(kind + ':' + normalizeName(name))?.delete(from.key)
        for (const [key, item] of this.items) {
            if (!item[kind].includes(from.key)) continue
            this.items.set(key, { ...item, [kind]: unique(item[kind].map(id => id === from.key ? to : id)) })
        }
        // 替换引用时保留两张历史卡中更靠前的位置。
        let seen = false
        this.history = this.history.flatMap(entry => {
            if (entry.type !== 'list' || (entry.key !== from.key && entry.key !== to)) return [entry]
            if (seen) return []
            seen = true
            return [{ type: 'list' as const, key: to }]
        })
    }

    resolve(kind: CreditKind, parsed: ParsedName, siteId: string, cover?: string): CrossSiteList {
        const matches = this.matches(kind, parsed, siteId)
        const current = matches[0]
        const key = current?.key ?? kind + ':' + crypto.randomUUID()
        let sources = current?.sources ?? []
        for (const other of matches.slice(1)) {
            this.combineLists(kind, other, key)
            for (const source of other.sources) sources = mergeSources(sources, source)
        }
        if (parsed.url) sources = mergeSources(sources, { siteId, url: pageUrl(parsed.url) })

        const labels = new Map<string, string>()
        for (const value of [...matches.flatMap(names), parsed.name, ...parsed.aliases ?? []]) {
            const normalized = normalizeName(value)
            if (normalized && !labels.has(normalized)) labels.set(normalized, value.trim())
        }
        const all = [...labels.values()]
        const title = all.find(isJapanese) ?? all[0]
        const aliases = all.filter(label => label !== title)
        const preview = matches.find(list => list.previewImgs.length)?.previewImgs
        if (matches.length === 1 && sources === current.sources && title === current.title
            && aliases.length === current.aliases.length && (preview || !cover)) return current

        const list: CrossSiteList = {
            type: 'list', kind, key, title, aliases, sources,
            previewImgs: preview ?? (cover ? [cover] : []),
        }
        this.lists.set(key, list)
        this.index(list)
        return list
    }

    // 解析页面只补全已有作品。只有左侧加入操作才创建作品和移动清单位置。
    merge(parsed: ParsedItem, add = false) {
        const key = normalizeRj(parsed.rj)
        if (!key || (!add && !this.items.has(key))) return
        const source = { siteId: parsed.source.siteId, url: canonicalUrl(parsed.source.url) }
        const credits = (kind: CreditKind) => (parsed[kind] ?? [])
            .filter(entry => entry.name.trim())
            .map(entry => this.resolve(kind, entry, source.siteId, parsed.cover).key)
        const circle = credits('circle')
        const cv = credits('cv')
        // 别名合并可能已经重写了已有作品的引用，须在解析署名后读取。
        const prev = this.items.get(key)
        const title = prev?.title || parsed.title?.trim() || ''
        const cover = prev?.cover || parsed.cover || ''
        const sources = mergeSources(prev?.sources ?? [], source)
        let item = prev
        if (!prev || prev.title !== title || prev.cover !== cover || sources !== prev.sources
            || circle.some(id => !prev.circle.includes(id)) || cv.some(id => !prev.cv.includes(id))) {
            item = {
                type: 'item', key, title, cover, sources,
                circle: unique([...(prev?.circle ?? []), ...circle].filter(id => this.lists.has(id))),
                cv: unique([...(prev?.cv ?? []), ...cv].filter(id => this.lists.has(id))),
                viewCount: prev?.viewCount ?? 0, lastViewedAt: prev?.lastViewedAt,
            }
            this.items.set(key, item)
        }
        if (add && item) this.add(item)
    }

    recordSiteList(list: SiteList) {
        const existing = this.lists.get(list.key)
        if (!existing) this.lists.set(list.key, list)
        this.add(list)
    }

    updatePreview(key: string, items: ParsedItem[]) {
        const list = this.lists.get(key)
        const previewImgs = items.flatMap(item => item.cover ? [item.cover] : []).slice(0, 3)
        if (list && previewImgs.length) this.lists.set(key, { ...list, previewImgs })
    }
}
