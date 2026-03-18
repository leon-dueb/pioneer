<script setup lang="ts">
import { ref, onMounted, toRaw } from 'vue'
import { Plus, Trash2, CheckCircle2, Circle } from 'lucide-vue-next'
import type { Settings } from '../../../shared/types'

const settings = ref<Settings | null>(null)
const isSaving = ref(false)

onMounted(async () => {
  settings.value = await window.api.settings.get()
})

const saveCompanyInfo = async () => {
  if (!settings.value) return
  isSaving.value = true
  await window.api.settings.setCompany(structuredClone(toRaw(settings.value.company)))
  isSaving.value = false
}

const addAccount = () => {
  if (!settings.value) return
  settings.value.accounts.push({ name: 'Neues Konto', type: 'business', is_default: false })
  saveAccounts()
}

const removeAccount = (index: number) => {
  if (!settings.value) return
  if (settings.value.accounts[index].is_default) return // Prevent deleting default
  settings.value.accounts.splice(index, 1)
  saveAccounts()
}

const setDefaultAccount = (index: number) => {
  if (!settings.value) return
  settings.value.accounts.forEach((acc, i) => {
    acc.is_default = i === index
  })
  saveAccounts()
}

const saveAccounts = async () => {
  if (!settings.value) return
  await window.api.settings.setAccounts(structuredClone(toRaw(settings.value.accounts)))
}

const saveActiveYear = async () => {
  if (!settings.value) return
  await window.api.settings.setActiveYear(settings.value.app.active_year)
}

const resetFolder = async () => {
  if (
    confirm(
      'Bist du sicher, dass du den Buchhaltungsordner ändern möchtest? Die App wird neu gestartet.'
    )
  ) {
    await window.api.settings.resetFolder()
  }
}
</script>

<template>
  <div class="p-8 max-w-4xl mx-auto space-y-10 pb-20">
    <div>
      <h1 class="text-3xl font-bold mb-2">Einstellungen</h1>
      <p class="text-neutral-400">Firmendaten, Konten und App-Konfiguration.</p>
    </div>

    <div v-if="settings" class="space-y-12">
      <!-- Active Year -->
      <section class="bg-[#111] border border-neutral-800 rounded-xl p-6">
        <h2 class="text-xl font-semibold mb-4">Aktives Buchungsjahr</h2>
        <div class="max-w-xs">
          <select
            v-model="settings.app.active_year"
            @change="saveActiveYear"
            class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors font-medium tracking-wider"
          >
            <option :value="2025">2025</option>
            <option :value="2026">2026</option>
            <option :value="2027">2027</option>
          </select>
        </div>
      </section>

      <!-- Company Info -->
      <section class="bg-[#111] border border-neutral-800 rounded-xl p-6">
        <h2 class="text-xl font-semibold mb-4">Firmendaten</h2>
        <div class="grid grid-cols-2 gap-6">
          <div class="col-span-2">
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >Firmenname</label
            >
            <input
              type="text"
              v-model="settings.company.name"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >Strasse</label
            >
            <input
              type="text"
              v-model="settings.company.street"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >Hausnummer</label
            >
            <input
              type="text"
              v-model="settings.company.street_number"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >PLZ</label
            >
            <input
              type="text"
              v-model="settings.company.zip"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >Ort</label
            >
            <input
              type="text"
              v-model="settings.company.city"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >E-Mail</label
            >
            <input
              type="email"
              v-model="settings.company.email"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >Telefon</label
            >
            <input
              type="text"
              v-model="settings.company.phone"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            />
          </div>

          <div class="col-span-2">
            <label class="block text-xs uppercase text-neutral-500 font-semibold mb-2 ml-1"
              >IBAN</label
            >
            <input
              type="text"
              v-model="settings.company.iban"
              class="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors tracking-widest font-mono"
            />
          </div>
        </div>

        <div class="mt-6 flex justify-end">
          <button
            @click="saveCompanyInfo"
            class="bg-white text-black px-6 py-2 rounded-lg text-sm font-semibold hover:bg-neutral-200 transition-colors"
          >
            {{ isSaving ? 'Speichere...' : 'Firmendaten speichern' }}
          </button>
        </div>
      </section>

      <!-- Accounts -->
      <section class="bg-[#111] border border-neutral-800 rounded-xl p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-xl font-semibold">Bankkonten</h2>
          <button
            @click="addAccount"
            class="flex items-center gap-2 text-sm text-neutral-400 hover:text-white transition-colors bg-neutral-900 border border-neutral-800 px-3 py-1.5 rounded-lg hover:bg-neutral-800"
          >
            <Plus class="w-4 h-4" />
            Konto hinzufügen
          </button>
        </div>

        <div class="space-y-3">
          <div
            v-for="(account, index) in settings.accounts"
            :key="index"
            class="flex gap-4 items-center bg-neutral-950 p-4 rounded-lg border border-neutral-800"
          >
            <button
              @click="setDefaultAccount(index)"
              class="text-neutral-500 hover:text-white transition-colors focus:outline-none flex-shrink-0"
              title="Als Standard setzen"
            >
              <CheckCircle2 v-if="account.is_default" class="w-5 h-5 text-green-500" />
              <Circle v-else class="w-5 h-5" />
            </button>

            <input
              type="text"
              v-model="account.name"
              @blur="saveAccounts"
              class="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
              placeholder="Kontoname"
            />

            <select
              v-model="account.type"
              @change="saveAccounts"
              class="w-40 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-500 transition-colors"
            >
              <option value="business">Geschäftskonto</option>
              <option value="private">Privatkonto</option>
            </select>

            <button
              @click="removeAccount(index)"
              :disabled="account.is_default"
              class="text-neutral-500 hover:text-red-500 transition-colors disabled:opacity-30 disabled:hover:text-neutral-500 p-2 focus:outline-none flex-shrink-0"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
      <!-- App Config / Reset -->
      <section class="bg-[#111] border border-neutral-800 rounded-xl p-6">
        <h2 class="text-xl font-semibold mb-4 text-red-500">Gefahrenzone</h2>
        <div
          class="flex items-center justify-between bg-neutral-950 p-4 rounded-lg border border-neutral-800"
        >
          <div>
            <h3 class="font-medium text-white">Buchhaltungsordner ändern</h3>
            <p class="text-sm text-neutral-500 mt-1">
              Entfernt die aktuelle Verknüpfung zum Datenordner. Die App startet neu und fragt
              erneut nach einem Ordner. Deine Daten bleiben auf der Festplatte erhalten.
            </p>
          </div>
          <button
            @click="resetFolder"
            class="bg-red-500/10 text-red-500 border border-red-500/20 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-500/20 transition-colors whitespace-nowrap ml-4"
          >
            Ordner zurücksetzen
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
