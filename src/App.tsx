import { useEffect, useState, forwardRef, useCallback, useRef, type ComponentPropsWithoutRef } from 'react'
import { api } from './api'
import { cardTypeIsItem, type CardType } from './model'
import { updateItem } from './item-merge'
import { CardUI } from './components/Card'
import { RecentCard } from './components/RecentCard'
import { IframeViewer } from './components/IframeViewer'
import { VirtuosoGrid } from 'react-virtuoso'
import { CopyMinus } from 'lucide-react'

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

interface TabInfo {
  id: string;
  title: string;
  url: string;
  closable: boolean;
}

interface Viewer {
  url: string;
  order: number;
  show: boolean;
  key: string;
  card: CardType;
}

function App() {
  const [tabs, setTabs] = useState<TabInfo[]>([
    { id: 'japaneseasmr', title: 'JapaneseASMR', url: 'https://japaneseasmr.com', closable: false }
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('japaneseasmr');
  const [items, setItems] = useState<CardType[]>([]);
  const [savedItems, setSavedItems] = useState<CardType[]>([]);
  const [activeRightTab, setActiveRightTab] = useState<'saved' | 'recent'>('saved');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string>('');
  const [page, setPage] = useState(1);
  const [exploreGridKey, setExploreGridKey] = useState(0);
  const [{ viewers }, setViewerState] = useState<{ viewers: Viewer[], viewerOrderCounter: number }>({
    viewers: [],
    viewerOrderCounter: 0,
  });
  const [ruleset2Enabled, setRuleset2Enabled] = useState(false);
  const [toastText, setToastText] = useState('');
  const toastTimeout = useRef<number | undefined>(undefined);
  const currentRequestId = useRef(0);
  const testImageUrl = ruleset2Enabled && typeof chrome !== 'undefined'
    ? chrome.runtime.getURL('test.jpg')
    : undefined;
  const activeTab = tabs.find(tab => tab.id === activeTabId);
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

  const fetchPageData = useCallback(async (targetPage: number, append: boolean = false, tabOverride?: TabInfo) => {
    const targetTab = tabOverride || activeTab;
    if (!targetTab) return;

    const requestId = ++currentRequestId.current;

    if (append) {
      setLoadingMore(true);
      setLoading(false); // 清除可能卡住的全局 loading 状态
    } else {
      setItems([]);
      setPage(targetPage);
      setLoading(true);
      setLoadingMore(false); // 清除可能卡住的 loadingMore 状态
    }
    setError('');

    try {
      let baseUrl = targetTab.url;
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, -1);
      }
      const url = targetPage === 1
        ? targetTab.url
        : `${baseUrl}/page/${targetPage}/`;
      
      const data = await api.getList(url);

      if (requestId !== currentRequestId.current) return;

      setItems(prev => append ? [...prev, ...data] : data);
      setPage(targetPage);
      if (!append) setExploreGridKey(prev => prev + 1);
    } catch (err: unknown) {
      if (requestId !== currentRequestId.current) return;
      setError(err instanceof Error ? err.message : '获取数据失败');
    } finally {
      if (requestId === currentRequestId.current) {
        if (append) setLoadingMore(false);
        else setLoading(false);
      }
    }
  }, [activeTab]);

  useEffect(() => {
    return api.init(item => {
      setItems(prev => prev.map(card => updateItem(card, item)));
      setSavedItems(prev => prev.map(card => updateItem(card, item)));
      updateViewers(prev => prev.map(viewer => ({ ...viewer, card: updateItem(viewer.card, item) })));
    });
  }, [updateViewers]);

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

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) return fetchPageData(1, false, activeTab);
    });

    return () => {
      cancelled = true;
    };
  }, [activeTab, fetchPageData]);

  const handleCloseTab = useCallback((id: string) => {
    setTabs(prev => {
      const next = prev.filter(t => t.id !== id);
      setActiveTabId(currentActive => {
        if (currentActive === id && next.length > 0) {
          return next[next.length - 1].id;
        }
        return currentActive;
      });
      return next;
    });
  }, []);

  const handleAddTab = useCallback(() => {
    const url = prompt('请输入网站链接 (URL):', 'https://');
    if (!url) return;
    const title = prompt('请输入标签标题:', 'New Tab');
    if (!title) return;

    const newTab: TabInfo = {
      id: Date.now().toString(),
      title,
      url,
      closable: true
    };
    setTabs(prev => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, []);

  const handleSelectCard = useCallback((card: CardType) => {
    setSavedItems(prev => {
      if (!prev.find(item => item.key === card.key)) {
        return [card, ...prev];
      }
      return prev;
    });
  }, []);

  const handleViewCard = useCallback((card: CardType) => {
    if (cardTypeIsItem(card)) {
      const url = card.info[0].url;
      updateViewers((prev, currentOrder) => {
        const existing = prev.find(v => v.url === url);
        if (existing) {
          return prev.map(v => v.url === url ? { ...v, order: currentOrder, show: true, key: card.key, card } : v);
        }

        const next = [...prev];
        if (next.length >= 20) {
          let minIndex = 0;
          for (let i = 1; i < next.length; i++) {
            if (next[i].order < next[minIndex].order) minIndex = i;
          }
          next.splice(minIndex, 1);
        }
        next.push({ url, order: currentOrder, show: true, key: card.key, card });
        return next;
      }, true);
    } else if (card.type === 'list') {
      window.alert('todo');
    }
  }, [updateViewers]);

  const loadMore = useCallback(() => {
    // 即使有 error，只要用户继续滚动或重试，也允许重新触发
    if (!loading && !loadingMore && items.length > 0) {
      fetchPageData(page + 1, true);
    }
  }, [loading, loadingMore, items.length, page, fetchPageData]);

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
        fetchPageData(target, false);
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

      {/* 左侧列表 */}
      <div className="w-1/2 flex flex-col border-r border-gray-700 relative">
        {/* Tab 栏 */}
        <div className="flex border-b border-gray-700 overflow-x-auto bg-gray-800 shrink-0" style={{ scrollbarWidth: 'none' }}>
          {tabs.map(tab => (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`group flex items-center px-4 py-2 cursor-pointer border-r border-gray-700 min-w-max text-sm select-none transition-colors ${
                activeTabId === tab.id ? 'bg-gray-700 text-white font-bold' : 'text-gray-400 hover:bg-gray-700/50 hover:text-gray-200'
              }`}
            >
              <span>{tab.title}</span>
              {tab.closable && (
                <span
                  className="ml-2 w-4 h-4 flex items-center justify-center rounded hover:bg-gray-500 text-gray-400 hover:text-white transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTab(tab.id);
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
        <div className="flex-1 p-4 relative">
          {loading && items.length === 0 && <div className="text-gray-400 absolute inset-0 flex items-center justify-center">加载中... (正在后台打开页面解析)</div>}
          {error && items.length === 0 && <div className="text-red-400 absolute inset-0 flex items-center justify-center">错误: {error}</div>}
          {!loading && !error && items.length === 0 && (
            <div className="text-gray-500 absolute inset-0 flex items-center justify-center">暂无数据</div>
          )}

          <VirtuosoGrid
            key={exploreGridKey}
            style={{ height: '100%' }}
            data={items}
            endReached={loadMore}
            components={{
              List: GridContainer,
              Footer: () => (
                <div className="w-full col-span-3 pb-4">
                  {loadingMore && <div className="text-center text-gray-400">正在加载下一页...</div>}
                  {error && items.length > 0 && <div className="text-center text-red-400 cursor-pointer" onClick={loadMore}>加载失败，点击重试: {error}</div>}
                </div>
              )
            }}
            itemContent={(index, item) => (
              <CardUI key={`${item.key}_${index}`} data={item} imageSrcOverride={testImageUrl} onClick={handleSelectCard} onCopy={handleCopy} />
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
            已保存至内存 ({savedItems.length})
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
                    <RecentCard key={viewer.url} data={viewer.card} imageSrcOverride={testImageUrl} onClick={handleViewCard} />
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
              itemContent={(index, item) => (
                <CardUI key={`${item.key}_${index}`} data={item} imageSrcOverride={testImageUrl} onClick={handleViewCard} onCopy={handleCopy} />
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
            setSavedItems(prev => prev.filter(item => item.key !== v.key));
            updateViewers(prev => prev.filter(u => u.url !== v.url));
          }}
          onMinimize={() => updateViewers(prev => prev.map(u => u.url === v.url ? { ...u, show: false } : u))}
          onClose={() => updateViewers(prev => prev.filter(u => u.url !== v.url))}
        />
      ))}
    </div>
  )
}

export default App
