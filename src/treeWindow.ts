import path from 'path'
import { BrowserWindow, ipcMain } from 'electron'
import * as log from 'electron-log'
import { conf, TreeNode } from './appConfig'

let treeWindow: BrowserWindow | null = null

export const createTreeWindow = (parent: BrowserWindow): void => {
  // If window already exists, just focus it
  if (treeWindow && !treeWindow.isDestroyed()) {
    treeWindow.focus()
    return
  }

  treeWindow = new BrowserWindow({
    parent,
    width: 900,
    height: 700,
    minWidth: 600,
    minHeight: 400,
    frame: true,
    title: 'Topic Roadmap',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'treePreload.js')
    }
  })

  void treeWindow.loadFile('src/tree.html')

  // Send dark mode state after window loads
  treeWindow.webContents.on('did-finish-load', () => {
    const isDarkMode = conf.get('darkMode') !== false
    treeWindow?.webContents.send('set-dark-mode', isDarkMode)
  })

  treeWindow.on('closed', (): void => {
    treeWindow = null
  })
}

// IPC Handlers for tree window
// Get tree data
ipcMain.on('get-tree-data', (event) => {
  const data = conf.get('treeData') as TreeNode[]
  log.info('Loading tree data:', data?.length || 0, 'root nodes')
  event.returnValue = data || []
})

// Save tree data
ipcMain.on('save-tree-data', (_event, data: TreeNode[]) => {
  log.info('Saving tree data:', data?.length || 0, 'root nodes')
  conf.set('treeData', data)
})

// Close tree window
ipcMain.on('close-tree-window', () => {
  if (treeWindow && !treeWindow.isDestroyed()) {
    treeWindow.close()
  }
})

