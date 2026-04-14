# Pioneer — Frontend Design Guideline

**Date:** 2026-03-19
**Design Reference:** Notion
**Theme:** Light + Dark mode with toggle
**Stack:** Vue 3 + Tailwind CSS 4 + Lucide icons

---

## 1. Design Philosophy

Pioneer should feel like a **calm, trustworthy professional tool** — not a consumer app, not an AI interface. The aesthetic is inspired by **Notion**: content-focused, generous whitespace, warm neutrals, approachable typography.

### Core Principles

1. **Content first** — The data is the UI. Minimize chrome, reduce visual clutter, let numbers and text breathe.
2. **Warm and approachable** — Use warm neutrals instead of cold grays. Subtle border-radius. No harsh contrasts.
3. **Quiet confidence** — Status indicators and actions are clear but not loud. Green for income, red for expenses — but muted, not neon.
4. **Consistent density** — Generous spacing on dashboard/forms, tighter density in tables. Never cramped.
5. **Not AI-looking** — No gradients, no glow effects, no futuristic styling. Classic, clean, professional.

---

## 2. Color System

All colors are defined as CSS custom properties. Two token sets: light (default) and dark.

### 2.1 Semantic Tokens

```css
:root {
  /* Backgrounds */
  --bg:             #ffffff;       /* Page background */
  --bg-surface:     #f9f9f8;       /* Cards, panels */
  --bg-elevated:    #ffffff;       /* Modals, dropdowns */
  --bg-hover:       #f3f2f1;       /* Row hover, button hover */
  --bg-active:      #edeceb;       /* Active/pressed state */
  --bg-sidebar:     #fbfbfa;       /* Sidebar background */

  /* Text */
  --text-primary:   #1f1f1f;       /* Primary content */
  --text-secondary: #6b6b6b;       /* Secondary labels */
  --text-muted:     #9b9b9b;       /* Hints, placeholders */
  --text-inverted:  #ffffff;       /* Text on dark bg */

  /* Borders */
  --border:         #e5e4e2;       /* Default borders */
  --border-subtle:  #eeeeec;       /* Subtle separators */
  --border-strong:  #d4d3d1;       /* Emphasized borders */

  /* Accent */
  --accent:         #2383e2;       /* Primary action blue */
  --accent-hover:   #1b6ec2;       /* Hover state */
  --accent-bg:      #e8f0fe;       /* Accent background tint */

  /* Semantic */
  --success:        #0f7b5f;       /* Income, paid, positive */
  --success-bg:     #e6f5ef;
  --danger:         #cf3030;       /* Expenses, overdue, errors */
  --danger-bg:      #fce8e8;
  --warning:        #c27a1a;       /* Warnings, pending */
  --warning-bg:     #fef3cd;
  --info:           #2383e2;       /* Informational */
  --info-bg:        #e8f0fe;

  /* Specific */
  --sidebar-active-bg:   #f0efed;
  --sidebar-active-text: #1f1f1f;
  --input-bg:        #ffffff;
  --input-border:    #d4d3d1;
  --input-focus:     #2383e2;
}

.dark {
  /* Backgrounds */
  --bg:             #191919;
  --bg-surface:     #202020;
  --bg-elevated:    #262626;
  --bg-hover:       #2c2c2c;
  --bg-active:      #333333;
  --bg-sidebar:     #1c1c1c;

  /* Text */
  --text-primary:   #ececec;
  --text-secondary: #999999;
  --text-muted:     #6b6b6b;
  --text-inverted:  #1f1f1f;

  /* Borders */
  --border:         #333333;
  --border-subtle:  #2a2a2a;
  --border-strong:  #444444;

  /* Accent */
  --accent:         #4da3ff;
  --accent-hover:   #3b93f0;
  --accent-bg:      #1a2e45;

  /* Semantic */
  --success:        #34c084;
  --success-bg:     #1a2e25;
  --danger:         #e85050;
  --danger-bg:      #351a1a;
  --warning:        #e8a840;
  --warning-bg:     #352a15;
  --info:           #4da3ff;
  --info-bg:        #1a2e45;

  /* Specific */
  --sidebar-active-bg:   #2c2c2c;
  --sidebar-active-text: #ececec;
  --input-bg:        #262626;
  --input-border:    #444444;
  --input-focus:     #4da3ff;
}
```

