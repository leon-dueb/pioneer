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
  { path: '/buchung/neu', component: () => import('./views/transactions/TransactionCreatePage.vue') },
  { path: '/buchung/rechnung/neu', component: () => import('./views/transactions/InvoiceTransactionWizardPage.vue') },
  { path: '/buchung/ausgabe/neu', component: () => import('./views/transactions/ExpenseTransactionWizardPage.vue') },
  { path: '/buchung/privat/neu', component: () => import('./views/transactions/PrivateTransactionWizardPage.vue') },
  { path: '/buchung/weitere/neu', component: () => import('./views/transactions/OtherTransactionWizardPage.vue') },
  { path: '/time-tracking', component: () => import('./views/TimeTracking.vue') },
  { path: '/time-tracking/new', component: () => import('./views/time-tracking/TimeEntryEditorPage.vue') },
  { path: '/time-tracking/:id/edit', component: () => import('./views/time-tracking/TimeEntryEditorPage.vue') },
  { path: '/invoices', component: () => import('./views/Invoices.vue') },
  { path: '/invoices/new', component: () => import('./views/invoices/InvoiceEditorPage.vue') },
  { path: '/invoices/:id/edit', component: () => import('./views/invoices/InvoiceEditorPage.vue') },
  { path: '/invoice-templates', component: () => import('./views/InvoiceTemplates.vue') },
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
