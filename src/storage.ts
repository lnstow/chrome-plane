import { Library, type LibraryData } from './item-merge'
import type { CardType, CardTypeItem, CardTypeList, HistoryEntry } from './model'

const stores = ['items', 'lists', 'history']

function request<T>(query: IDBRequest<T>) {
    return new Promise<T>((resolve, reject) => {
        query.onsuccess = () => resolve(query.result)
        query.onerror = () => reject(query.error)
    })
}

export async function openLibrary() {
    const pending = indexedDB.open('plane', 1)
    pending.onupgradeneeded = () => {
        for (const name of stores) pending.result.createObjectStore(name)
    }
    const db = await request(pending)
    const tx = db.transaction(stores)
    const [items, lists, history] = await Promise.all([
        request<CardTypeItem[]>(tx.objectStore('items').getAll()),
        request<CardTypeList[]>(tx.objectStore('lists').getAll()),
        request<HistoryEntry[] | undefined>(tx.objectStore('history').get('order')),
    ])
    const library = new Library({
        items: new Map(items.map(item => [item.key, item])),
        lists: new Map(lists.map(list => [list.key, list])),
        history: history ?? [],
    })
    return { db, library }
}

// 同一事务提交别名合并、作品引用和清单顺序。清单数组整体读写，不依赖对象仓库的键排序。
export function saveChanges(db: IDBDatabase, prev: LibraryData, next: LibraryData) {
    return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        const sync = (name: string, before: Map<string, CardType>, after: Map<string, CardType>) => {
            const store = tx.objectStore(name)
            for (const [id, card] of after) if (before.get(id) !== card) store.put(card, id)
            for (const id of before.keys()) if (!after.has(id)) store.delete(id)
        }
        sync('items', prev.items, next.items)
        sync('lists', prev.lists, next.lists)
        if (prev.history !== next.history) tx.objectStore('history').put(next.history, 'order')
    })
}
