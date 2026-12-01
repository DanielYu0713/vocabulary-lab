import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {VitePWA} from 'vite-plugin-pwa'

// https://vite.dev/config/
const base=process.env.VITE_BASE_PATH||'/'
export default defineConfig({base,plugins:[react(),VitePWA({registerType:'autoUpdate',manifest:{id:base,name:'Vocabulary Lab',short_name:'Vocab Lab',description:'個人化 TOEIC 單字複習',lang:'zh-TW',start_url:base,scope:base,display:'standalone',background_color:'#f7f8fc',theme_color:'#765fd7',icons:[{src:`${base}icon-192.png`,sizes:'192x192',type:'image/png',purpose:'any maskable'},{src:`${base}icon-512.png`,sizes:'512x512',type:'image/png',purpose:'any maskable'},{src:`${base}icon.svg`,sizes:'any',type:'image/svg+xml',purpose:'any'}]},workbox:{navigateFallback:`${base}index.html`,globPatterns:['**/*.{js,css,html,svg,png,woff2}']}})]})
