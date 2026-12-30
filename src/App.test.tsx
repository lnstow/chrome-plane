/// <reference types="bun" />
import { expect, spyOn, test } from 'bun:test'
import { Window } from 'happy-dom'
import { act } from 'react'
import { api } from './api'
import { Library } from './item-merge'
import { siteList } from './sites'
import * as storage from './storage'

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
    const save = spyOn(storage, 'saveChanges').mockResolvedValue(undefined)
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
        expect(requests()).toEqual(['https://japaneseasmr.com/', 'https://asmr18.fans/boys/'])

        await click('[data-virtuoso-scroller] .group')
        expect(document.querySelector('.rnd-drag-handle strong')?.textContent).toBe(search.title)
        expect(tabs()).toHaveLength(3)
        expect(document.querySelector('input')?.placeholder).toContain('ASMR+18')
        await click('button[title="缩小"]')
        await click('[data-virtuoso-scroller] .group')
        expect(requests().slice(2)).toEqual([search.source.url])
        await click('button[title="刷新窗口"]')
        await click('button[title="刷新当前列表"]')
        expect(requests().slice(3)).toEqual([search.source.url, 'https://asmr18.fans/boys/'])
        await click('button[title="关闭窗口"]')
        expect(document.querySelector('.rnd-drag-handle')).toBeNull()

        const input = document.querySelector('input')!
        await act(async () => {
            Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, 'abc')
            input.dispatchEvent(new window.Event('input', { bubbles: true }))
        })
        const submit = () => act(async () => {
            document.querySelector('form')!.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
        })
        await submit()
        expect(requests().at(-1)).toBe('https://asmr18.fans/?s=abc')
        expect(document.querySelector('.rnd-drag-handle strong')?.textContent).toBe('搜索「abc」')
        expect(document.querySelector('[title="从右侧列表删除"]')).toBeNull()
        expect(save).not.toHaveBeenCalled()
        const row = {
            rj: 'RJ123', source: { siteId: 'asmr18', url: 'https://asmr18.fans/boys/rj123/' },
            cv: [{ name: '声优', url: 'https://asmr18.fans/cv/1/' }],
            circle: [{ name: '社团', url: 'https://asmr18.fans/circle/1/' }],
        }
        getList.mockResolvedValueOnce({ items: [row], hasNext: false })
        await submit()
        expect(document.querySelectorAll('.rnd-drag-handle')).toHaveLength(1)
        expect(save.mock.calls.at(-1)?.[2].history).toHaveLength(2)
        await click('button[title="关闭窗口"]')
        getList.mockResolvedValueOnce({ items: [row], hasNext: false })
        await click('button[title="刷新当前列表"]')
        for (const credit of [...row.cv, ...row.circle]) {
            await click('[aria-hidden="false"] button[title="' + credit.name + '"]')
            expect(requests().at(-1)).toBe(credit.url)
            expect(document.querySelector('.rnd-drag-handle strong')?.textContent).toBe(credit.name)
            await click('button[title="关闭窗口"]')
        }
        expect(tabs()).toHaveLength(3)
        expect(input.placeholder).toContain('ASMR+18')
    } finally {
        await act(async () => root.unmount())
        getList.mockRestore()
        save.mockRestore()
        await window.happyDOM.close()
        for (const key of Object.keys(globals)) {
            if (before[key]) Object.defineProperty(globalThis, key, before[key])
            else Reflect.deleteProperty(globalThis, key)
        }
    }
})
