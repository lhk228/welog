import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StoreProvider } from './store'
import { ToastProvider } from './toast'
import { applyFont, currentFont } from './font'
import { installSmoothScroll } from './smoothScroll'

// 그리기 전에 고른 글꼴을 붙여 글꼴이 한 번 바뀌어 보이지 않게
applyFont(currentFont())
installSmoothScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </StoreProvider>
  </StrictMode>,
)
