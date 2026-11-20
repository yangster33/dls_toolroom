// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { logger } from '@/utils/logger'
import { trackPageview } from '@/utils/baiduAnalytics'
import DlsSidebar from '@/components/layout/DlsSidebar.vue'

// 定义路由配置
// meta.depth 表示页面在信息层级里的深度（0 首页 / 1 索引 / 2 详情），
// 转场方向据此判断：进入深层为 forward，返回浅层为 back。
const routes = [
  {
    path: '/',
    component: DlsSidebar,
    children: [
      {
        path: '',
        name: 'Index',
        meta: { depth: 0 },
        component: () => import('@/views/pages/home/IndexPage.vue'),
      },
      {
        path: 'tools',
        name: 'Tools',
        meta: { depth: 1 },
        component: () => import('@/views/pages/home/ToolsView.vue'),
      },
      {
        name: 'About',
        path: 'about',
        meta: { depth: 1 },
        component: () => import('@/views/pages/about/AboutView.vue'),
      },
      {
        path: 'home',
        redirect: { name: 'Index' },
      },
      {
        path: 'tools/:toolId',
        name: 'ToolDetail',
        meta: { depth: 2 },
        component: () => import('@/views/layouts/ToolDetailView.vue'),
      },
      {
        path: 'donate',
        name: 'Donate',
        meta: { depth: 1 },
        component: () => import('@/views/pages/donate/DonatePage.vue'),
      },
      {
        path: 'standards',
        name: 'Standards',
        meta: { depth: 1 },
        component: () => import('@/features/standards/pages/StandardsListPage.vue'),
      },
      {
        path: 'standards/:sourceId',
        name: 'StandardDetail',
        meta: { depth: 2 },
        component: () => import('@/features/standards/pages/StandardDetailPage.vue'),
      },
      {
        path: ':pathMatch(.*)*',
        name: 'NotFound',
        meta: { depth: 1 },
        component: () => import('@/views/pages/404/NotFoundPage.vue'),
      },
    ],
  },
]

// 创建路由实例
const router = createRouter({
  // 使用 HTML5 历史模式
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,

  // 滚动行为配置
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    if (to.hash) {
      return { el: to.hash, top: 80 }
    }
    return { top: 0 }
  },
})

// 统一页面访问追踪
router.afterEach((to) => {
  // 百度统计：SPA 路由切换不会自动上报，这里补一次 PV
  trackPageview(to.fullPath)

  const pageName = to.name as string
  const pagePath = to.path
  // 标准库详情页的参数名是 sourceId，不是 toolId；不兼容会把所有详情页统计挤到同一个 key
  const toolId = (to.params.sourceId ?? to.params.toolId) as string | undefined
  const timestamp = Date.now()
  const userAgent = navigator.userAgent
  const referrer = document.referrer

  logger.log(`${pageName} 被访问`, {
    pageName,
    path: pagePath,
    toolId,
    timestamp,
    userAgent,
    referrer,
  })

  // 发送页面访问统计到后端
  fetch(`/api/page-stats/${toolId || (pageName as string) || 'index'}/view`, {
    method: 'POST',
  }).catch(() => {
    /* 静默失败，不影响页面功能 */
  })
})

export default router
