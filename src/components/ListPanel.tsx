import { useCallback, useEffect, useRef, useState } from 'react'
import { VirtuosoGrid } from 'react-virtuoso'
import { api } from '../api'
import { canonicalUrl, pageUrl } from '../sites'
import type { ParsedItem, SiteList } from '../model'
import type { useLibrary } from '../use-library'
import { CardUI, type Credit } from './Card'

interface ListPanelProps {
    url: string
    listKey?: string
    submission?: SiteList
    onSubmitted?: (list: SiteList) => void
    openCount?: number
    visible: boolean
    library: ReturnType<typeof useLibrary>['library']
    commit: ReturnType<typeof useLibrary>['commit']
    imageSrcOverride?: string
    onCredit: (credit: Credit) => void
    onCopy: (text: string) => void
}

// 每个已访问的 Tab 和列表浮窗各自持有分页、滚动位置和未完成的请求。
export function ListPanel({ url, listKey, submission, onSubmitted, openCount, visible, library, commit, imageSrcOverride, onCredit, onCopy }: ListPanelProps) {
    const [items, setItems] = useState<ParsedItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [page, setPage] = useState(1)
    const [hasNext, setHasNext] = useState(false)
    const [endIndex, setEndIndex] = useState(-1)
    const frameHost = useRef<HTMLDivElement>(null)
    const request = useRef<AbortController | null>(null)
    const seen = useRef(new Set<string>())
    const pendingSubmission = useRef(submission)
    const firstPage = useRef<ParsedItem[]>([])

    const load = useCallback(async (target: number, append = false) => {
        if (!frameHost.current || (append && request.current)) return
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        setError('')
        setLoading(true)
        if (!append) {
            seen.current.clear()
            setItems([])
            setEndIndex(-1)
            setPage(target)
            setHasNext(false)
        }
        try {
            const result = await api.getList(pageUrl(url, target), controller.signal, frameHost.current)
            if (controller.signal.aborted) return
            const rows = result.items
            if (rows.length) {
                commit(draft => {
                    for (const row of rows) draft.merge(row)
                    if (pendingSubmission.current) draft.recordSiteList(pendingSubmission.current)
                    const list = listKey && draft.listForPage(listKey, url)
                    if (list && target === 1) {
                        firstPage.current = rows
                        draft.updatePreview(list.key, rows)
                    }
                })
                if (pendingSubmission.current) onSubmitted?.(pendingSubmission.current)
                pendingSubmission.current = undefined
            }
            // 部分站点超出末页会重复返回最后一页。
            const fresh = rows.filter(row => {
                if (seen.current.has(row.source.url)) return false
                seen.current.add(row.source.url)
                return true
            })
            setItems(previous => append ? [...previous, ...fresh] : fresh)
            setPage(target)
            setHasNext(result.hasNext && fresh.length > 0)
        } catch (error) {
            if (!controller.signal.aborted) setError(error instanceof Error ? error.message : '加载失败')
        } finally {
            if (request.current === controller) {
                request.current = null
                setLoading(false)
            }
        }
    }, [commit, url, listKey, onSubmitted])

    useEffect(() => {
        let cancelled = false
        queueMicrotask(() => { if (!cancelled) void load(1) })
        return () => {
            cancelled = true
            request.current?.abort()
        }
    }, [load])

    // 跨站列表共用预览。恢复某个来源的浮窗时，沿用该窗口第一页的封面。
    useEffect(() => {
        if (!openCount || !listKey || !firstPage.current.length) return
        commit(draft => {
            const list = draft.listForPage(listKey, url)
            if (list) draft.updatePreview(list.key, firstPage.current)
        })
    }, [openCount, listKey, url, commit])

    useEffect(() => {
        if (!visible || !hasNext || loading || error || endIndex < items.length - 1) return
        let cancelled = false
        queueMicrotask(() => { if (!cancelled) void load(page + 1, true) })
        return () => { cancelled = true }
    }, [visible, hasNext, loading, error, endIndex, items.length, load, page])

    // 在另一页加入清单的作品，也要补上当前缓存页已经解析到的站点入口。
    useEffect(() => {
        if (!visible) return
        const missing = items.filter(row => {
            const item = library.items.get(row.rj)
            return item && !item.sources.some(source => source.url === canonicalUrl(row.source.url))
        })
        if (missing.length) commit(draft => { for (const row of missing) draft.merge(row) })
    }, [visible, items, library, commit])

    function jump() {
        const input = prompt('请输入要跳转的页码', String(page))
        const target = Number(input)
        if (Number.isSafeInteger(target) && target > 0) void load(target)
    }

    return (
        <div className="absolute inset-0 p-4" style={{ visibility: visible ? 'visible' : 'hidden' }} aria-hidden={!visible}>
            <div ref={frameHost} className="absolute inset-0 overflow-hidden pointer-events-none" />
            {items.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center text-gray-400">
                    {loading ? '加载中... (正在后台打开页面解析)' : error
                        ? <button className="text-red-400" onClick={() => void load(page)}>{error}，点击重试</button>
                        : '暂无数据'}
                </div>
            ) : (
                <VirtuosoGrid
                    style={{ height: '100%' }}
                    data={items}
                    listClassName="grid grid-cols-3 gap-4 auto-rows-max"
                    rangeChanged={range => setEndIndex(range.endIndex)}
                    components={{
                        Footer: () => (
                            <div className="w-full pb-4 text-center">
                                {loading && <div className="text-gray-400">正在加载下一页...</div>}
                                {error && <button className="text-red-400" onClick={() => void load(page + 1, true)}>加载失败，点击重试 {error}</button>}
                            </div>
                        ),
                    }}
                    itemContent={(_, item) => (
                        <CardUI data={item} library={library} imageSrcOverride={imageSrcOverride}
                            onClick={() => commit(draft => draft.merge(item, true))} onCredit={onCredit} onCopy={onCopy} />
                    )}
                />
            )}
            <button onClick={jump} title="跳转页码"
                className="absolute bottom-6 right-6 w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center shadow-lg hover:bg-blue-500 transition-colors z-10 font-bold cursor-pointer">
                {page}
            </button>
        </div>
    )
}
