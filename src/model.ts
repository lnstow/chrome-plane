export interface Source {
    siteId: string
    url: string
}

export interface CardTypeItem {
    type: 'item'
    key: string
    title: string
    cover: string
    circle: string[]
    cv: string[]
    sources: Source[]
    lastViewedAt?: number
    viewCount: number
}

interface ListBase {
    type: 'list'
    key: string
    title: string
    previewImgs: string[]
}

export type CreditKind = 'cv' | 'circle'

export interface CrossSiteList extends ListBase {
    kind: CreditKind
    aliases: string[]
    sources: Source[]
}

export interface SiteList extends ListBase {
    kind: 'site'
    source: Source
}

export type CardTypeList = CrossSiteList | SiteList
export type CardType = CardTypeItem | CardTypeList
export type HistoryEntry = Pick<CardType, 'type' | 'key'>

// 解析结果只描述本次观察到的字段，不包含清单或观看状态。
export interface ParsedName {
    name: string
    aliases?: string[]
    url?: string
}

export interface ParsedItem {
    rj: string
    source: Source
    title?: string
    cover?: string
    circle?: ParsedName[]
    cv?: ParsedName[]
}

export function normalizeRj(value: string): string {
    const code = value.trim().toUpperCase()
    return /^RJ\d+$/.test(code) ? code : ''
}

export function normalizeName(value: string): string {
    return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}
