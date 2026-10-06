import assert from 'node:assert/strict'
import type { MenuItemConstructorOptions } from 'electron'
import { test } from './cases'
import { buildMenuTemplate } from '../../src/main/app-menu'
import type { AppCommand } from '../../src/shared/contracts'

function flatten(items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
  return items.flatMap((item) => [
    item,
    ...(Array.isArray(item.submenu) ? flatten(item.submenu) : [])
  ])
}

type Built = {
  template: MenuItemConstructorOptions[]
  items: MenuItemConstructorOptions[]
  commands: AppCommand[]
  paths: string[]
}

function build(platform: NodeJS.Platform): Built {
  const commands: AppCommand[] = []
  const paths: string[] = []
  const template = buildMenuTemplate(platform, {
    command: (command) => commands.push(command),
    navigate: (path) => paths.push(path)
  })
  return { template, items: flatten(template), commands, paths }
}

const click = (item: MenuItemConstructorOptions | undefined): void => {
  ;(item?.click as (() => void) | undefined)?.()
}

test('app menu: macOS gets the Pioneer menu, Windows and Linux do not', () => {
  assert.equal(build('darwin').template[0].label, 'Pioneer')
  assert.equal(build('win32').template[0].label, 'Ablage')
  assert.equal(build('linux').template[0].label, 'Ablage')
})

test('app menu: shortcuts reach the renderer as commands', () => {
  for (const platform of ['darwin', 'win32'] as const) {
    const { items, commands, paths } = build(platform)
    const byAccelerator = (key: string): MenuItemConstructorOptions | undefined =>
      items.find((item) => item.accelerator === key)
    click(byAccelerator('CmdOrCtrl+N'))
    click(byAccelerator('CmdOrCtrl+F'))
    click(byAccelerator('CmdOrCtrl+S'))
    click(byAccelerator('CmdOrCtrl+,'))
    assert.deepEqual(commands, ['capture', 'search', 'save'])
    assert.deepEqual(paths, ['/settings'])
  }
})

test('app menu: labels are Swiss German', () => {
  for (const platform of ['darwin', 'linux'] as const) {
    const labels = build(platform).items.flatMap((item) => (item.label ? [item.label] : []))
    assert.ok(
      labels.every((label) => !label.includes('ß')),
      labels.join(', ')
    )
    assert.ok(!labels.some((label) => /^(About|Settings|Quit)$/.test(label)), labels.join(', '))
  }
})
