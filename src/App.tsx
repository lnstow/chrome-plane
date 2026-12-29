import { useEffect, useState, forwardRef, useCallback, useRef, type ComponentPropsWithoutRef } from 'react'
import { useLibrary } from './use-library'
import { useExplorer } from './use-explorer'
import type { Library } from './item-merge'
import type { CardType, Source } from './model'
import { getSite, searchUrl, sites, sourceChoices } from './sites'
import { CardUI, type Credit } from './components/Card'
import { RecentCard } from './components/RecentCard'
import { IframeViewer } from './components/IframeViewer'
import { VirtuosoGrid } from 'react-virtuoso'
import { CopyMinus, Search } from 'lucide-react'

const GridContainer = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<'div'>>(({ style, children, ...props }, ref) => {
  return (
    <div
      ref={ref}
      {...props}
      style={{ ...style }}
      className="grid grid-cols-3 gap-4 auto-rows-max"
    >
      {children}
    </div>
  );
});
GridContainer.displayName = 'GridContainer';

interface Viewer {
  url: string;
  order: number;
  show: boolean;
  key: string;
}

function App({ db, initial }: { db: IDBDatabase, initial: Library }) {
  const { library, commit, storageError } = useLibrary(db, initial)
  const explorer = useExplorer(commit)
  const { tabs, active, items, page, error, loading, loadMore } = explorer
  const [query, setQuery] = useState('')
  const [choice, setChoice] = useState<{ card: CardType, sources: Source[] }>()
  const savedItems = library.history.flatMap(entry => library.get(entry) ?? [])
  const [activeRightTab, setActiveRightTab] = useState<'saved' | 'recent'>('saved');
  const [{ viewers }, setViewerState] = useState<{ viewers: Viewer[], viewerOrderCounter: number }>({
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
  const recentViewers = [...viewers].sort((a, b) => b.order - a.order);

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

  function showViewer(key: string, url: string) {
    updateViewers((prev, order) => {
      if (prev.some(v => v.url === url)) {
        return prev.map(v => v.url === url ? { ...v, show: true, order } : v)
      }
      const next = [...prev]
      if (next.length >= 20) {
        const oldest = next.reduce((a, b) => a.order < b.order ? a : b)
        next.splice(next.indexOf(oldest), 1)
      }
      return [...next, { key, url, order, show: true }]
    }, true)
  }

  function openSource(card: CardType, source: Source) {
    setChoice(undefined)
    if (card.type === 'item') {
      commit(draft => draft.viewed(card.key))
      showViewer(card.key, source.url)
    } else {
      explorer.openList(card, source.url)
    }
  }

  function openCard(card: CardType) {
    const sources = card.type === 'list' && card.kind === 'site'
      ? [card.source] : sourceChoices(card.sources, active.siteId)
    if (!sources.length) return showToast('暂无列表链接，打开相关作品详情后可补全')
    if (sources.length > 1) return setChoice({ card, sources })
    openSource(card, sources[0])
  }

  function openCredit(credit: Credit) {
    const list = commit(draft => {
      const list = 'parsed' in credit
        ? draft.resolve(credit.kind, credit.parsed, credit.siteId, credit.cover)
        : credit
      draft.add(list)
      return list
    })
    openCard(list)
  }

  const handleFocusIframe = useCallback((url: string) => {
    updateViewers((prev, currentOrder) => prev.map(v => v.url === url ? { ...v, order: currentOrder } : v), true);
  }, [updateViewers]);

  const handleToggleViewers = useCallback(() => {
    updateViewers(prev => {
      const show = !prev.some(viewer => viewer.show);
      return prev.map(viewer => ({ ...viewer, show }));
    });
  }, [updateViewers]);

  const handleJumpPage = () => {
    const input = prompt('请输入要跳转的页码:', String(page));
    if (input) {
      const target = parseInt(input, 10);
      if (!isNaN(target) && target > 0) {
        void explorer.jump(target);
      }
    }
  };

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
              <span className="max-w-42 truncate" title={tab.title}>{(tab.listKey && library.lists.get(tab.listKey)?.title) || tab.title}</span>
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
          if (keyword) explorer.submit(searchUrl(activeSite, keyword), '搜索「' + keyword + '」')
        }}>
          <input type="search" className="min-w-0 flex-1 bg-gray-800 rounded-md px-3 h-9 text-sm border border-gray-700 focus:border-teal-500 outline-none"
            placeholder={'搜索 ' + activeSite.title} aria-label="搜索当前网站" value={query} onChange={event => setQuery(event.target.value)} />
          <button type="submit" className="flex gap-2 items-center px-3 h-9 bg-gray-700 hover:bg-gray-600" title="搜索"><Search size={15} />搜索</button>
        </form>
        <div className="flex-1 min-h-0 p-4 relative">
          {loading && items.length === 0 && <div className="text-gray-400 absolute inset-0 flex items-center justify-center">加载中... (正在后台打开页面解析)</div>}
          {error && items.length === 0 && <button className="absolute inset-0 z-1 m-auto h-fit text-red-400" onClick={explorer.retry}>{error}，点击重试</button>}
          {!loading && !error && items.length === 0 && (
            <div className="text-gray-500 absolute inset-0 flex items-center justify-center">暂无数据</div>
          )}

          <VirtuosoGrid
            key={explorer.gridKey}
            style={{ height: '100%' }}
            data={items}
            rangeChanged={({ endIndex }) => {
              if (items.length && endIndex >= items.length - 1 && !error) loadMore()
            }}
            components={{
              List: GridContainer,
              Footer: () => (
                <div className="w-full col-span-3 pb-4">
                  {loading && items.length > 0 && <div className="text-center text-gray-400">正在加载下一页...</div>}
                  {error && items.length > 0 && <div className="text-center text-red-400 cursor-pointer" onClick={loadMore}>加载失败，点击重试: {error}</div>}
                </div>
              )
            }}
            itemContent={(index, item) => (
              <CardUI key={item.rj + index} data={item} library={library} imageSrcOverride={testImageUrl}
                onClick={() => commit(draft => draft.merge(item, true))} onCredit={openCredit} onCopy={handleCopy} />
            )}
          />
        </div>

        {/* 悬浮页码按钮 */}
        <button
          onClick={handleJumpPage}
          className="absolute bottom-6 right-6 w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center shadow-lg hover:bg-blue-500 transition-colors z-10 font-bold cursor-pointer"
          title="跳转页码"
        >
          {page}
        </button>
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
                    <RecentCard key={viewer.url} data={library.items.get(viewer.key)!} imageSrcOverride={testImageUrl}
                      onClick={() => showViewer(viewer.key, viewer.url)} />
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
              components={{
                List: GridContainer,
              }}
              itemContent={(_, item) => (
                <CardUI key={item.key} data={item} library={library} imageSrcOverride={testImageUrl} onClick={() => openCard(item)}
                  onCredit={openCredit} onCopy={handleCopy} onRemove={() => commit(draft => draft.remove(item))} />
              )}
            />
          )}
        </div>
      </div>

      {viewers.map((v) => (
        <IframeViewer
          key={v.url}
          url={v.url}
          index={v.order}
          show={v.show}
          onCopy={handleCopy}
          onFocus={() => handleFocusIframe(v.url)}
          onDelete={() => {
            commit(draft => draft.remove({ type: 'item', key: v.key }))
            updateViewers(prev => prev.filter(u => u.key !== v.key))
          }}
          onMinimize={() => updateViewers(prev => prev.map(u => u.url === v.url ? { ...u, show: false } : u))}
          onClose={() => updateViewers(prev => prev.filter(u => u.url !== v.url))}
        />
      ))}
    </div>
  )
}

export default App
