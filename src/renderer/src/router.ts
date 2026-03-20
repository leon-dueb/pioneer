import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/dashboard', component: () => import('./views/Dashboard.vue') },
  { path: '/transactions', component: () => import('./views/Transactions.vue') },
  { path: '/invoices', component: () => import('./views/Invoices.vue') },
  { path: '/assets', component: () => import('./views/Assets.vue') },
  { path: '/customers', component: () => import('./views/Customers.vue') },
  { path: '/year-end', component: () => import('./views/year-end/YearEndPage.vue') },
  { path: '/settings', component: () => import('./views/Settings.vue') },
  { path: '/dev', component: () => import('./views/DevPage.vue') }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