### 2.2 Tailwind Integration

In `tailwind.config.mjs`, extend the theme to reference CSS variables:

```javascript
export default {
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: 'var(--bg)',
          surface: 'var(--bg-surface)',
          elevated: 'var(--bg-elevated)',
          hover: 'var(--bg-hover)',
          active: 'var(--bg-active)',
          sidebar: 'var(--bg-sidebar)',
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        border: {
          DEFAULT: 'var(--border)',
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          bg: 'var(--accent-bg)',
        },
        success: { DEFAULT: 'var(--success)', bg: 'var(--success-bg)' },
        danger: { DEFAULT: 'var(--danger)', bg: 'var(--danger-bg)' },
        warning: { DEFAULT: 'var(--warning)', bg: 'var(--warning-bg)' },
        info: { DEFAULT: 'var(--info)', bg: 'var(--info-bg)' },
      },
    },
  },
}
```

Usage in templates:
```html
<div class="bg-bg text-text-primary border border-border">
  <span class="text-success">CHF 1'234.50</span>
</div>
```

### 2.3 Theme Toggle

Store preference in `localStorage`:

```typescript
// composables/useTheme.ts
export function useTheme() {
  const isDark = ref(localStorage.getItem('pioneer-theme') === 'dark')

  function toggle() {
    isDark.value = !isDark.value
    localStorage.setItem('pioneer-theme', isDark.value ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  // Initialize on app load
  function init() {
    document.documentElement.classList.toggle('dark', isDark.value)
  }

  return { isDark, toggle, init }
}
```

---

## 3. Typography

### Font Stack

Use the system font stack (already in use for PDFs, match in UI):

```css
:root {
  --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', sans-serif;
  --font-mono: 'SF Mono', 'Fira Code', 'Consolas', monospace;
}
```

### Type Scale

| Role | Size | Weight | Line Height | Usage |
|------|------|--------|-------------|-------|
| Page title | 24px (1.5rem) | 700 | 1.3 | View headings: "Einnahmen & Ausgaben" |
| Section heading | 18px (1.125rem) | 600 | 1.4 | Card titles, section dividers |
| Body | 14px (0.875rem) | 400 | 1.5 | Default text, table cells |
| Body strong | 14px (0.875rem) | 600 | 1.5 | Emphasized values, totals |
| Caption | 12px (0.75rem) | 400 | 1.4 | Helper text, timestamps, metadata |
| Mono | 13px (0.8125rem) | 400 | 1.4 | Currency values, IDs, file paths |

### Currency Display

Always use `tabular-nums` for numeric alignment in tables:
```css
.currency {
  font-variant-numeric: tabular-nums;
  text-align: right;
}
```

---

## 4. Layout

### 4.1 Overall Structure

```
┌──────────┬──────────────────────────────────────────────┐
│          │                                              │
│ Sidebar  │  Content Area                                │
│ (240px)  │  (flex-1, scrollable)                        │
│          │                                              │
│ Logo     │  ┌────────────────────────────────────────┐  │
│          │  │ Page Header                            │  │
│ Nav      │  │ Title + Actions                        │  │
│ items    │  ├────────────────────────────────────────┤  │
│          │  │                                        │  │
│ Year     │  │ Content                                │  │
│ selector │  │ (max-width varies by content type)     │  │
│          │  │                                        │  │
│ Settings │  └────────────────────────────────────────┘  │
│ Theme    │                                              │
└──────────┴──────────────────────────────────────────────┘
```

### 4.2 Sidebar

- **Width:** 240px fixed (no collapse for v1, can add later)
- **Background:** `var(--bg-sidebar)` with a subtle right border
- **Nav items:** 8px vertical padding, 12px horizontal, 6px border-radius
- **Active state:** `var(--sidebar-active-bg)` with `var(--sidebar-active-text)`
- **Year selector:** Bottom section, above Settings
- **Theme toggle:** Sun/moon icon at bottom of sidebar
- **Logo/app name:** Top of sidebar, subtle, not dominant

