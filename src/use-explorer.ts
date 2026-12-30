import { useState } from 'react'
import { sites, siteList } from './sites'
import type { SiteList } from './model'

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

    // 切换 Tab 保留原有实例。
    function refresh() {
        setTabs(prev => prev.map(tab => tab.id === activeId
            ? { ...tab, revision: tab.revision + 1, submission: undefined } : tab))
    }

    function submit(url: string, title: string) {
        const list = siteList(url, title)
        const id = list.key
        const existing = tabs.find(tab => tab.id === id)
        const tab: Tab = {
            id, ...list.source, title, listKey: list.key, submission: list,
            visited: true, revision: existing ? existing.revision + 1 : 0,
        }
        setTabs(prev => existing ? prev.map(t => t.id === id ? tab : t) : [...prev, tab])
        setActiveId(id)
    }

    return { tabs, active, select, close, refresh, submit }
}
