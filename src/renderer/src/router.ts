import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/dashboard', component: () => import('./views/Dashboard.vue') },
  { path: '/organisation', component: () => import('./views/Organisation.vue') },
  { path: '/expenses', component: () => import('./views/Expenses.vue') },
  {
    path: '/expenses/new',
    component: () => import('./views/transactions/ExpenseTransactionWizardPage.vue')
  },
  {
    path: '/expenses/:id/edit',
    component: () => import('./views/transactions/ExpenseTransactionWizardPage.vue')
  },
  { path: '/transactions', component: () => import('./views/Transactions.vue') },
  {
    path: '/buchung/neu',
    component: () => import('./views/transactions/TransactionCreatePage.vue')
  },
  {
    path: '/buchung/rechnung/neu',
    component: () => import('./views/transactions/InvoiceTransactionWizardPage.vue')
  },
  {
    path: '/buchung/ausgabe/neu',
    component: () => import('./views/transactions/ExpenseTransactionWizardPage.vue')
  },
  {
    path: '/buchung/privat/neu',
    component: () => import('./views/transactions/PrivateTransactionWizardPage.vue')
  },
  { path: '/time-tracking', component: () => import('./views/TimeTracking.vue') },
  {
    path: '/time-tracking/new',
    component: () => import('./views/time-tracking/TimeEntryEditorPage.vue')
  },
  {
    path: '/time-tracking/:id/edit',
    component: () => import('./views/time-tracking/TimeEntryEditorPage.vue')
  },
  { path: '/invoices', component: () => import('./views/Invoices.vue') },
  {
    path: '/invoices/new',
    component: () => import('./views/transactions/InvoiceTransactionWizardPage.vue')
  },
  {
    path: '/invoices/:id/edit',
    component: () => import('./views/transactions/InvoiceTransactionWizardPage.vue')
  },
  { path: '/invoice-templates', component: () => import('./views/InvoiceTemplates.vue') },
  { path: '/income/import', component: () => import('./views/income/IncomeImportPage.vue') },
  { path: '/income/new', component: () => import('./views/income/DirectIncomePage.vue') },
  { path: '/income/:id/edit', component: () => import('./views/income/DirectIncomePage.vue') },
  { path: '/assets', component: () => import('./views/Assets.vue') },
  { path: '/customers', component: () => import('./views/Customers.vue') },
  { path: '/year-end', component: () => import('./views/year-end/YearEndPage.vue') },
  { path: '/trash', component: () => import('./views/Trash.vue') },
  { path: '/settings', component: () => import('./views/Settings.vue') },
  { path: '/dev', component: () => import('./views/DevPage.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
