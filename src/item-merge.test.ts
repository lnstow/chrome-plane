/// <reference types="bun" />
import { expect, test } from 'bun:test'
import { Library } from './item-merge'
import type { ParsedItem } from './model'
import { pageUrl, searchUrl, siteList, sites, sourceChoices } from './sites'

const a: ParsedItem = {
    rj: 'rj296033', title: '原始标题', cover: 'original',
    source: { siteId: 'japaneseasmr', url: 'https://japaneseasmr.com/1/' },
    cv: [{ name: 'Sakurane Non' }],
    circle: [{ name: 'ヤドナーズcafe', url: 'https://japaneseasmr.com/category/cafe/' }],
}
const b: ParsedItem = {
    rj: 'RJ296033', title: '其他标题', cover: 'thumbnail',
    source: { siteId: 'asmrOne', url: 'https://asmr.one/work/RJ296033' },
    cv: [{ name: '桜音のん', url: 'https://asmr.one/works?keyword=va' }],
}
const c: ParsedItem = {
    rj: b.rj,
    source: { siteId: 'asmr18', url: 'https://asmr18.fans/boys/rj296033/' },
}
const detail = { ...a, cv: [{ name: '桜音のん', aliases: ['Sakurane Non'], url: 'https://japaneseasmr.com/tag/non/' }] }

test('浏览不落库，跨站补全保留首图、标题和详情链接，重复解析不计数', () => {
    const library = new Library()
    library.merge(a)
    expect([library.items.size, library.lists.size, library.history.length]).toEqual([0, 0, 0])
    library.merge(a, true)
    library.viewed(b.rj, 123)
    library.merge(detail)
    library.merge(b)
    library.merge(c)
    library.merge(a)
    library.merge(detail)
    expect(library.items.size).toBe(1)
    expect(library.history).toEqual([{ type: 'item', key: 'RJ296033' }])
    const item = library.items.get(b.rj)!
    expect(item).toMatchObject({ title: a.title, cover: a.cover, sources: [a.source, b.source, c.source],
        viewCount: 1, lastViewedAt: 123 })
    expect(item.circle).toHaveLength(1)
    expect(item.cv).toHaveLength(1)
    const cv = library.credit(item.cv[0])!
    expect(cv).toMatchObject({ title: '桜音のん', aliases: ['Sakurane Non'] })
    expect(cv.sources).toHaveLength(2)
    expect(sourceChoices(item.sources, 'asmr18')).toEqual([c.source])
    expect(sourceChoices(cv.sources, 'asmr18')).toEqual(cv.sources)
    expect(sourceChoices(cv.sources.slice(0, 1), 'asmr18')).toEqual([cv.sources[0]])
    expect(library.lookup('cv', { name: ' SAKURANE   Ｎｏｎ ' }, 'asmr18')).toBe(cv)
    expect(library.lookup('circle', { name: '桜音のん' }, 'asmr18')).toBeUndefined()
})

test('先遇到两个独立名字，获得双语证据后去重并保留较靠前的清单位置', () => {
    const library = new Library()
    library.merge(a, true)
    const english = library.credit(library.items.get(b.rj)!.cv[0])!
    expect(english.sources).toEqual([])
    library.add(english)
    library.merge({ ...b, rj: 'RJ01234' }, true)
    const japanese = library.credit(library.items.get('RJ01234')!.cv[0])!
    expect(japanese.key).not.toBe(english.key)
    library.add(japanese)
    library.merge(c, true)
    const draft = new Library(library)
    draft.merge(detail)
    const id = draft.items.get('RJ01234')!.cv[0]
    expect(draft.items.get(b.rj)!.cv).toEqual([id])
    expect(draft.credit(id)?.sources).toHaveLength(2)
    expect(draft.history).toEqual([{ type: 'item', key: b.rj }, { type: 'list', key: id }, { type: 'item', key: 'RJ01234' }])
    expect(library.history.length).toBe(4)
    draft.remove({ type: 'list', key: id })
    expect(draft.credit(id)?.title).toBe('桜音のん')
})

