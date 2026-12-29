import type { ParsedItem } from '../../model'
import { getSite } from '../../sites'
import { parseAsmrOne } from './asmr-one'
import { parseAsmr18 } from './asmr18'
import { parseJapaneseAsmr } from './japaneseasmr'
import { parsePlaceholder } from './placeholder'

type PageData = ParsedItem[] | ParsedItem | undefined
type SiteParser = (doc: Document, pageUrl: string) => PageData

const parsers: Record<string, SiteParser> = {
    japaneseasmr: parseJapaneseAsmr,
    asmrOne: parseAsmrOne,
    asmr18: parseAsmr18,
}

export function parsePage(doc: Document = document, pageUrl = location.href): PageData {
    const site = getSite(pageUrl)
    return site ? parsers[site.id](doc, pageUrl) : parsePlaceholder()
}

export function hasNextPage(doc: Document, pageUrl: string) {
    switch (getSite(pageUrl)?.id) {
        case 'asmrOne':
            return !!doc.querySelector('.ant-pagination-next:not(.ant-pagination-disabled):not([aria-disabled="true"])')
        case 'asmr18':
            return !!doc.querySelector('a.nextpostslink, link[rel="next"]')
        default:
            return !!doc.querySelector('.pagination .next, link[rel="next"], a.next.page-numbers')
    }
}
