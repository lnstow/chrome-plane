import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Library } from './item-merge'
import { saveChanges } from './storage'

export function useLibrary(db: IDBDatabase, initial: Library) {
    const [library, setLibrary] = useState(initial)
    const [storageError, setStorageError] = useState(false)
    const current = useRef(initial)

    // 列表响应、详情上报和点击都基于最近一次提交，避免异步回调覆盖新数据。
    const commit = useCallback(<T,>(change: (draft: Library) => T) => {
        const previous = current.current
        const draft = new Library(previous)
        const result = change(draft)
        current.current = draft
        setLibrary(draft)
        void saveChanges(db, previous, draft).catch(error => {
            console.error(error)
            setStorageError(true)
        })
        return result
    }, [db])

    useEffect(() => api.init((parsed, viewerUrl) => {
        const known = current.current.items.get(parsed.rj)
        if (known?.sources.some(source => source.url === viewerUrl)) {
            commit(draft => draft.merge(parsed))
        }
    }), [commit])

    return { library, commit, storageError }
}
