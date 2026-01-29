import { contextBridge, ipcRenderer } from 'electron'

// Get the app version synchronously at startup
const appVersion: string = ipcRenderer.sendSync('get-app-version', 'getting-app-version')
ipcRenderer.send('app-ver', appVersion)

// Define all exposed functions and properties
contextBridge.exposeInMainWorld('electron', {
  // Write app version into the DOM
  writeVer: (): void => {
    document.write('v' + appVersion)
  },

  // Close the About window
  closeAbout: (): void => {
    ipcRenderer.send('close-about-window', 'closing-about-window')
  },

  // Toggle About window visibility state
  toggleAboutWindowState: (): void => {
    const aboutToggle = document.getElementById('aboutToggle') as HTMLInputElement
    ipcRenderer.send('change-about-window-state', aboutToggle.checked)
  },

  // Initialize About window toggle state
  setAboutWindowState: (): void => {
    ipcRenderer.send('get-about-toggle-state')
    ipcRenderer.on('about-toggle-state-reply', (_event, value) => {
      const aboutToggle = document.getElementById('aboutToggle') as HTMLInputElement
      aboutToggle.checked = value
    })
  },

  // Open an external link
  openExternal: (url: string): void => {
    console.log(url)
    ipcRenderer.send('open-external', url)
  },

  /* ************************************************************
     🌓 DARK MODE SUPPORT
     ************************************************************/

  // Toggle dark mode manually from the renderer (e.g., when user clicks a button)
  toggleDarkMode: async (): Promise<string> => {
    const newTheme = await ipcRenderer.invoke('toggle-dark-mode')
    applyTheme(newTheme === 'dark')
    return newTheme
  }
})

// Helper function to apply theme
const applyTheme = (isDarkMode: boolean): void => {
  if (isDarkMode) {
    document.body.classList.remove('light-mode')
  } else {
    document.body.classList.add('light-mode')
  }
}

// Listen for theme updates from main process
ipcRenderer.on('set-dark-mode', (_event, isDarkMode) => {
  applyTheme(isDarkMode)
})

// Optionally: respond to a manual menu-triggered toggle
ipcRenderer.on('toggle-dark-mode-request', async () => {
  const newTheme = await ipcRenderer.invoke('toggle-dark-mode')
  applyTheme(newTheme === 'dark')
})
