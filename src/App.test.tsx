/// <reference types="bun" />
import { expect, spyOn, test } from 'bun:test'
import { Window } from 'happy-dom'
import { act } from 'react'
import { api } from './api'
import { Library } from './item-merge'
import { siteList } from './sites'

test('切换已访问的 Tab 和恢复右侧列表浮窗均保留原列表，显式刷新只请求当前列表', async () => {
    const window = new Window()
    const { document } = window
    const globals = {
        window, document, IS_REACT_ACT_ENVIRONMENT: true,
        HTMLElement: window.HTMLElement, ResizeObserver: window.ResizeObserver,
        getComputedStyle: window.getComputedStyle.bind(window),
    }
    const before = Object.getOwnPropertyDescriptors(globalThis)
    Object.assign(globalThis, globals)
    const getList = spyOn(api, 'getList').mockResolvedValue({ items: [], hasNext: false })
    const requests = () => getList.mock.calls.map(([url]) => url)
    const library = new Library()
    const search = siteList('https://japaneseasmr.com/?s=test', '搜索记录')
    library.recordSiteList(search)
    const { createRoot } = await import('react-dom/client')
    const { VirtuosoGridMockContext } = await import('react-virtuoso')
    const { default: App } = await import('./App')
    const root = createRoot(document.body as unknown as HTMLElement)
    const click = async (selector: string) => {
        const element = document.querySelector(selector)
        expect(element).toBeTruthy()
        await act(async () => { element!.dispatchEvent(new window.MouseEvent('click', { bubbles: true })) })
    }
    const tabs = () => [...document.querySelectorAll('.group > span[title]')].map(el => el.getAttribute('title'))
    try {
        await act(async () => root.render(
            <VirtuosoGridMockContext.Provider value={{ viewportWidth: 600, viewportHeight: 600, itemWidth: 200, itemHeight: 200 }}>
                <App initial={library} db={{} as IDBDatabase} />
            </VirtuosoGridMockContext.Provider>,
        ))
        expect(tabs()).toEqual(['JapaneseASMR', 'ASMR+18', 'ASMR Online'])
        expect(requests()).toEqual(['https://japaneseasmr.com/'])
        await click('span[title="ASMR+18"]')
        await click('span[title="JapaneseASMR"]')
        await click('span[title="ASMR+18"]')
        expect(requests()).toEqual(['https://japaneseasmr.com/', 'https://asmr18.fans/'])

        await click('[data-virtuoso-scroller] .group')
        expect(document.querySelector('.rnd-drag-handle strong')?.textContent).toBe(search.title)
        expect(tabs()).toHaveLength(3)
        expect(document.querySelector('input')?.placeholder).toContain('ASMR+18')
        await click('button[title="缩小"]')
        await click('[data-virtuoso-scroller] .group')
        expect(requests().slice(2)).toEqual([search.source.url])
        await click('button[title="刷新窗口"]')
        await click('button[title="刷新当前列表"]')
        expect(requests().slice(3)).toEqual([search.source.url, 'https://asmr18.fans/'])
        await click('button[title="关闭窗口"]')
        expect(document.querySelector('.rnd-drag-handle')).toBeNull()
    } finally {
        await act(async () => root.unmount())
        getList.mockRestore()
        await window.happyDOM.close()
        for (const key of Object.keys(globals)) {
            if (before[key]) Object.defineProperty(globalThis, key, before[key])
            else Reflect.deleteProperty(globalThis, key)
        }
    }
})
