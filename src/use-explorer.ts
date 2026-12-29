import { useState } from 'react'
import { getSite, sites, siteList } from './sites'
import type { CardTypeList, SiteList } from './model'

interface Tab {
    id: string
    siteId: string
    title: string
    url: string
    listKey?: string
    submission?: SiteList
    visited: boolean
    revision: number
}

const homeTabs: Tab[] = sites.map((site, index) => ({
    ...site, siteId: site.id, visited: index === 0, revision: 0,
}))

export function useExplorer() {
    const [tabs, setTabs] = useState(homeTabs)
    const [activeId, setActiveId] = useState(homeTabs[0].id)
    const active = tabs.find(tab => tab.id === activeId)!

    function select(tab: Tab) {
        if (!tab.visited) {
            setTabs(prev => prev.map(t => t.id === tab.id ? { ...t, visited: true } : t))
        }
        setActiveId(tab.id)
    }

    function close(id: string) {
        const next = tabs.filter(tab => tab.id !== id)
        setTabs(next)
        if (activeId === id) select(next[next.length - 1])
    }

    // 仅显式刷新或重新提交搜索时替换列表实例。切换 Tab 保留原有实例。
    function refresh() {
        setTabs(prev => prev.map(tab => tab.id === activeId
            ? { ...tab, revision: tab.revision + 1, submission: undefined } : tab))
    }

    function openList(list: CardTypeList, url: string, submission?: SiteList) {
        const site = getSite(url)
        if (!site) return
        const id = list.key + ':' + site.id
        const existing = tabs.find(tab => tab.id === id)
        if (existing && !submission && existing.url === url) return select(existing)
        const tab: Tab = {
            id, siteId: site.id, title: list.title, url, listKey: list.key,
            visited: true, revision: existing ? existing.revision + 1 : 0, submission,
        }
        setTabs(prev => existing ? prev.map(t => t.id === id ? tab : t) : [...prev, tab])
        setActiveId(id)
    }

    function submit(url: string, title: string) {
        const list = siteList(url, title)
        openList(list, list.source.url, list)
    }

    return { tabs, active, select, close, refresh, openList, submit }
}
