import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import { getSite, pageUrl, sites, siteList } from './sites'
import type { CardTypeList, ParsedItem, SiteList } from './model'
import type { useLibrary } from './use-library'

interface Tab {
    id: string
    siteId: string
    title: string
    url: string
    listKey?: string
}

const homeTabs: Tab[] = sites.map(site => ({ ...site, siteId: site.id }))

export function useExplorer(commit: ReturnType<typeof useLibrary>['commit']) {
    const [tabs, setTabs] = useState(homeTabs)
    const [active, setActive] = useState(homeTabs[0])
    const [items, setItems] = useState<ParsedItem[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [page, setPage] = useState(1)
    const [hasNext, setHasNext] = useState(false)
    const [gridKey, setGridKey] = useState(0)
    const request = useRef<AbortController | null>(null)
    const seen = useRef(new Set<string>())
    const retrySubmission = useRef<SiteList | undefined>(undefined)

    const load = useCallback(async (tab: Tab, target = 1, append = false, submitted?: SiteList) => {
        if (append && request.current) return
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        setError('')
        setLoading(true)
        if (!append) {
            retrySubmission.current = submitted
            seen.current.clear()
            setItems([])
            setPage(target)
            setHasNext(false)
        }
        try {
            const result = await api.getList(pageUrl(tab.url, target), controller.signal)
            if (controller.signal.aborted) return
            const rows = result.items
            if (rows.length) {
                commit(draft => {
                    for (const row of rows) draft.merge(row)
                    if (submitted) draft.recordSiteList(submitted)
                    if (tab.listKey && target === 1) draft.updatePreview(tab.listKey, rows)
                })
            }
            // 某些站点超出末页后会重复返回最后一页，防止追加相同结果。
            const fresh = rows.filter(row => {
                if (seen.current.has(row.source.url)) return false
                seen.current.add(row.source.url)
                return true
            })
            setItems(previous => append ? [...previous, ...fresh] : fresh)
            setPage(target)
            setHasNext(result.hasNext && fresh.length > 0)
            if (!append) setGridKey(key => key + 1)
        } catch (error) {
            if (!controller.signal.aborted) setError(error instanceof Error ? error.message : '加载失败')
        } finally {
            if (request.current === controller) {
                request.current = null
                setLoading(false)
            }
        }
    }, [commit])

    useEffect(() => {
        let cancelled = false
        queueMicrotask(() => { if (!cancelled) void load(homeTabs[0]) })
        return () => {
            cancelled = true
            request.current?.abort()
        }
    }, [load])

    function select(tab: Tab, submitted?: SiteList) {
        setActive(tab)
        void load(tab, 1, false, submitted)
    }

    function close(id: string) {
        const next = tabs.filter(tab => tab.id !== id)
        setTabs(next)
        if (active.id === id) select(next[next.length - 1])
    }

    function openList(list: CardTypeList, url: string, submitted = false) {
        const site = getSite(url)
        if (!site) return
        const tab = {
            id: list.key + ':' + site.id, siteId: site.id, title: list.title,
            url, listKey: list.key,
        }
        setTabs(previous => previous.some(t => t.id === tab.id)
            ? previous.map(t => t.id === tab.id ? tab : t)
            : [...previous, tab])
        select(tab, submitted && list.kind === 'site' ? list : undefined)
    }

    function submit(url: string, title: string) {
        const list = siteList(url, title)
        openList(list, list.source.url, true)
    }

    return {
        tabs, active, select, close, openList, submit,
        items, loading, error, page, gridKey,
        retry: () => load(active, page, false, retrySubmission.current),
        jump: (target: number) => load(active, target),
        loadMore: () => {
            if (hasNext && !loading) void load(active, page + 1, true)
        },
    }
}
