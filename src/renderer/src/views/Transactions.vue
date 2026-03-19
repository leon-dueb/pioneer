<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Plus, Filter, FileText, Receipt, Search } from 'lucide-vue-next'
import { activeYear } from '../composables/useAppState'
import { useTransactions } from '../composables/useTransactions'
import type { Settings, Category, Project, Transaction } from '../../../shared/types'
import TransactionDialog from '../components/transactions/TransactionDialog.vue'

// Setup composables
const { transactions, loading, load } = useTransactions(activeYear)

// Data fetching for filters
const accounts = ref<Settings['accounts']>([])
const categories = ref<Category[]>([])
const projects = ref<Project[]>([])

// Filter state
const filterType = ref<string>('')
const filterCategory = ref<string>('')
const filterAccount = ref<string>('')
const filterProject = ref<string>('')
const filterSearch = ref<string>('')
const filterHasReceipt = ref<boolean>(false)

// Dialog state
const isDialogOpen = ref(false)
const editingTransaction = ref<Partial<Transaction> | null>(null)
const feedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)

const setFeedback = (type: 'success' | 'error' | 'info', message: string) => {
  feedback.value = { type, message }
}

onMounted(async () => {
  const settings = await window.api.settings.get()
  accounts.value = settings.accounts
  categories.value = await window.api.settings.getCategories()
  projects.value = await window.api.settings.getProjects()
})

const filteredTransactions = computed(() => {
  return transactions.value.filter(t => {
    if (filterType.value && t.type !== filterType.value) return false
    if (filterCategory.value && t.category_name !== filterCategory.value) return false
    if (filterAccount.value && t.account_name !== filterAccount.value) return false
    if (filterProject.value && t.project_id !== filterProject.value) return false
    if (filterHasReceipt.value && !t.file_path) return false
    if (filterSearch.value) {
      const search = filterSearch.value.toLowerCase()
      const desc = t.description?.toLowerCase() || ''
      const notes = t.notes?.toLowerCase() || ''
      if (!desc.includes(search) && !notes.includes(search)) return false
    }
    return true
  })
})

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('de-CH', { style: 'currency', currency: 'CHF' }).format(amount)
}

const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString('de-CH')
}

const getMissingAmountTooltip = (t: Transaction) => {
  if (t.business_use_percent < 100 && t.type === 'expense') {
    return `Privatanteil: ${100 - t.business_use_percent}%, Effektiv fürs Geschäft: ${formatCurrency(amountEffective(t))}`
  }
  return ''
}

const amountEffective = (t: Transaction) => {
  return t.amount * (t.business_use_percent / 100)
}

const formatTransactionType = (type: string) => {
  const map: Record<string, string> = {
    'income': 'Einnahme',
    'expense': 'Ausgabe',
    'capital_expenditure': 'Investition',
    'private_einlage': 'Privateinlage',
    'private_entnahme': 'Privatentnahme'
  }
  return map[type] || type
}

const sanitizeFilePart = (value: string) => {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9\-_ ]/g, '')
    .replace(/\s+/g, '_')
  return cleaned || 'Beleg'
}

const getTypeColor = (type: string) => {
  const map: Record<string, string> = {
    'income': 'text-green-500 bg-green-500/10 border-green-500/20',
    'expense': 'text-red-500 bg-red-500/10 border-red-500/20',
    'capital_expenditure': 'text-blue-500 bg-blue-500/10 border-blue-500/20',
    'private_einlage': 'text-purple-500 bg-purple-500/10 border-purple-500/20',
    'private_entnahme': 'text-orange-500 bg-orange-500/10 border-orange-500/20'
  }
  return map[type] || 'text-neutral-500 bg-neutral-500/10 border-neutral-500/20'
}

const openCreateDialog = () => {
  editingTransaction.value = null
  isDialogOpen.value = true
}

const openEditDialog = (t: Transaction) => {
  editingTransaction.value = Object.assign({}, t)
  isDialogOpen.value = true
}

