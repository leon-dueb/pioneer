<script setup lang="ts">
// The selected asset: its facts and the depreciation schedule, computed with the same rules the
// Jahresabschluss books (shared/depreciation.ts).
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  PhDotsThree,
  PhFolderOpen,
  PhPencilSimple,
  PhReceipt,
  PhSignOut,
  PhTrash
} from '@phosphor-icons/vue'
import type { AssetWithDepreciation } from '../../../../shared/types'
import { calculateDepreciation, depreciationSchedule } from '../../../../shared/depreciation'
import { formatAmount, formatDate } from '../../lib/formatters'
import { ASSET_STATUS_LABELS, assetListStatus, yearEndBookValue } from '../../lib/assets'
import type { Fact } from '../ui/Facts.vue'
import Inspector from '../ui/Inspector.vue'
import InspectorSection from '../ui/InspectorSection.vue'
import Facts from '../ui/Facts.vue'
import Button from '../ui/Button.vue'
import IconButton from '../ui/IconButton.vue'
import Menu, { type MenuEntry } from '../ui/Menu.vue'
import StatusPill from '../ui/StatusPill.vue'

const props = defineProps<{
  asset: AssetWithDepreciation
  /** The year the list's book values are for. */
  year: number
}>()

const emit = defineEmits<{
  close: []
  edit: []
  retire: []
  delete: []
  showFile: []
}>()

const router = useRouter()
const menuOpen = ref(false)

const retired = computed(() => assetListStatus(props.asset) === 'retired')

const soldYear = computed(() =>
  props.asset.status === 'sold' && props.asset.sold_at
    ? Number(props.asset.sold_at.slice(0, 4))
    : null
)

const chf = (value: number | null | undefined): string | null =>
  value == null ? null : formatAmount(value)

const facts = computed<Fact[]>(() => {
  const asset = props.asset
  const items: Fact[] = [
    { label: 'Angeschafft am', value: formatDate(asset.purchase_date), numeric: true },
    { label: 'Anschaffungswert CHF', value: chf(asset.purchase_price), numeric: true }
  ]
  if (asset.business_use_percent < 100) {
    items.push(
      { label: 'Geschäftsanteil', value: `${asset.business_use_percent} %`, numeric: true },
      { label: 'Abschreibungsbasis CHF', value: chf(asset.depreciable_base), numeric: true }
    )
  }
  items.push(
    { label: 'Nutzungsdauer', value: `${asset.useful_life_years} Jahre`, numeric: true },
    { label: 'Abschreibung pro Jahr CHF', value: chf(asset.annual_depreciation), numeric: true },
    {
      label: `Buchwert Ende ${props.year} CHF`,
      value: chf(yearEndBookValue(asset, props.year)),
      numeric: true
    }
  )
  if (retired.value) {
    items.push(
      { label: 'Ausgeschieden am', value: formatDate(asset.sold_at), numeric: true },
      {
        label: 'Buchwert beim Ausscheiden CHF',
        value:
          soldYear.value === null
            ? null
            : chf(calculateDepreciation(asset, soldYear.value).bookValue),
        numeric: true
      },
      {
        label: 'Verkaufserlös CHF',
        value: asset.sale_price ? chf(asset.sale_price) : 'Kein Erlös',
        numeric: Boolean(asset.sale_price)
      }
    )
  }
  if (asset.description) items.push({ label: 'Notizen', value: asset.description })
  return items
})

// The sale-year row ends at zero: the asset is out of the books by 31 December.
const schedule = computed(() =>
  depreciationSchedule(props.asset).map((row) =>
    row.year === soldYear.value ? { ...row, bookValue: 0 } : row
  )
)

const menuItems = computed<MenuEntry[]>(() => {
  const asset = props.asset
  const items: MenuEntry[] = []
  if (!retired.value) {
    items.push({ label: 'Ausscheiden…', icon: PhSignOut, onSelect: () => emit('retire') })
  }
  if (asset.purchase_transaction_id) {
    const id = asset.purchase_transaction_id
    items.push({
      label: 'Ausgabe öffnen',
      icon: PhReceipt,
      onSelect: () => void router.push(`/expenses/${id}/edit`)
    })
  }
  if (asset.file_path) {
    items.push({
      label: 'Beleg im Ordner zeigen',
      icon: PhFolderOpen,
      onSelect: () => emit('showFile')
    })
  }
  if (items.length) items.push({ separator: true })
  items.push({
    label: 'Löschen',
    icon: PhTrash,
    shortcut: '⌫',
    danger: true,
    onSelect: () => emit('delete')
  })
  return items
})
</script>

<template>
  <Inspector :title="asset.name" @close="emit('close')">
    <template #title>
      <span class="mr-2">{{ asset.name }}</span>
      <StatusPill v-if="retired" class="align-middle">{{ ASSET_STATUS_LABELS.retired }}</StatusPill>
    </template>
    <template #primary>
      <Button size="sm" :icon="PhPencilSimple" kbd="↵" @click="emit('edit')">Bearbeiten</Button>
    </template>
    <template #actions>
      <Menu v-model:open="menuOpen" :items="menuItems" align="end">
        <template #trigger>
          <IconButton :icon="PhDotsThree" label="Weitere Aktionen" size="sm" />
        </template>
      </Menu>
    </template>

    <InspectorSection>
      <Facts :items="facts" />
    </InspectorSection>

    <InspectorSection title="Abschreibungsplan">
      <table v-if="schedule.length" class="w-full text-small">
        <caption class="sr-only">
          Abschreibung pro Jahr und Buchwert am Jahresende
        </caption>
        <thead>
          <tr class="text-label font-medium text-ink-3">
            <th scope="col" class="h-control-sm text-left font-medium">Jahr</th>
            <th scope="col" class="h-control-sm text-right font-medium">
              Abschreibung <span class="font-normal">CHF</span>
            </th>
            <th scope="col" class="h-control-sm text-right font-medium">
              Buchwert Ende <span class="font-normal">CHF</span>
            </th>
          </tr>
        </thead>
        <tbody class="tabular">
          <tr
            v-for="row in schedule"
            :key="row.year"
            class="border-t border-line-subtle"
            :aria-current="row.year === year ? 'date' : undefined"
            :class="row.year === year ? 'font-semibold text-ink' : 'text-ink-2'"
          >
            <td class="h-control-sm">
              {{ row.year }}
              <span v-if="row.year === soldYear" class="ml-1 font-normal text-ink-3">
                ausgeschieden
              </span>
            </td>
            <td class="h-control-sm text-right">{{ formatAmount(row.depreciation) }}</td>
            <td class="h-control-sm text-right">{{ formatAmount(row.bookValue) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="text-small text-ink-2">Keine Abschreibung.</p>
      <p class="mt-3 text-label text-ink-3">
        Linear über {{ asset.useful_life_years }} Jahre. Im Kaufjahr ein ganzes Jahr, im Jahr des
        Ausscheidens ein halbes.
      </p>
    </InspectorSection>
  </Inspector>
</template>
