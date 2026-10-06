import type { MenuItemConstructorOptions } from 'electron'
import type { AppCommand } from '../shared/contracts'

type MenuActions = {
  command: (command: AppCommand) => void
  navigate: (path: string) => void
}

// The German application menu. macOS gets the app menu and window roles of the platform;
// Windows and Linux get settings and quit under "Ablage". ⌘N, ⌘F and ⌘S live here because
// menu accelerators fire before the page sees the key; the renderer receives them as commands.
export function buildMenuTemplate(
  platform: NodeJS.Platform,
  actions: MenuActions
): MenuItemConstructorOptions[] {
  const isMac = platform === 'darwin'
  const settingsItem: MenuItemConstructorOptions = {
    label: 'Einstellungen …',
    accelerator: 'CmdOrCtrl+,',
    click: () => actions.navigate('/settings')
  }

  const appMenu: MenuItemConstructorOptions[] = isMac
    ? [
        {
          label: 'Pioneer',
          submenu: [
            { label: 'Über Pioneer', role: 'about' },
            { type: 'separator' },
            settingsItem,
            { type: 'separator' },
            { label: 'Dienste', role: 'services' },
            { type: 'separator' },
            { label: 'Pioneer ausblenden', role: 'hide' },
            { label: 'Andere ausblenden', role: 'hideOthers' },
            { label: 'Alle einblenden', role: 'unhide' },
            { type: 'separator' },
            { label: 'Pioneer beenden', role: 'quit' }
          ]
        }
      ]
    : []

  return [
    ...appMenu,
    {
      label: 'Ablage',
      submenu: [
        {
          label: 'Erfassen …',
          accelerator: 'CmdOrCtrl+N',
          click: () => actions.command('capture')
        },
        { label: 'Speichern', accelerator: 'CmdOrCtrl+S', click: () => actions.command('save') },
        { type: 'separator' },
        ...(isMac
          ? [{ label: 'Fenster schliessen', role: 'close' } as const]
          : [
              settingsItem,
              { type: 'separator' } as const,
              { label: 'Beenden', role: 'quit' } as const
            ])
      ]
    },
    {
      label: 'Bearbeiten',
      submenu: [
        { label: 'Widerrufen', role: 'undo' },
        { label: 'Wiederholen', role: 'redo' },
        { type: 'separator' },
        { label: 'Ausschneiden', role: 'cut' },
        { label: 'Kopieren', role: 'copy' },
        { label: 'Einsetzen', role: 'paste' },
        { label: 'Alles auswählen', role: 'selectAll' },
        { type: 'separator' },
        { label: 'Suchen', accelerator: 'CmdOrCtrl+F', click: () => actions.command('search') }
      ]
    },
    {
      label: 'Darstellung',
      submenu: [
        { label: 'Originalgrösse', role: 'resetZoom' },
        { label: 'Vergrössern', role: 'zoomIn' },
        { label: 'Verkleinern', role: 'zoomOut' },
        { type: 'separator' },
        { label: 'Vollbild', role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Fenster',
      role: 'window',
      submenu: isMac
        ? [
            { label: 'Im Dock ablegen', role: 'minimize' },
            { label: 'Zoomen', role: 'zoom' },
            { type: 'separator' },
            { label: 'Alle nach vorne bringen', role: 'front' }
          ]
        : [
            { label: 'Minimieren', role: 'minimize' },
            { label: 'Schliessen', role: 'close' }
          ]
    }
  ]
}