const handleSaveTransaction = async (params: any) => {
  if (params.action === 'delete' && params.id) {
    if (confirm('Bist du sicher, dass du diese Buchung löschen möchtest?')) {
      await window.api.transactions.softDelete(params.id)
      isDialogOpen.value = false
      load()
      setFeedback('info', 'Buchung wurde geloescht.')
    }
    return
  }

  // Extract file processing
  const filePathToSave = params._filePathToSave as string | null | undefined
  const fileNameToSave = params._fileNameToSave as string | undefined
  const fileBase64ToSave = params._fileBase64ToSave as string | undefined
  delete params._filePathToSave
  delete params._fileNameToSave
  delete params._fileBase64ToSave

  if (filePathToSave || fileBase64ToSave) {
    const extSource = filePathToSave || fileNameToSave || 'receipt.bin'
    const extPart = extSource.split('.').pop() || 'bin'
    const ext = extPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
    const safeDesc = sanitizeFilePart(params.description || 'Beleg')
    const nextNumber = await window.api.transactions.getNextReceiptNumber(activeYear.value)
    const seq = String(nextNumber).padStart(3, '0')
    const formatStr = `REC-${activeYear.value}-${seq}_${safeDesc}.${ext}`

    let relativePath: string

    if (filePathToSave) {
      relativePath = await window.api.transactions.saveReceipt(filePathToSave, activeYear.value, formatStr)
    } else if (fileBase64ToSave) {
      relativePath = await window.api.transactions.saveReceiptBuffer(
        fileBase64ToSave,
        activeYear.value,
        formatStr
      )
    } else {
      throw new Error('Beleg konnte nicht gespeichert werden (keine gueltige Dateiquelle).')
    }

    params.file_path = relativePath
    setFeedback('success', `Beleg gespeichert unter ${relativePath}`)
  }

  if (params.id) {
    await window.api.transactions.update(params.id, params)
  } else {
    await window.api.transactions.create(params)
  }

  isDialogOpen.value = false
  load()
  if (!filePathToSave) {
    setFeedback('success', 'Buchung gespeichert.')
  }
}

