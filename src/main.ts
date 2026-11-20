import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createHead } from 'unhead/client'
import { headSymbol } from '@unhead/vue'
import App from './App.vue'
import router from './router'
import { initBaiduAnalytics } from './utils/baiduAnalytics'
import { initPageMotion } from './composables/usePageMotion'
import './assets/main.css'
import './assets/motion.css'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

const app = createApp(App)
const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

const head = createHead()
app.provide(headSymbol, head)

// 百度统计：仅在正式域名启用，注入失败/域名不符时静默跳过
initBaiduAnalytics()

// 页面转场：包装 router 的导航方法，必须在首次导航前完成
initPageMotion(router)

app.use(pinia)
app.use(router)
app.mount('#app')
