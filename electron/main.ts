import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, extname } from 'path'
import { createHash } from 'crypto'
import { extractAssetPathsFromBundle } from '../src/parser/unityBundle'

let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#1a1a1e',
    title: 'Rust Map Editor',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('dialog:openMap', async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Rust .map File',
    filters: [{ name: 'Rust Map Files', extensions: ['map'] }],
    properties: ['openFile'],
  })
  if (result.canceled || result.filePaths.length === 0) return null

  const filePath = result.filePaths[0]
  const buffer = readFileSync(filePath)
  return {
    path: filePath,
    data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  }
})

ipcMain.handle('file:readMap', async (_event, filePath: string) => {
  const buffer = readFileSync(filePath)
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
})

// --- Prefab name resolution ---

let cachedPrefabNames: Map<number, string> | null = null
let cachedGamePath: string | null = null

/** Recursively find all .unity3d files in a directory */
function findUnityBundles(dir: string, maxDepth = 3): string[] {
  const results: string[] = []
  function scan(currentDir: string, depth: number) {
    if (depth > maxDepth) return
    let entries: string[]
    try {
      entries = readdirSync(currentDir)
    } catch {
      return
    }
    for (const entry of entries) {
      const fullPath = join(currentDir, entry)
      let stat
      try {
        stat = statSync(fullPath)
      } catch {
        continue
      }
      if (stat.isDirectory()) {
        scan(fullPath, depth + 1)
      } else if (extname(entry) === '.unity3d') {
        results.push(fullPath)
      }
    }
  }
  scan(dir, 0)
  return results
}

/** Compute Rust prefab ID from asset path (MD5 first 4 bytes as uint32 LE) */
function prefabPathToId(assetPath: string): number {
  const hash = createHash('md5').update(assetPath.toLowerCase()).digest()
  return (hash[0] | (hash[1] << 8) | (hash[2] << 16) | (hash[3] << 24)) >>> 0
}

ipcMain.handle('dialog:selectGamePath', async () => {
  if (!mainWindow) return null
  // On macOS, .app bundles appear as files in the dialog, so we need 'openFile' too.
  // On Windows/Linux, Rust is typically a directory with an .exe inside.
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Rust Game Directory or Executable',
    properties: process.platform === 'darwin' ? ['openDirectory', 'openFile'] : ['openDirectory'],
    filters: process.platform === 'darwin' ? [{ name: 'Applications', extensions: ['app'] }] : undefined,
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

ipcMain.handle('prefab:scanGamePath', async (_event, gamePath: string) => {
  // Check if we already have cached results for this path
  if (cachedGamePath === gamePath && cachedPrefabNames) {
    return { prefabCount: cachedPrefabNames.size, fromCache: true }
  }

  // Resolve the actual data directory across platforms
  // The user may have selected:
  //   - The Rust game folder (Windows/Linux: contains RustClient.exe + RustClient_Data/)
  //   - A .app bundle (macOS: RustClient.app, data is in Contents/RustClient_Data/)
  //   - The Steam common/Rust folder (contains the .exe or .app)
  //   - The *_Data directory directly
  const dataDirNames = ['RustClient_Data', 'RustDedicated_Data', 'Rust_Data']
  const searchDirs: string[] = []

  // Case 1: user selected a .app bundle on macOS
  if (gamePath.endsWith('.app')) {
    searchDirs.push(join(gamePath, 'Contents'))
    searchDirs.push(gamePath) // in case the .app is treated as a dir
  }

  // Case 2: user selected a folder that directly contains a *_Data dir
  for (const dir of dataDirNames) {
    searchDirs.push(join(gamePath, dir))
  }

  // Case 3: on macOS, the .app might be inside the selected folder
  // e.g., user selected ~/Library/.../common/Rust/ which contains RustClient.app
  try {
    const entries = readdirSync(gamePath)
    for (const entry of entries) {
      if (entry.endsWith('.app')) {
        searchDirs.push(join(gamePath, entry, 'Contents'))
      }
      // Also check subdirectories that might contain *_Data
      const subPath = join(gamePath, entry)
      try {
        if (statSync(subPath).isDirectory()) {
          for (const dir of dataDirNames) {
            searchDirs.push(join(subPath, dir))
          }
        }
      } catch {
        // skip
      }
    }
  } catch {
    // gamePath might not be readable as a directory
  }

  // Case 4: the selected path IS a *_Data directory
  searchDirs.push(gamePath)

  // Find the first directory that exists and contains .unity3d files
  let bundleFiles: string[] = []
  let bundleDir = ''
  for (const dir of searchDirs) {
    try {
      if (statSync(dir).isDirectory()) {
        const found = findUnityBundles(dir)
        if (found.length > 0) {
          bundleFiles = found
          bundleDir = dir
          break
        }
      }
    } catch {
      // dir doesn't exist, try next
    }
  }

  if (bundleFiles.length === 0) {
    return {
      error:
        'No .unity3d files found. On macOS, select the RustClient.app bundle. On Windows/Linux, select the folder containing RustClient.exe.',
    }
  }

  const nameMap = new Map<number, string>()
  let processed = 0

  for (const bundleFile of bundleFiles) {
    try {
      const buffer = readFileSync(bundleFile)
      const assetPaths = extractAssetPathsFromBundle(new Uint8Array(buffer))
      for (const path of assetPaths) {
        if (path.endsWith('.prefab')) {
          const id = prefabPathToId(path)
          if (!nameMap.has(id)) {
            nameMap.set(id, path)
          }
        }
      }
    } catch {
      // Skip bundles that fail to parse
    }
    processed++
  }

  cachedPrefabNames = nameMap
  cachedGamePath = gamePath

  return { prefabCount: nameMap.size, bundlesScanned: bundleFiles.length, fromCache: false }
})

ipcMain.handle('prefab:resolveNames', async (_event, prefabIds: number[]) => {
  if (!cachedPrefabNames) {
    return {}
  }
  const result: Record<number, string> = {}
  for (const id of prefabIds) {
    const name = cachedPrefabNames.get(id)
    if (name) {
      result[id] = name
    }
  }
  return result
})

ipcMain.handle('prefab:getCacheInfo', async () => {
  return {
    gamePath: cachedGamePath,
    prefabCount: cachedPrefabNames?.size ?? 0,
  }
})
