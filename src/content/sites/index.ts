import type { CardType, CardTypeItem } from '../../model';
import { parseJapaneseAsmr } from './japaneseasmr';
import { parsePlaceholder } from './placeholder';

// 数组上报列表，单个对象上报详情；undefined 不上报，空数组仍会上报。
type PageData = CardType[] | CardTypeItem | undefined;
type SiteParser = (doc: Document, pageUrl: string) => PageData;

const siteParsers: Partial<Record<string, SiteParser>> = {
    'japaneseasmr.com': parseJapaneseAsmr,
};

export function parsePage(doc: Document = document, pageUrl = location.href): PageData {
    const parser = siteParsers[new URL(pageUrl).hostname];
    return parser ? parser(doc, pageUrl) : parsePlaceholder(pageUrl);
}
