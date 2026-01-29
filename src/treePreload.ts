import { contextBridge, ipcRenderer } from 'electron'

interface TreeNode {
  id: string
  name: string
  children: TreeNode[]
  collapsed?: boolean
}

let treeData: TreeNode[] = []
let selectedNodeId: string | null = null
let editMode: 'add-root' | 'add-child' | 'edit' = 'add-root'

// Generate unique ID
const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2)
}

// Find node by ID recursively
const findNode = (nodes: TreeNode[], id: string): TreeNode | null => {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findNode(node.children, id)
    if (found) return found
  }
  return null
}

// Find parent node
const findParent = (nodes: TreeNode[], id: string, parent: TreeNode | null = null): TreeNode | null => {
  for (const node of nodes) {
    if (node.id === id) return parent
    const found = findParent(node.children, id, node)
    if (found !== undefined) return found
  }
  return null
}

// Delete node by ID
const deleteNode = (nodes: TreeNode[], id: string): boolean => {
  const index = nodes.findIndex(n => n.id === id)
  if (index !== -1) {
    nodes.splice(index, 1)
    return true
  }
  for (const node of nodes) {
    if (deleteNode(node.children, id)) return true
  }
  return false
}

// Render tree to DOM
const renderTree = (): void => {
  const treeEl = document.getElementById('tree') as HTMLDivElement
  const emptyState = document.getElementById('emptyState') as HTMLDivElement

  if (treeData.length === 0) {
    emptyState.style.display = 'block'
    treeEl.innerHTML = ''
    return
  }

  emptyState.style.display = 'none'
  treeEl.innerHTML = ''

  treeData.forEach(node => {
    treeEl.appendChild(createNodeElement(node))
  })
}

// Create node HTML element
const createNodeElement = (node: TreeNode): HTMLElement => {
  const nodeEl = document.createElement('div')
  nodeEl.className = 'tree-node'
  nodeEl.dataset.id = node.id

  const contentEl = document.createElement('div')
  contentEl.className = 'node-content'
  contentEl.innerHTML = `<span class="node-text">${escapeHtml(node.name)}</span>`

  if (node.children.length > 0) {
    const toggleBtn = document.createElement('button')
    toggleBtn.className = 'toggle-btn'
    toggleBtn.innerHTML = node.collapsed ? '▶' : '▼'
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation()
      node.collapsed = !node.collapsed
      saveTreeData()
      renderTree()
    })
    contentEl.appendChild(toggleBtn)
  }

  // Context menu on right click
  contentEl.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    showContextMenu(e.clientX, e.clientY, node.id)
  })

  nodeEl.appendChild(contentEl)

  // Add children
  if (node.children.length > 0) {
    const childrenEl = document.createElement('div')
    childrenEl.className = `node-children${node.collapsed ? ' collapsed' : ''}`
    node.children.forEach(child => {
      childrenEl.appendChild(createNodeElement(child))
    })
    nodeEl.appendChild(childrenEl)
  }

  return nodeEl
}

// Escape HTML
const escapeHtml = (text: string): string => {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// Show context menu
const showContextMenu = (x: number, y: number, nodeId: string): void => {
  selectedNodeId = nodeId
  const menu = document.getElementById('contextMenu') as HTMLDivElement
  menu.style.left = `${x}px`
  menu.style.top = `${y}px`
  menu.classList.add('visible')
}

// Hide context menu
const hideContextMenu = (): void => {
  const menu = document.getElementById('contextMenu') as HTMLDivElement
  menu.classList.remove('visible')
}

// Show modal
const showModal = (title: string, value: string = ''): void => {
  const modal = document.getElementById('editModal') as HTMLDivElement
  const modalTitle = document.getElementById('modalTitle') as HTMLHeadingElement
  const input = document.getElementById('topicInput') as HTMLInputElement
  
  modalTitle.textContent = title
  input.value = value
  modal.classList.add('visible')
  input.focus()
}

// Hide modal
const hideModal = (): void => {
  const modal = document.getElementById('editModal') as HTMLDivElement
  modal.classList.remove('visible')
}

// Save tree data to main process
const saveTreeData = (): void => {
  ipcRenderer.send('save-tree-data', treeData)
}

// Set all nodes collapsed state recursively
const setAllCollapsed = (nodes: TreeNode[], collapsed: boolean): void => {
  nodes.forEach(node => {
    node.collapsed = collapsed
    setAllCollapsed(node.children, collapsed)
  })
}

// Expose API to renderer
contextBridge.exposeInMainWorld('treeAPI', {
  initTree: (): void => {
    // Load tree data from main process
    treeData = ipcRenderer.sendSync('get-tree-data') || []
    renderTree()

    // Set up event listeners
    document.addEventListener('click', () => hideContextMenu())
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        hideContextMenu()
        hideModal()
      }
    })

    // Close button
    document.getElementById('closeBtn')?.addEventListener('click', () => {
      ipcRenderer.send('close-tree-window')
    })

    // Add root button
    document.getElementById('addRootBtn')?.addEventListener('click', () => {
      editMode = 'add-root'
      showModal('Add Topic')
    })

    // Expand all
    document.getElementById('expandAllBtn')?.addEventListener('click', () => {
      setAllCollapsed(treeData, false)
      saveTreeData()
      renderTree()
    })

    // Collapse all
    document.getElementById('collapseAllBtn')?.addEventListener('click', () => {
      setAllCollapsed(treeData, true)
      saveTreeData()
      renderTree()
    })

    // Context menu actions
    document.querySelectorAll('.context-menu-item').forEach(item => {
      item.addEventListener('click', (e) => {
        const action = (e.target as HTMLElement).dataset.action
        if (!selectedNodeId) return

        const node = findNode(treeData, selectedNodeId)
        if (!node) return

        switch (action) {
          case 'add':
            editMode = 'add-child'
            showModal('Add Subtopic')
            break
          case 'edit':
            editMode = 'edit'
            showModal('Edit Topic', node.name)
            break
          case 'delete':
            deleteNode(treeData, selectedNodeId)
            saveTreeData()
            renderTree()
            break
        }
        hideContextMenu()
      })
    })

    // Modal cancel button
    document.getElementById('cancelBtn')?.addEventListener('click', () => {
      hideModal()
    })

    // Modal save button
    document.getElementById('saveBtn')?.addEventListener('click', () => {
      const input = document.getElementById('topicInput') as HTMLInputElement
      const name = input.value.trim()
      if (!name) return

      if (editMode === 'add-root') {
        treeData.push({ id: generateId(), name, children: [] })
      } else if (editMode === 'add-child' && selectedNodeId) {
        const parent = findNode(treeData, selectedNodeId)
        if (parent) {
          parent.children.push({ id: generateId(), name, children: [] })
          parent.collapsed = false
        }
      } else if (editMode === 'edit' && selectedNodeId) {
        const node = findNode(treeData, selectedNodeId)
        if (node) node.name = name
      }

      saveTreeData()
      renderTree()
      hideModal()
    })

    // Enter key in input
    document.getElementById('topicInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        document.getElementById('saveBtn')?.click()
      }
    })
  }
})

/* ************************************************************
   🌓 DARK MODE SUPPORT FOR TREE WINDOW
   ************************************************************/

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

