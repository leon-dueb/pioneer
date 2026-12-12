const userDataPath = process.env.PIONEER_TEST_USER_DATA

if (!userDataPath) {
  throw new Error('PIONEER_TEST_USER_DATA must be set by scripts/test-main.mjs')
}

async function main(): Promise<void> {
  if (process.env.ELECTRON_RUN_AS_NODE !== '1') {
    const { app } = await import('electron')
    // This is intentionally before loading cases, so future case imports
    // cannot touch a developer's normal Electron profile.
    app.setPath('userData', userDataPath)
    await app.whenReady()
  }

  const [{ runCases }] = await Promise.all([
    import('./cases'),
    import('./storage.test'),
    import('./migrations.test'),
    import('./invoice-boundary.test'),
    import('./transaction-boundary.test'),
    import('./transactions.test'),
    import('./documents.test'),
    import('./invoices.test'),
    import('./invoice-service.test'),
    import('./invoice-preview.test'),
    import('./pdf-file-validation.test'),
    import('./income-import.test'),
    import('./expenses.test'),
    import('./trash.test'),
    import('./period-guards.test'),
    import('./ahv-rates.test'),
    import('./reports.test'),
    import('./dev-audit.test'),
    import('./ui-state.test'),
    import('./theme-state.test'),
    import('./app-menu.test'),
    import('./income-list.test'),
    import('./import-outcome.test'),
    import('./invoice-editor-validation.test'),
    import('./use-reports.test'),
    import('./expense-form.test'),
    import('./export-frozen-check.test'),
    import('./formatters.test'),
    import('./due-status.test'),
    import('./dates.test'),
    import('./design-guard.test'),
    import('./list-state.test'),
    import('./soft-delete.test'),
    import('./customer-form.test'),
    import('./duration.test'),
    import('./journal.test'),
    import('./chart.test'),
    import('./expense-list.test'),
    import('./depreciation.test'),
    import('./assets.test'),
    import('./error-message.test'),
    import('./asset-list.test'),
    import('./trash-list.test'),
    import('./serial-queue.test'),
    import('./file-sync.test')
  ])

  const filterPosition = process.argv.indexOf('--filter')
  const filter = filterPosition >= 0 ? process.argv[filterPosition + 1] : undefined
  const failed = await runCases(filter)
  if (process.env.ELECTRON_RUN_AS_NODE === '1') {
    process.exitCode = failed === 0 ? 0 : 1
    return
  }

  const { app } = await import('electron')
  app.exit(failed === 0 ? 0 : 1)
}

void main().catch((error) => {
  console.error(error)
  if (process.env.ELECTRON_RUN_AS_NODE === '1') {
    process.exitCode = 1
    return
  }
  void import('electron').then(({ app }) => app.exit(1))
})
