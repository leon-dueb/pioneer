import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/dashboard', component: () => import('./views/Dashboard.vue') },
  { path: '/imports', redirect: '/expenses/new' },
  { path: '/organisation', component: () => import('./views/Organisation.vue') },
  { path: '/expenses', component: () => import('./views/Expenses.vue') },
  { path: '/expenses/new', component: () => import('./views/expenses/ExpenseEditorPage.vue') },
  { path: '/expenses/:id/edit', component: () => import('./views/expenses/ExpenseEditorPage.vue') },
  { path: '/transactions', component: () => import('./views/Transactions.vue') },
  { path: '/invoices', component: () => import('./views/Invoices.vue') },
  { path: '/invoices/new', component: () => import('./views/invoices/InvoiceEditorPage.vue') },
  { path: '/invoices/:id/edit', component: () => import('./views/invoices/InvoiceEditorPage.vue') },
  { path: '/assets', component: () => import('./views/Assets.vue') },
  { path: '/customers', component: () => import('./views/Customers.vue') },
  { path: '/projects', component: () => import('./views/Projects.vue') },
  { path: '/year-end', component: () => import('./views/year-end/YearEndPage.vue') },
  { path: '/settings', component: () => import('./views/Settings.vue') },
  { path: '/dev', component: () => import('./views/DevPage.vue') }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