### 4.3 Content Area

- **Page padding:** 32px on all sides (reduce to 24px on smaller screens)
- **Max content width:**
  - Forms and detail views: `max-w-3xl` (768px)
  - Tables and data views: Full width with horizontal padding
  - Dashboard cards: `max-w-5xl` (1024px)
- **Section spacing:** 24px between sections (`space-y-6`)
- **Element spacing:** 12-16px between form fields, 8px between labels and inputs

### 4.4 Page Header

Every page has a consistent header:
```html
<div class="flex items-center justify-between mb-8">
  <div>
    <h1 class="text-2xl font-bold text-text-primary">Page Title</h1>
    <p class="text-sm text-text-secondary mt-1">Optional subtitle</p>
  </div>
  <div class="flex items-center gap-3">
    <!-- Action buttons -->
  </div>
</div>
```

---

## 5. Component Specifications

### 5.1 Button

Extend existing. Add `loading` and `icon-only` variants.

**Variants:**
| Variant | Background | Text | Border | Usage |
|---------|-----------|------|--------|-------|
| `primary` | `var(--accent)` | white | none | Main actions: Save, Create |
| `secondary` | `var(--bg-surface)` | `var(--text-primary)` | `var(--border)` | Secondary actions |
| `ghost` | transparent | `var(--text-secondary)` | none | Tertiary, icon buttons |
| `danger` | `var(--danger)` | white | none | Delete, cancel |

**Sizes:** `sm` (28px height), `md` (36px height, default), `lg` (44px height)

**States:** Hover (darken 8%), Active (darken 12%), Disabled (50% opacity), Loading (spinner replaces text)

### 5.2 Input

Extend existing. Add integrated label and error state.

```html
<InputField label="Betrag" error="Betrag muss positiv sein">
  <Input v-model="form.amount" type="number" />
</InputField>
```

**Styling:**
- Height: 36px
- Background: `var(--input-bg)`
- Border: 1px solid `var(--input-border)`, 6px radius
- Focus: 2px ring `var(--input-focus)` with 2px offset
- Error: Border `var(--danger)`, label text `var(--danger)`

### 5.3 Select

Styled native `<select>` matching Input:
- Same height (36px), same border, same focus ring
- Custom chevron icon via background-image
- No custom dropdown (native for reliability)

### 5.4 Textarea

Same border/focus styling as Input, but with:
- Min-height: 80px
- Resize: vertical only
- Max-height: 200px

### 5.5 Card

Surface container with optional header and footer.

```html
<Card>
  <template #header>
    <h2 class="font-semibold">Card Title</h2>
  </template>
  Content here
  <template #footer>
    <Button>Action</Button>
  </template>
</Card>
```

**Styling:**
- Background: `var(--bg-surface)`
- Border: 1px solid `var(--border-subtle)`
- Border-radius: 8px
- Padding: 20px (body), 16px 20px (header/footer with separator)

### 5.6 Badge

Inline status indicator.

**Variants:**
| Variant | Background | Text | Usage |
|---------|-----------|------|-------|
| `success` | `var(--success-bg)` | `var(--success)` | Paid, income |
| `danger` | `var(--danger-bg)` | `var(--danger)` | Overdue, cancelled |
| `warning` | `var(--warning-bg)` | `var(--warning)` | Pending, draft |
| `info` | `var(--info-bg)` | `var(--info)` | Sent |
| `neutral` | `var(--bg-hover)` | `var(--text-secondary)` | Default |

**Styling:**
- Font-size: 12px, font-weight: 500
- Padding: 2px 8px
- Border-radius: 4px
- No border (background-only)

### 5.7 Modal / Dialog

Shared modal shell. All domain dialogs (Transaction, Invoice, Payment, Asset, etc.) use this as a wrapper.

