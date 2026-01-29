import ConfigStore from 'electron-store'

// Tree node interface for topic/subtopic structure
export interface TreeNode {
  id: string
  name: string
  children: TreeNode[]
  collapsed?: boolean
}

// Microsoft Excel Online URL
const appDefaults = {
  homepage: 'https://www.office.com/launch/excel',
  autoHideMenuBar: false,
  minimizeToTray: false,
  closeToTray: false,
  autoShowAboutWindow: true,
  enableGPUAcceleration: false,
  wasMaximized: false,
  width: 800,
  height: 600,
  // Dark mode setting: null = follow system, true = dark, false = light
  darkMode: null as boolean | null,
  // Tree data for roadmap/topic visualization
  treeData: [] as TreeNode[]
}
export const conf = new ConfigStore({ defaults: appDefaults })
