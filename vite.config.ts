import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 깃허브 페이지는 https://<계정>.github.io/welog/ 하위 경로로 열린다
export default defineConfig({
  base: '/welog/',
  plugins: [react()],
})