const openReceipt = async (relativePath: string) => {
  try {
    await window.api.transactions.openReceipt(relativePath)
    setFeedback('info', `Beleg in Finder geoeffnet: ${relativePath}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setFeedback('error', `Beleg konnte nicht geoeffnet werden: ${message}`)
  }
}
</script>

<template>
  <div class="h-full flex flex-col p-8 pb-20 max-w-7xl mx-auto space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-3xl font-bold mb-2">Einnahmen & Ausgaben</h1>
        <p class="text-neutral-400">Buchungen für das Jahr {{ activeYear }}</p>
      </div>
      
      <button @click="openCreateDialog" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2">
        <Plus class="w-5 h-5" />
        E&A erfassen
      </button>
    </div>

    <div
      v-if="feedback"
      class="rounded-xl border px-4 py-3 text-sm"
      :class="
        feedback.type === 'success'
          ? 'border-emerald-700/50 bg-emerald-950/20 text-emerald-300'
          : feedback.type === 'error'
            ? 'border-red-700/50 bg-red-950/20 text-red-300'
            : 'border-blue-700/50 bg-blue-950/20 text-blue-300'
      "
    >
      {{ feedback.message }}
    </div>

    <!-- Filters -->
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-4">
      <div class="flex items-center gap-4 border-b border-neutral-800 pb-4">
        <div class="flex-1 relative">
          <Search class="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            v-model="filterSearch"
            type="text"
            placeholder="Suchen nach Beschreibung oder Notizen..."
            class="w-full bg-neutral-950 border border-neutral-800 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
          />
        </div>
        
        <label class="flex items-center gap-2 cursor-pointer text-sm font-medium text-neutral-300 hover:text-white transition-colors">
          <input type="checkbox" v-model="filterHasReceipt" class="rounded border-neutral-700 bg-neutral-900 text-blue-600 focus:ring-blue-500 focus:ring-offset-neutral-900" />
          Nur mit Beleg
        </label>
      </div>

      <div class="flex items-center gap-4 overflow-x-auto pb-2 -mb-2">
        <!-- Type Filter -->
        <select v-model="filterType" class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors shrink-0">
          <option value="">Alle Typen</option>
          <option value="income">Einnahme</option>
          <option value="expense">Ausgabe</option>
          <option value="capital_expenditure">Investition</option>
          <option value="private_einlage">Privateinlage</option>
          <option value="private_entnahme">Privatentnahme</option>
        </select>

        <!-- Category Filter -->
        <select v-model="filterCategory" class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors shrink-0">
          <option value="">Alle Kategorien</option>
          <option v-for="cat in categories" :key="cat.name" :value="cat.name">{{ cat.name }}</option>
        </select>

        <!-- Account Filter -->
        <select v-model="filterAccount" class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors shrink-0">
          <option value="">Alle Konten</option>
          <option v-for="acc in accounts" :key="acc.name" :value="acc.name">{{ acc.name }}</option>
        </select>

        <!-- Project Filter -->
        <select v-model="filterProject" class="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors shrink-0">
          <option value="">Alle Projekte</option>
          <option v-for="proj in projects" :key="proj.id" :value="proj.id">{{ proj.name }}</option>
        </select>
      </div>
    </div>

    <!-- Table -->
    <div class="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden flex-1 flex flex-col">
      <div v-if="loading" class="flex-1 flex items-center justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
      </div>
      
      <div v-else-if="transactions.length === 0" class="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <Receipt class="w-16 h-16 text-neutral-800 mb-4" />
        <h3 class="text-lg font-medium text-white mb-2">Keine Buchungen vorhanden</h3>
        <p class="text-neutral-500 max-w-md">Für das Jahr {{ activeYear }} wurden noch keine Einnahmen oder Ausgaben erfasst.</p>
      </div>

      <div v-else-if="filteredTransactions.length === 0" class="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <Filter class="w-12 h-12 text-neutral-800 mb-4" />
        <h3 class="text-lg font-medium text-white mb-2">Keine Treffer</h3>
        <p class="text-neutral-500">Es wurden keine Buchungen gefunden, die den gewählten Filtern entsprechen.</p>
        <button @click="filterType = ''; filterCategory = ''; filterAccount = ''; filterProject = ''; filterSearch = ''; filterHasReceipt = false" class="mt-4 text-sm text-blue-500 hover:text-blue-400 font-medium transition-colors">
          Filter zurücksetzen
        </button>
      </div>

      <div v-else class="overflow-auto flex-1">
        <table class="w-full text-left border-collapse text-sm">
          <thead class="bg-neutral-950/50 sticky top-0 z-10">
            <tr>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 w-24">Datum</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Typ</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Kategorie / Projekt</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Konto</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800">Beschreibung</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-right">Betrag</th>
              <th class="py-3 px-4 font-semibold text-neutral-400 border-b border-neutral-800 text-center w-16">Beleg</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-800/50">
            <tr v-for="t in filteredTransactions" :key="t.id" @click="openEditDialog(t)" class="hover:bg-neutral-800/30 transition-colors group cursor-pointer">
              <td class="py-3 px-4 text-neutral-300 whitespace-nowrap">{{ formatDate(t.date) }}</td>
              <td class="py-3 px-4">
                <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border" :class="getTypeColor(t.type)">
                  {{ formatTransactionType(t.type) }}
                </span>
              </td>
              <td class="py-3 px-4">
                <div class="flex flex-col gap-1">
                  <span v-if="t.category_name" class="text-neutral-300 font-medium truncate max-w-[150px]">{{ t.category_name }}</span>
                  <span v-else class="text-neutral-600 italic">-</span>
                  <span v-if="t.project_id" class="text-xs text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded-sm w-fit truncate max-w-[150px]">
                    {{ projects.find(p => p.id === t.project_id)?.name || 'Projekt' }}
                  </span>
                </div>
              </td>
              <td class="py-3 px-4">
                <div class="flex items-center gap-2">
                  <span class="text-neutral-300">{{ t.account_name || '-' }}</span>
                  <span v-if="t.account_type === 'private'" class="px-1.5 py-0.5 bg-neutral-800 text-neutral-400 text-[10px] uppercase font-bold tracking-wider rounded">Privat</span>
                </div>
              </td>
              <td class="py-3 px-4">
                <div class="flex flex-col">
                  <span class="text-neutral-200 font-medium truncate max-w-[200px]" :title="t.description || ''">{{ t.description || '-' }}</span>
                  <span v-if="t.notes" class="text-xs text-neutral-500 truncate max-w-[200px]" :title="t.notes">{{ t.notes }}</span>
                </div>
              </td>
              <td class="py-3 px-4 text-right">
                <div class="flex flex-col items-end">
                  <span class="font-medium" :class="t.type === 'expense' ? 'text-white' : 'text-white'">
                    <span v-if="t.type === 'expense'" class="text-neutral-500 mr-1">-</span>
                    <span v-else-if="t.type === 'income'" class="text-green-500 mr-1">+</span>
                    {{ formatCurrency(t.amount) }}
                  </span>
                  
                  <!-- Effective Amount Tooltip/Badge if BUP < 100% -->
                  <span 
                    v-if="t.business_use_percent < 100" 
                    class="text-xs text-orange-400 flex items-center gap-1 cursor-help mt-0.5"
                    :title="getMissingAmountTooltip(t)"
                  >
                    {{ t.business_use_percent }}% geschäftlich
                  </span>
                </div>
              </td>
              <td class="py-3 px-4 text-center">
                <button
                  v-if="t.file_path"
                  class="text-neutral-500 hover:text-white transition-colors p-1"
                  title="Beleg oeffnen"
                  @click.stop="openReceipt(t.file_path)"
                >
                  <FileText class="w-4 h-4 mx-auto" />
                </button>
                <span v-else class="text-neutral-700">-</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Dialog -->
    <TransactionDialog
      v-if="isDialogOpen"
      :transaction="editingTransaction"
      :accounts="accounts"
      :categories="categories"
      :projects="projects"
      :active-year="activeYear"
      @close="isDialogOpen = false"
      @save="handleSaveTransaction"
    />
  </div>
</template>
