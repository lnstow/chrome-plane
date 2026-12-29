import { normalizeRj, type ParsedItem, type ParsedName } from './model'
import { getSite } from './sites'

export interface PageResult {
    items: ParsedItem[]
    hasNext: boolean
}

interface RequestContext {
    clear: (result?: PageResult, error?: string) => void
}

const pending = new Map<HTMLIFrameElement, RequestContext>()

function validName(value: ParsedName, origin: string) {
    return typeof value?.name === 'string' && !!value.name.trim()
        && (value.url === undefined || (typeof value.url === 'string' && URL.parse(value.url)?.origin === origin))
        && (value.aliases === undefined || (Array.isArray(value.aliases) && value.aliases.every(alias => typeof alias === 'string')))
}

function validItem(item: ParsedItem, origin: string) {
    return typeof item?.rj === 'string' && !!normalizeRj(item.rj) && normalizeRj(item.rj) === item.rj
        && typeof item.source?.url === 'string' && URL.parse(item.source.url)?.origin === origin
        && item.source.siteId === getSite(origin)?.id
        && (item.title === undefined || typeof item.title === 'string')
        && (item.cover === undefined || (typeof item.cover === 'string' && /^https?:$/.test(URL.parse(item.cover)?.protocol ?? '')))
        && [item.circle, item.cv].every(group => group === undefined
            || (Array.isArray(group) && group.every(name => validName(name, origin))))
}

export const api = {
    init(onItem: (item: ParsedItem, viewerUrl: string) => void) {
        function handleMessage(event: MessageEvent) {
            if (!event.source || typeof event.data?.type !== 'string' || !event.data.type.startsWith('PLANE_') || !getSite(event.origin)) return
            const frame = [...document.querySelectorAll<HTMLIFrameElement>('iframe')]
                .find(el => el.contentWindow === event.source)
            if (!frame || new URL(frame.src).origin !== event.origin) return
            const request = pending.get(frame)
            const { type, data } = event.data
            switch (type) {
                case 'PLANE_IFRAME_CLOUDFLARE':
                    if (request) Object.assign(frame.style, { opacity: '1', pointerEvents: 'auto' })
                    break
                case 'PLANE_IFRAME_READY':
                    frame.contentWindow?.postMessage({ type: 'PLANE_REQUEST_DATA' }, event.origin)
                    break
                case 'PLANE_RECV_LIST':
                    if (!request) return
                    if (Array.isArray(data?.items) && data.items.every((item: ParsedItem) => validItem(item, event.origin))) {
                        request.clear({ items: data.items, hasNext: data.hasNext === true })
                    } else request.clear(undefined, '站点返回的列表格式不正确')
                    break
                case 'PLANE_RECV_ITEM':
                    if (request) request.clear(undefined, '这是作品详情页，请输入列表地址')
                    else if (frame.title === 'viewer' && validItem(data, event.origin)) onItem(data, frame.src)
                    break
                case 'PLANE_PARSE_FAILED':
                    request?.clear(undefined, '无法识别列表，请检查站点页面')
            }
        }
        window.addEventListener('message', handleMessage)
        return () => window.removeEventListener('message', handleMessage)
    },

    getList(url: string, signal: AbortSignal, container: HTMLElement): Promise<PageResult> {
        return new Promise((resolve, reject) => {
            if (!getSite(url)) return reject(new Error('暂不支持该站点'))
            signal.throwIfAborted()
            const frame = document.createElement('iframe')
            // 为动态站点预留整页卡片的渲染空间，避免只解析到首屏。
            const height = getSite(url)?.id === 'asmrOne' ? 3600 : 1080
            frame.name = 'plane-list'
            frame.tabIndex = -1
            Object.assign(frame.style, {
                position: 'absolute', left: '0', top: '0', width: '1920px', height: height + 'px',
                opacity: '0', pointerEvents: 'none', transformOrigin: 'top left', zIndex: '10000',
                scale: String(Math.min(1, container.clientWidth / 1920, container.clientHeight / height)),
            })
            frame.sandbox = 'allow-scripts allow-same-origin allow-forms'
            const clear = (result?: PageResult, error?: string) => {
                pending.delete(frame)
                clearTimeout(timer)
                signal.removeEventListener('abort', abort)
                frame.remove()
                if (result) resolve(result)
                else reject(new Error(error || '加载列表超时，请重试'))
            }
            const abort = () => clear(undefined, '已取消请求')
            const timer = window.setTimeout(clear, 30000)
            pending.set(frame, { clear })
            signal.addEventListener('abort', abort, { once: true })
            frame.src = url
            // 站点要求验证时只在所属列表显示，不遮挡其他 Tab 或窗口。
            container.appendChild(frame)
        })
    },
}