```html
<Modal :open="isOpen" @close="close" title="Transaktion erfassen" size="lg">
  <template #body>
    <!-- form fields -->
  </template>
  <template #footer>
    <Button variant="ghost" @click="close">Abbrechen</Button>
    <Button variant="primary" @click="save">Speichern</Button>
  </template>
</Modal>
```

**Specs:**
- Overlay: `var(--bg)` at 60% opacity + backdrop-blur-sm
- Panel: `var(--bg-elevated)`, border-radius 12px, shadow-xl
- Sizes: `sm` (480px), `md` (640px), `lg` (800px), `xl` (960px)
- Close: X button in header + Escape key
- Focus trap: Tab cycles within modal
- Transition: Fade overlay + scale panel (150ms ease-out)
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby` on title

### 5.8 DataTable

Reusable table component with sticky header and empty state.

```html
<DataTable :columns="columns" :data="rows" :empty-text="'Keine Transaktionen'" @row-click="edit">
  <template #cell-amount="{ row }">
    <span class="currency">{{ formatCurrency(row.amount) }}</span>
  </template>
</DataTable>
```

**Specs:**
- Sticky header with `var(--bg-surface)` background
- Row hover: `var(--bg-hover)`
- Alternating row colors: none (Notion style — clean, no zebra)
- Border: horizontal separators only (`border-bottom`)
- Empty state: centered text + optional icon
- Sort indicators: Arrow icons in header (optional, not all columns)

### 5.9 Toast / Notification

Replace per-view feedback banners.

**Position:** Bottom-right, stacked
**Duration:** Auto-dismiss after 3s (success/info), 5s (error), or manual dismiss
**Types:** `success`, `error`, `info`, `warning`
**Animation:** Slide in from right, fade out

### 5.10 Tabs

For YearEnd view and potentially Settings.

```html
<Tabs v-model="activeTab" :tabs="[
  { id: 'income', label: '1 Einnahmen' },
  { id: 'expenses', label: '2 Ausgaben' },
]" />
```

**Styling:**
- Horizontal tab bar with underline indicator
- Active tab: `var(--text-primary)` + 2px bottom border `var(--accent)`
- Inactive: `var(--text-secondary)`, no border
- Hover: `var(--text-primary)`
- No background on tabs (Notion style — border-bottom only)

### 5.11 EmptyState

Consistent empty state for views with no data.

```html
<EmptyState
  icon="Receipt"
  title="Keine Transaktionen"
  description="Erstelle deine erste Transaktion."
>
  <Button variant="primary" @click="create">Transaktion erfassen</Button>
</EmptyState>
```

**Styling:**
- Centered vertically and horizontally
- Icon: 48px, `var(--text-muted)` color
- Title: 18px semibold
- Description: 14px `var(--text-secondary)`
- CTA button below

### 5.12 DropZone

File upload area for receipt attachments. Extract from TransactionDialog.

**States:**
- Default: Dashed border, icon + "Datei hierher ziehen" text
- Drag over: Solid border `var(--accent)`, light accent background
- Has file: Show filename + remove button

### 5.13 ThemeToggle

Sun/moon icon button in sidebar.

- `Sun` icon for light mode (clicking switches to dark)
- `Moon` icon for dark mode (clicking switches to light)
- Smooth rotation transition on toggle

---

## 6. Page-Level Design Patterns

### 6.1 List Views (Transactions, Invoices, Customers, Assets)

```
Page Title                                    [+ New Button]
[Filter bar: year, type, category, search]
┌──────────────────────────────────────────────────────────┐
│ Column headers                                           │
├──────────────────────────────────────────────────────────┤
│ Row 1                                                    │
│ Row 2                                                    │
│ Row 3                                                    │
│ ...                                                      │
└──────────────────────────────────────────────────────────┘
```

- Filter bar: Inline selects/inputs, not a separate panel
- Table: Full width, horizontal separators, row hover
- Click row to open edit dialog
- Empty state when no data matches filters

### 6.2 Dashboard

```
Page Title

┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│ Income   │ │ Expenses │ │ Profit   │ │ Open INV │
│ YTD      │ │ YTD      │ │ YTD      │ │ Count    │
└──────────┘ └──────────┘ └──────────┘ └──────────┘

