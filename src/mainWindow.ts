import path from 'path'
import {
  app,
  BrowserWindow,
  Menu,
  type MenuItem,
  shell,
  nativeTheme,
  ipcMain
} from 'electron'
import * as log from 'electron-log'
import { conf } from './appConfig'
import { appMenuTemplate, setMenuBarVisibility } from './menu'
// import { createAboutWindow } from './aboutWindow'

const currentVersion = app.getVersion()

export const createMainWindow = (): BrowserWindow => {
  const win = new BrowserWindow({
    icon: path.join(__dirname, '../assets/icon.png'),
    title: app.name,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'aboutPreload.js') // preload to communicate via IPC
    }
  })

  /* ****************************************************************** */
  // set window bounds on launch
  if (conf.get('wasMaximized')) {
    win.maximize()
  } else if (typeof conf.get('windowBounds') !== 'undefined') {
    win.setBounds(conf.get('windowBounds'))
  } else {
    win.setSize(conf.get('width'), conf.get('height'))
    win.center()
  }

  // open app link (last visited/homepage)
  if (typeof conf.get('lastLink') === 'undefined') {
    void win.loadURL(conf.get('homepage'))
  } else {
    void win.loadURL(conf.get('lastLink'))
  }

  /* ****************************************************************** */
  // main window lifecycle hooks
  win.on('resize', () => {
    conf.set('windowBounds', win.getBounds())
  })

  win.on('moved', () => {
    conf.set('windowBounds', win.getBounds())
  })

  win.on('maximize', () => {
    conf.set('wasMaximized', true)
  })

  win.on('unmaximize', () => {
    conf.set('wasMaximized', false)
  })

  // emitted when window is minimized
  win.on('minimize', (event: Event) => {
    if (conf.get('minimizeToTray')) {
      event.preventDefault()
      win.hide()
    }
  })

  // emitted when the window is about to be closed
  win.on('close', () => {
    conf.set('windowBounds', win.getBounds())
    conf.set('lastLink', win.webContents.getURL())
    conf.set('lastVersion', currentVersion)
  })

  // enable/disable nav menu items (forward/back)
  win.webContents.on('did-finish-load', () => {
    const backItem = Menu.getApplicationMenu()?.getMenuItemById('back') as MenuItem
    if (backItem) backItem.enabled = win.webContents.canGoBack()

    const forwardItem = Menu.getApplicationMenu()?.getMenuItemById('forward') as MenuItem
    if (forwardItem) forwardItem.enabled = win.webContents.canGoForward()
  })

  // handle external links in the main window
  win.webContents.setWindowOpenHandler(({ url }) => {
    log.info('Requesting url', url)
    if (
      url.startsWith('https://onedrive.live.com') ||
      url.startsWith('https://d.docs.live.net') ||
      url.startsWith('https://www.office.com') ||
      url.startsWith('https://excel.office.com') ||
      url.startsWith('https://excel.live.com') ||
      url.startsWith('https://login.microsoftonline.com') ||
      url.startsWith('https://login.live.com') ||
      url.startsWith('https://officeapps.live.com') ||
      url.startsWith('https://usc-excel.officeapps.live.com') ||
      url.startsWith('https://amcdn.msftauth.net')
    ) {
      log.info('Opening', url, 'inside the Excel app browser window')
      void win.loadURL(url)
    } else {
      log.info('Opening', url, 'in external browser')
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  /* ******************************************************************** */
  // ----- DARK MODE HANDLING -----
  // Initialize dark mode: use saved preference, or follow system
  const savedDarkMode = conf.get('darkMode')
  const initialDarkMode = savedDarkMode !== null ? savedDarkMode : nativeTheme.shouldUseDarkColors
  nativeTheme.themeSource = initialDarkMode ? 'dark' : 'light'

  // Send theme to renderer after page load
  win.webContents.on('did-finish-load', () => {
    const isDark = conf.get('darkMode') !== false
    win.webContents.send('set-dark-mode', isDark)
  })

  // React to system dark mode changes (only if following system)
  nativeTheme.on('updated', () => {
    if (conf.get('darkMode') === null) {
      win.webContents.send('set-dark-mode', nativeTheme.shouldUseDarkColors)
    }
  })
  /* ******************************************************************** */

  // create app menu
  const menuTemplate = appMenuTemplate(conf)
  const menu = Menu.buildFromTemplate(menuTemplate)
  Menu.setApplicationMenu(menu)

  // modify menu bar
  setMenuBarVisibility(win, !conf.get('autoHideMenuBar'))

  // set menu checkbox values
  setMenuCheckbox(menu, 'autoHideMenuBar')
  setMenuCheckbox(menu, 'minimizeToTray')
  setMenuCheckbox(menu, 'closeToTray')
  setMenuCheckbox(menu, 'enableGPUAcceleration')

  // Set dark mode checkbox based on current state
  const darkModeItem = menu.getMenuItemById('darkMode') as MenuItem
  if (darkModeItem) darkModeItem.checked = initialDarkMode

  return win
}

/* ******************************************************************** */
// menu checkbox helper function
const setMenuCheckbox = (menu: Menu, menuItemId: string): void => {
  const menuItem = menu.getMenuItemById(menuItemId) as MenuItem
  if (menuItem) menuItem.checked = conf.get(menuItemId)
}

/* ******************************************************************** */
// IPC handler for toggling dark mode manually
ipcMain.handle('toggle-dark-mode', () => {
  const newTheme = nativeTheme.themeSource === 'dark' ? 'light' : 'dark'
  nativeTheme.themeSource = newTheme
  const isDark = newTheme === 'dark'
  conf.set('darkMode', isDark)

  // Update menu checkbox
  const darkModeItem = Menu.getApplicationMenu()?.getMenuItemById('darkMode') as MenuItem
  if (darkModeItem) darkModeItem.checked = isDark

  return newTheme
})