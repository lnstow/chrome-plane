// ASMR Online 的 QIntersection 在跨域 iframe 中会一直等待非空 rootBounds。
// 仅在扩展嵌入的作品列表中，以本页文档作为默认观察区域。
if (window.name === 'plane-list' && location.ancestorOrigins[0]?.startsWith('chrome-extension://')) {
    window.IntersectionObserver = class extends IntersectionObserver {
        constructor(callback, options) {
            super(callback, { ...options, root: options?.root ?? document })
        }
    }
}
