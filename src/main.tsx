import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'virtual:uno.css'
import App from './App.tsx'
import { openLibrary } from './storage'

const root = createRoot(document.getElementById('root')!)
openLibrary().then(({ db, library }) => {
  root.render(<StrictMode><App db={db} initial={library} /></StrictMode>)
}).catch(error => {
  console.error(error)
  root.render(<p role="alert">无法读取本地清单，请检查 IndexedDB 后刷新页面。</p>)
})
