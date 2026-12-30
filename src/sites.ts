import type { Source, SiteList } from './model'

export const sites = [
    { id: 'japaneseasmr', title: 'JapaneseASMR', url: 'https://japaneseasmr.com/' },
    { id: 'asmr18', title: 'ASMR+18', url: 'https://asmr18.fans/boys/' },
    { id: 'asmrOne', title: 'ASMR Online', url: 'https://asmr.one/works' },
]

export function getSite(url: string) {
    const parsed = URL.parse(url)
    if (parsed?.protocol !== 'https:' || parsed.username || parsed.password) return
    return sites.find(site => new URL(site.url).origin === parsed.origin)
}

export function searchUrl(site: typeof sites[number], keyword: string) {
    const url = new URL(site.url)
    // ASMR+18 的主页使用分类页，搜索仍走全站入口。
    if (site.id === 'asmr18') url.pathname = '/'
    url.searchParams.set(site.id === 'asmrOne' ? 'keyword' : 's', keyword.trim())
    return url.href
}

export function onlineCreditUrl(kind: 'cv' | 'circle', name: string) {
    return searchUrl(sites.find(site => site.id === 'asmrOne')!, '$' + (kind === 'cv' ? 'va' : 'circle') + ':' + name + '$')
}

export function canonicalUrl(input: string) {
    const url = new URL(input)
    url.hash = ''
    url.searchParams.sort()
    return url.href.replace(/%[\da-f]{2}/gi, escape => escape.toUpperCase())
}

// 列表身份保留排序和筛选条件，翻页只改变请求地址。
export function pageUrl(input: string, page = 1) {
    const url = new URL(input)
    if (getSite(input)?.id === 'asmrOne') {
        url.searchParams.delete('page')
        if (page > 1) url.searchParams.set('page', String(page))
    } else {
        url.pathname = url.pathname.replace(/\/page\/\d+\/?$/, '/')
        url.searchParams.delete('paged')
        if (page > 1) url.pathname = url.pathname.replace(/\/?$/, '/page/' + page + '/')
    }
    return canonicalUrl(url.href)
}

export function siteList(url: string, title: string): SiteList {
    const site = getSite(url)
    if (!site) throw new Error('暂不支持该站点')
    const source = { siteId: site.id, url: pageUrl(url) }
    return {
        type: 'list', kind: 'site', key: 'site:' + site.id + ':' + source.url,
        title, source, previewImgs: [],
    }
}

export function sourceChoices(sources: Source[], activeSiteId: string) {
    const local = sources.filter(source => source.siteId === activeSiteId)
    return local.length ? local : sources
}