test('同站同名但入口不同的声优不能仅凭姓名合并', () => {
    const lib = new Library()
    const first = lib.resolve('cv', { name: 'X', url: 'https://asmr18.fans/cv/1/' }, 'asmr18')
    const second = lib.resolve('cv', { name: 'X', url: 'https://asmr18.fans/cv/2/' }, 'asmr18')
    expect(first.key).not.toBe(second.key)
    expect(lib.lookup('cv', { name: 'X' }, 'asmrOne')).toBeUndefined()
})

test('列表浮窗打开后发生别名合并，仍可用原来源找到当前卡片', () => {
    const lib = new Library()
    const english = lib.resolve('cv', { name: 'Sakurane Non', url: detail.cv[0].url }, a.source.siteId)
    const japanese = lib.resolve('cv', b.cv![0], b.source.siteId)
    const url = japanese.sources[0].url
    lib.add(japanese)
    lib.resolve('cv', detail.cv[0], a.source.siteId)
    const restored = new Library(lib)
    expect(restored.lists.has(japanese.key)).toBe(false)
    expect(restored.listForPage(japanese.key, url)?.key).toBe(english.key)
    expect(restored.history).toEqual([{ type: 'list', key: english.key }])
    expect(restored.listForPage('site:asmrOne:' + url, url)).toBeUndefined()
})

test('清单按数组顺序保存，只有加入操作置顶，预览只用前三张有效封面', () => {
    const lib = new Library()
    const list = siteList('https://asmr18.fans/?s=rj', '搜索')
    lib.merge(a, true)
    lib.recordSiteList(list)
    lib.merge({ ...a, rj: 'RJ02' }, true)
    const order = () => lib.history.map(entry => entry.key)
    lib.viewed(b.rj, 100)
    lib.viewed(b.rj, 200)
    lib.updatePreview(list.key, [a, c, b, { ...a, cover: '3' }, { ...a, cover: '4' }])
    lib.updatePreview(list.key, [])
    expect(order()).toEqual(['RJ02', list.key, b.rj])
    expect(lib.lists.get(list.key)?.previewImgs).toEqual(['original', 'thumbnail', '3'])
    lib.merge(b, true)
    expect(order()).toEqual([b.rj, 'RJ02', list.key])
    expect(lib.items.get(b.rj)).toMatchObject({ viewCount: 2, lastViewedAt: 200 })
    lib.recordSiteList(list)
    expect(order()).toEqual([list.key, b.rj, 'RJ02'])
    lib.remove({ type: 'item', key: b.rj })
    lib.merge(detail)
    expect(lib.items.has(b.rj)).toBe(false)
})

test('搜索按站点和条件区分，分页和参数顺序不影响身份', () => {
    const key = (url: string) => siteList(url, '搜索').key
    const a = 'https://japaneseasmr.com/?s=温柔&order=asc'
    expect(key(a)).toBe(key('https://japaneseasmr.com/page/2/?order=asc&s=温柔'))
    expect(key(a)).not.toBe(key(a.replace('asc', 'desc')))
    expect(key(a)).not.toBe(key(a.replace('japaneseasmr.com', 'asmr18.fans')))
    expect(pageUrl(a, 2)).toContain('/page/2/?order=asc&s=')
    expect(pageUrl('https://asmr.one/works?keyword=abc&page=6', 3)).toBe('https://asmr.one/works?keyword=abc&page=3')
})

test('ASMR+18 主页在 boys 分类内翻页，搜索保持全站范围', () => {
    const site = sites.find(s => s.id === 'asmr18')!
    expect(pageUrl(site.url)).toBe('https://asmr18.fans/boys/')
    expect(pageUrl(site.url, 2)).toBe('https://asmr18.fans/boys/page/2/')
    expect(pageUrl(searchUrl(site, 'RJ296033'), 2)).toBe('https://asmr18.fans/page/2/?s=RJ296033')
})