Recent Transactions
┌──────────────────────────────────────────────────────────┐
│ Last 5 transactions table                                │
└──────────────────────────────────────────────────────────┘
```

- KPI cards: 4-column grid, numbers prominent
- Income card: success color accent
- Expenses card: danger color accent
- Overdue indicator: danger badge on Open INV card

### 6.3 Settings

Sections separated by subtle dividers, not tabs:
- Firma (company info)
- Konten (accounts)
- Kategorien (categories)
- Projekte (projects)
- API-Schluessel (Gemini)
- Darstellung (theme, language)

Each section: heading + description + form fields. Generous vertical spacing.

### 6.4 Year-End

Tab-based layout (using Tabs component). Each tab is its own component.
- Finalization controls at top (status badge + finalize/unfinalize button)
- Tab content below with specific tables and calculations

---

## 7. Spacing Reference

| Token | Value | Usage |
|-------|-------|-------|
| `p-1` | 4px | Tight padding (badge, icon button) |
| `p-2` | 8px | Element padding (table cells) |
| `p-3` | 12px | Input padding, small card |
| `p-4` | 16px | Section padding |
| `p-5` | 20px | Card body padding |
| `p-6` | 24px | Section spacing |
| `p-8` | 32px | Page padding |
| `gap-2` | 8px | Between related elements |
| `gap-3` | 12px | Between form fields |
| `gap-4` | 16px | Between sections |
| `gap-6` | 24px | Between major sections |

---

## 8. Icon Usage

Use **Lucide Vue Next** (already installed). Consistent icon sizing:

| Context | Size | Usage |
|---------|------|-------|
| Inline | 16px | Inside buttons, badge icons |
| Default | 20px | Navigation items, action icons |
| Large | 24px | Empty state, feature icons |
| XL | 48px | Empty state hero icon |

Icons should use `currentColor` to inherit text color from parent.

---

## 9. Animation & Transitions

Keep animations **subtle and fast**:

| Animation | Duration | Easing | Usage |
|-----------|----------|--------|-------|
| Page transition | 150ms | ease | Route changes (already exists) |
| Modal enter | 150ms | ease-out | Scale 0.95→1 + fade |
| Modal exit | 100ms | ease-in | Scale 1→0.95 + fade |
| Toast enter | 200ms | ease-out | Slide from right |
| Toast exit | 150ms | ease-in | Fade out |
| Hover | 100ms | ease | Background color transitions |
| Focus ring | 0ms | - | Immediate (no delay on focus) |

No spring animations, no bouncing, no parallax. This is an accounting tool — every interaction should feel instant and reliable.

---

## 10. Implementation Notes

### CSS Variable Setup

Place in `src/renderer/src/assets/main.css`:
```css
@import 'tailwindcss';

:root {
  /* All light theme tokens from section 2 */
}

.dark {
  /* All dark theme tokens from section 2 */
}
```

### Tailwind Config

Update `tailwind.config.mjs` to reference CSS variables (see section 2.2).

### Component File Structure

```
src/renderer/src/components/
├── ui/
│   ├── Button.vue
│   ├── Input.vue
│   ├── InputField.vue     (label + error wrapper)
│   ├── Select.vue
│   ├── Textarea.vue
│   ├── Card.vue
│   ├── Badge.vue
│   ├── Modal.vue
│   ├── DataTable.vue
│   ├── Toast.vue
│   ├── ToastContainer.vue
│   ├── Tabs.vue
│   ├── EmptyState.vue
│   ├── DropZone.vue
│   └── ThemeToggle.vue
```

### Migration Strategy

Don't try to update everything at once. The implementation chats should:
1. First: Set up tokens + toggle (Chat 3) — no visual changes yet
2. Then: Build components using tokens (Chat 4)
3. Then: Migrate views one at a time (Chats 6-7), replacing hardcoded colors with token classes

During migration, both old (hardcoded) and new (token-based) styles will coexist temporarily. This is fine.
