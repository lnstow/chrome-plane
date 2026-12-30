import { useEffect, useState, useCallback, useRef } from 'react'
import { useLibrary } from './use-library'
import { useExplorer } from './use-explorer'
import type { Library } from './item-merge'
import type { CardType, HistoryEntry, SiteList, Source } from './model'
import { getSite, searchUrl, siteList, sites, sourceChoices } from './sites'
import { CardUI, type Credit } from './components/Card'
import { RecentCard } from './components/RecentCard'
import { FloatingViewer } from './components/FloatingViewer'
import { ListPanel } from './components/ListPanel'
import { VirtuosoGrid } from 'react-virtuoso'
import { CopyMinus, RefreshCw, Search } from 'lucide-react'

interface Viewer extends HistoryEntry {
  url: string;
  order: number;
  openCount: number;
  revision: number;
  submission?: SiteList;
  show: boolean;
}

function viewerCard(library: Library, viewer: Viewer) {
  return viewer.type === 'list'
    ? library.listForPage(viewer.key, viewer.url) ?? viewer.submission
    : library.items.get(viewer.key)
}

function App({ db, initial }: { db: IDBDatabase, initial: Library }) {
  const { library, commit, storageError } = useLibrary(db, initial)
  const explorer = useExplorer()
  const { tabs, active } = explorer
  const [query, setQuery] = useState('')
  const [choice, setChoice] = useState<{ card: CardType, sources: Source[] }>()
  const savedItems = library.history.flatMap(entry => library.get(entry) ?? [])
  const [activeRightTab, setActiveRightTab] = useState<'saved' | 'recent'>('saved');
  const [{ viewers: openWindows }, setViewerState] = useState<{ viewers: Viewer[], viewerOrderCounter: number }>({
    viewers: [],
    viewerOrderCounter: 0,
  });
  const [ruleset2Enabled, setRuleset2Enabled] = useState(false);
  const [toastText, setToastText] = useState('');
  const toastTimeout = useRef<number | undefined>(undefined);
  const testImageUrl = ruleset2Enabled && typeof chrome !== 'undefined'
    ? chrome.runtime.getURL('test.jpg')
    : undefined;
  const activeSite = sites.find(site => site.id === active.siteId)!
  const viewers = openWindows.flatMap(viewer => {
    const card = viewerCard(library, viewer)
    return card ? [{ ...viewer, card }] : []
  })
  const recentViewers = [...viewers].sort((a, b) => b.order - a.order)

  const updateViewers = useCallback((update: (prev: Viewer[], order: number) => Viewer[], increaseOrder = false) => {
    setViewerState(prev => {
      const viewerOrderCounter = prev.viewerOrderCounter + (increaseOrder ? 1 : 0);
      const next = update(prev.viewers, viewerOrderCounter);
      if (viewerOrderCounter <= 10000) {
        return { viewers: next, viewerOrderCounter };
      }

      // 保留原有层级和数组顺序，仅将 order 压缩为 1 到窗口数量。
      const orders = new Map([...next]
        .sort((a, b) => a.order - b.order)
        .map((viewer, index) => [viewer.url, index + 1]));
      return {
        viewers: next.map(viewer => ({ ...viewer, order: orders.get(viewer.url)! })),
        viewerOrderCounter: next.length,
      };
    });
  }, []);

  const showToast = useCallback((text: string) => {
    window.clearTimeout(toastTimeout.current);
    setToastText(text);
    toastTimeout.current = window.setTimeout(() => setToastText(''), 3000);
  }, []);

  const handleCopy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制 ${text}`);
    } catch (error) {
      console.error('复制失败:', error);
    }
  }, [showToast]);

  useEffect(() => {
    return () => window.clearTimeout(toastTimeout.current);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const readRulesetState = async () => {
      if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest?.getEnabledRulesets) return;

      try {
        const enabledRulesets = await chrome.declarativeNetRequest.getEnabledRulesets();
        if (!cancelled) setRuleset2Enabled(enabledRulesets.includes('ruleset_2'));
      } catch (error) {
        console.error('读取 ruleset_2 状态失败:', error);
      }
    };

    void readRulesetState();
    window.addEventListener('focus', readRulesetState);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', readRulesetState);
    };
  }, []);

  function handleAddTab() {
    const url = prompt('请输入列表链接 (URL)', 'https://')?.trim()
    if (!url) return
    const site = getSite(url)
    if (!site) return showToast('暂不支持该网站')
    const title = prompt('请输入列表标题', site.title)?.trim()
    if (title) explorer.submit(url, title)
  }

  function showViewer({ type, key }: HistoryEntry, url: string, submission?: SiteList) {
    updateViewers((prev, order) => {
      if (prev.some(v => v.url === url)) {
        // 主动搜索重新请求第一页，恢复已有窗口则保留当前位置。
        return prev.map(v => v.url === url ? {
          ...v, type, key, show: true, order, openCount: v.openCount + 1,
          ...(submission && { submission, revision: v.revision + 1 }),
        } : v)
      }
      const next = [...prev]
      if (next.length >= 20) {
        const oldest = next.reduce((a, b) => a.order < b.order ? a : b)
        next.splice(next.indexOf(oldest), 1)
      }
      return [...next, { type, key, url, order, show: true, openCount: 1, revision: 0, submission }]
    }, true)
  }

  const finishSearch = useCallback((submission: SiteList) => {
    updateViewers(prev => prev.map(v => v.submission === submission ? { ...v, submission: undefined } : v))
  }, [updateViewers])

  function openSource(card: CardType, source: Source) {
    setChoice(undefined)
    if (card.type === 'item') commit(draft => draft.viewed(card.key))
    showViewer(card, source.url)
  }

  function openCard(card: CardType, siteId = active.siteId) {
    const sources = card.type === 'list' && card.kind === 'site'
      ? [card.source] : sourceChoices(card.sources, siteId)
    if (!sources.length) return showToast('暂无列表链接，打开相关作品详情后可补全')
    if (sources.length > 1) return setChoice({ card, sources })
    openSource(card, sources[0])
  }

  function removeCard(card: HistoryEntry) {
    commit(draft => draft.remove(card))
    updateViewers(prev => prev.filter(v => v.type !== card.type || viewerCard(library, v)?.key !== card.key))
  }

  function openCredit(credit: Credit, siteId = active.siteId) {
    const list = commit(draft => {
      const list = 'parsed' in credit
        ? draft.resolve(credit.kind, credit.parsed, credit.siteId, credit.cover)
        : credit
      draft.add(list)
      return list
    })
    openCard(list, siteId)
  }

  const handleFocusViewer = useCallback((url: string) => {
    updateViewers((prev, currentOrder) => prev.map(v => v.url === url ? { ...v, order: currentOrder } : v), true);
  }, [updateViewers]);

  const handleToggleViewers = useCallback(() => {
    updateViewers(prev => {
      const show = !prev.some(viewer => viewer.show);
      return prev.map(viewer => ({ ...viewer, show }));
    });
  }, [updateViewers]);

  return (
    <div className="flex h-screen w-screen bg-gray-900 text-gray-200 overflow-hidden text-sm">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-16 left-1/2 -translate-x-1/2 z-[11000] w-max max-w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toastText && (
          <div className="min-w-48 rounded-full border border-blue-500 bg-blue-600 px-10 py-4 text-center text-xl font-semibold text-white shadow-lg break-words">
            {toastText}
          </div>
        )}
      </div>

      {storageError && <div role="alert" className="fixed bottom-0 left-0 z-[11000] bg-red-900 p-2">本地清单写入失败，部分更改仅在本次会话中有效</div>}
      {choice && (
        <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/60" onClick={() => setChoice(undefined)}>
          <div role="dialog" aria-label="选择来源" className="flex flex-col gap-2 p-4 rounded-lg bg-gray-800 max-w-lg" onClick={e => e.stopPropagation()}>
            <strong>选择来源</strong>
            {choice.sources.map(source => (
              <button key={source.url} className="text-left break-all" onClick={() => openSource(choice.card, source)}>
                {getSite(source.url)?.title} · {new URL(source.url).pathname}
              </button>
            ))}
            <button onClick={() => setChoice(undefined)}>取消</button>
          </div>
        </div>
      )}

      {/* 左侧列表 */}
      <div className="w-1/2 flex flex-col border-r border-gray-700 relative">
        {/* Tab 栏 */}
        <div className="flex border-b border-gray-700 overflow-x-auto bg-gray-800 shrink-0" style={{ scrollbarWidth: 'none' }}>
          {tabs.map(tab => (
            <div
              key={tab.id}
              onClick={() => explorer.select(tab)}
              className={`group flex items-center px-4 py-2 cursor-pointer border-r border-gray-700 min-w-max text-sm select-none transition-colors ${
                active.id === tab.id ? 'bg-gray-700 text-white font-bold' : 'text-gray-400 hover:bg-gray-700/50 hover:text-gray-200'
              }`}
            >
              {tab.listKey && <span className="mr-1 text-xs text-gray-400">{new URL(tab.url).hostname} ·</span>}
              <span className="max-w-42 truncate" title={tab.title}>{(tab.listKey && library.listForPage(tab.listKey, tab.url)?.title) || tab.title}</span>
              {tab.listKey && (
                <span
                  className="ml-2 w-4 h-4 flex items-center justify-center rounded hover:bg-gray-500 text-gray-400 hover:text-white transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    explorer.close(tab.id);
                  }}
                >
                  ×
                </span>
              )}
            </div>
          ))}
          <div
            onClick={handleAddTab}
            className="flex items-center justify-center px-4 py-2 cursor-pointer text-gray-400 hover:bg-gray-700/50 hover:text-white border-r border-gray-700 select-none transition-colors font-bold text-lg"
            title="添加新标签"
          >
            +
          </div>
        </div>
        <form className="flex items-center gap-2 px-4 pt-3" onSubmit={event => {
          event.preventDefault()
          const keyword = query.trim()
          if (!keyword) return
          const list = siteList(searchUrl(activeSite, keyword), '搜索「' + keyword + '」')
          showViewer(list, list.source.url, list)
        }}>
          <button type="button" onClick={explorer.refresh} className="flex items-center justify-center h-9 w-9 p-0 bg-gray-700 hover:bg-gray-600" title="刷新当前列表">
            <RefreshCw size={15} />
          </button>
          <input type="search" className="min-w-0 flex-1 bg-gray-800 rounded-md px-3 h-9 text-sm border border-gray-700 focus:border-teal-500 outline-none"
            placeholder={'搜索 ' + activeSite.title} aria-label="搜索当前网站" value={query} onChange={event => setQuery(event.target.value)} />
          <button type="submit" className="flex gap-2 items-center px-3 h-9 bg-gray-700 hover:bg-gray-600" title="搜索"><Search size={15} />搜索</button>
        </form>
        <div className="flex-1 min-h-0 relative">
          {tabs.filter(tab => tab.visited).map(tab => (
            <ListPanel key={tab.id + ':' + tab.revision} url={tab.url} listKey={tab.listKey} submission={tab.submission}
              visible={active.id === tab.id} library={library} commit={commit} imageSrcOverride={testImageUrl}
              onCredit={openCredit} onCopy={handleCopy} />
          ))}
        </div>
      </div>

      {/* 右侧列表 */}
      <div className="w-1/2 min-w-0 flex flex-col">
        <div className="flex shrink-0 border-b border-gray-700">
          <button
            type="button"
            onClick={() => setActiveRightTab('saved')}
            className={`px-3 py-3 rounded-none border-0 border-b-2 font-bold tracking-wider transition-colors ${
              activeRightTab === 'saved' ? 'border-green-400 bg-gray-800 text-green-400' : 'border-transparent bg-transparent text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`}
          >
            浏览清单 ({savedItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveRightTab('recent')}
            className={`px-3 py-3 rounded-none border-0 border-b-2 font-bold tracking-wider transition-colors ${
              activeRightTab === 'recent' ? 'border-green-400 bg-gray-800 text-green-400' : 'border-transparent bg-transparent text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`}
          >
            最近观看 ({viewers.length})
          </button>
          <button
            type="button"
            disabled={viewers.length === 0}
            onClick={handleToggleViewers}
            className="flex w-10 shrink-0 items-center justify-center p-0 rounded-none border-0 bg-transparent text-gray-400 hover:bg-gray-800 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CopyMinus size={16} className="shrink-0" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 p-4 relative">
          {activeRightTab === 'recent' ? (
            recentViewers.length === 0 ? (
              <div className="text-gray-500 text-center text-sm absolute inset-0 flex items-center justify-center">暂无最近观看</div>
            ) : (
              <div className="h-full overflow-y-auto">
                <div className="grid grid-cols-3 gap-4 auto-rows-max">
                  {recentViewers.map(viewer => (
                    <RecentCard key={viewer.url} data={viewer.card} imageSrcOverride={testImageUrl}
                      onClick={() => showViewer(viewer, viewer.url)} />
                  ))}
                </div>
              </div>
            )
          ) : savedItems.length === 0 ? (
            <div className="text-gray-500 mt-10 text-center text-sm absolute inset-0 flex items-center justify-center">点击左侧卡片添加至此</div>
          ) : (
            <VirtuosoGrid
              style={{ height: '100%' }}
              data={savedItems}
              listClassName="grid grid-cols-3 gap-4 auto-rows-max"
              itemContent={(_, item) => (
                <CardUI key={item.key} data={item} library={library} imageSrcOverride={testImageUrl} onClick={() => openCard(item)}
                  onCredit={openCredit} onCopy={handleCopy} onRemove={() => removeCard(item)} />
              )}
            />
          )}
        </div>
      </div>

      {viewers.map(v => (
        <FloatingViewer
          key={v.url}
          title={v.type === 'list' ? v.card.title : undefined}
          url={v.url}
          index={v.order}
          show={v.show}
          onCopy={handleCopy}
          onFocus={() => handleFocusViewer(v.url)}
          onDelete={library.get(v.card) ? () => removeCard(v.card) : undefined}
          onMinimize={() => updateViewers(prev => prev.map(u => u.url === v.url ? { ...u, show: false } : u))}
          onClose={() => updateViewers(prev => prev.filter(u => u.url !== v.url))}
        >
          {v.type === 'list' ? (
            <ListPanel key={v.revision} url={v.url} listKey={v.key} visible={v.show} openCount={v.openCount}
              submission={v.submission} onSubmitted={finishSearch}
              library={library} commit={commit} imageSrcOverride={testImageUrl}
              onCredit={credit => openCredit(credit, getSite(v.url)?.id)} onCopy={handleCopy} />
          ) : null}
        </FloatingViewer>
      ))}
    </div>
  )
}

export default App
