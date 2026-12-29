import { hasNextPage, parsePage } from './sites'
import { getSite } from '../sites'

const host = window.top
const site = getSite(location.href)
if (site && host && window.parent === host && host !== window) {
    const extensionOrigin = chrome.runtime.getURL('').replace(/\/$/, '')
    const notify = (type: string, data?: unknown) => host.postMessage({ type, data }, extensionOrigin)
    let requested = false
    let attempts = 0
    let firstCardAt = 0
    function report() {
        if (document.title === 'Just a moment...' || document.title === '请稍候…') {
            notify('PLANE_IFRAME_CLOUDFLARE')
            window.setTimeout(report, 1000)
            return
        }
        const data = parsePage()
        // 动态页的卡片与封面分批出现。空状态须由解析器明确确认。
        attempts++
        if (data && !firstCardAt) firstCardAt = Date.now()
        const waiting = site?.id === 'asmrOne' && Array.isArray(data)
            && data.some(item => !item.cover) && Date.now() - firstCardAt < 5000
        if ((!data && attempts < 70) || waiting) {
            window.setTimeout(report, 250)
            return
        }
        if (data === undefined) {
            notify('PLANE_PARSE_FAILED')
        } else if (Array.isArray(data)) {
            notify('PLANE_RECV_LIST', { items: data, hasNext: hasNextPage(document, location.href) })
        } else {
            notify('PLANE_RECV_ITEM', data)
            if (site?.id === 'japaneseasmr') {
                // 保持原有观看窗口行为，站内跳转由清单的入口处理。
                document.addEventListener('click', event => {
                    if (event.target instanceof Element && event.target.closest('a')) {
                        event.preventDefault()
                        event.stopImmediatePropagation()
                    }
                }, true)
            }
        }
    }

    window.addEventListener('message', event => {
        if (event.source !== host || event.origin !== extensionOrigin || requested) return
        if (event.data?.type === 'PLANE_REQUEST_DATA') {
            requested = true
            report()
        }
    })

    // document_idle 也可能在 load 之后注入。
    if (document.readyState === 'complete') notify('PLANE_IFRAME_READY')
    else window.addEventListener('load', () => notify('PLANE_IFRAME_READY'), { once: true })
}
