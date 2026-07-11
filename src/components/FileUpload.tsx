import React, { useRef, useState, useCallback } from 'react'
import { useMapStore } from '@/store/mapStore'
import { parseMapFile, extractTerrainHeightmap, extractSplatData } from '@/parser/rustMap'

declare global {
  interface Window {
    mapApi: {
      openMapDialog: () => Promise<{ path: string; data: ArrayBuffer } | null>
      readMapFile: (filePath: string) => Promise<ArrayBuffer>
      selectGamePath: () => Promise<string | null>
      scanGamePath: (gamePath: string) => Promise<{
        prefabCount?: number
        bundlesScanned?: number
        fromCache?: boolean
        error?: string
      }>
      resolvePrefabNames: (prefabIds: number[]) => Promise<Record<number, string>>
      getPrefabCacheInfo: () => Promise<{ gamePath: string | null; prefabCount: number }>
    }
  }
}

export function FileUpload() {
  const setLoading = useMapStore((s) => s.setLoading)
  const setError = useMapStore((s) => s.setError)
  const setMapData = useMapStore((s) => s.setMapData)
  const clearMap = useMapStore((s) => s.clearMap)
  const error = useMapStore((s) => s.error)
  const hasMap = useMapStore((s) => s.parsedMap !== null)
  const gamePath = useMapStore((s) => s.gamePath)
  const isScanning = useMapStore((s) => s.isScanning)
  const scanError = useMapStore((s) => s.scanError)
  const setScanning = useMapStore((s) => s.setScanning)
  const setScanError = useMapStore((s) => s.setScanError)
  const setPrefabNames = useMapStore((s) => s.setPrefabNames)
  const prefabNames = useMapStore((s) => s.prefabNames)
  const parsedMap = useMapStore((s) => s.parsedMap)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSelectGamePath = useCallback(async () => {
    try {
      const selectedPath = await window.mapApi.selectGamePath()
      if (!selectedPath) return

      setScanning(true)
      setScanError(null)

      const result = await window.mapApi.scanGamePath(selectedPath)

      if (result.error) {
        setScanError(result.error)
        return
      }

      // Build the name map in renderer from resolved names
      if (parsedMap && result.prefabCount && result.prefabCount > 0) {
        const prefabIds = parsedMap.world.prefabs.map((p) => p.id)
        const resolved = await window.mapApi.resolvePrefabNames(prefabIds)
        const nameMap = new Map<number, string>()
        for (const [id, name] of Object.entries(resolved)) {
          nameMap.set(Number(id), name)
        }
        setPrefabNames(nameMap, selectedPath)
      } else {
        // Just store the game path with empty names for now
        setPrefabNames(new Map(), selectedPath)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setScanError(message)
    }
  }, [setScanning, setScanError, setPrefabNames, parsedMap])

  // Auto-resolve prefab names when a map is loaded and game path is already set
  const autoResolveNames = useCallback(async () => {
    if (!parsedMap || !gamePath || prefabNames.size > 0) return
    try {
      const prefabIds = parsedMap.world.prefabs.map((p) => p.id)
      const resolved = await window.mapApi.resolvePrefabNames(prefabIds)
      if (Object.keys(resolved).length > 0) {
        const nameMap = new Map<number, string>()
        for (const [id, name] of Object.entries(resolved)) {
          nameMap.set(Number(id), name)
        }
        setPrefabNames(nameMap, gamePath)
      }
    } catch {
      // ignore
    }
  }, [parsedMap, gamePath, prefabNames.size, setPrefabNames])

  React.useEffect(() => {
    autoResolveNames()
  }, [autoResolveNames])

  const handleFile = useCallback(
    async (fileName: string, buffer: ArrayBuffer) => {
      setLoading(true)
      try {
        // Use setTimeout to allow loading state to render
        await new Promise((resolve) => setTimeout(resolve, 50))

        const parsed = parseMapFile(buffer)
        const terrain = extractTerrainHeightmap(parsed.world)
        const splat = extractSplatData(parsed.world)
        setMapData(fileName, parsed, terrain, splat)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        setError(`Failed to parse map: ${message}`)
      }
    },
    [setLoading, setError, setMapData]
  )

  const handleOpenDialog = useCallback(async () => {
    try {
      const result = await window.mapApi.openMapDialog()
      if (!result) return
      await handleFile(result.path, result.data)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(`Failed to open file: ${message}`)
    }
  }, [handleFile, setError])

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = async () => {
        await handleFile(file.name, reader.result as ArrayBuffer)
      }
      reader.onerror = () => setError('Failed to read file')
      reader.readAsArrayBuffer(file)
    },
    [handleFile, setError]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      const file = e.dataTransfer.files[0]
      if (!file) return
      if (!file.name.endsWith('.map')) {
        setError('Please drop a .map file')
        return
      }
      const reader = new FileReader()
      reader.onload = async () => {
        await handleFile(file.name, reader.result as ArrayBuffer)
      }
      reader.onerror = () => setError('Failed to read file')
      reader.readAsArrayBuffer(file)
    },
    [handleFile, setError]
  )

  const gamePathSection = (
    <div className="mt-2 pt-2 border-t border-border">
      <div className="flex items-center gap-2 mb-1">
        <svg className="w-4 h-4 text-muted-foreground flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
        </svg>
        <span className="text-xs font-medium text-foreground">Prefab Names</span>
      </div>
      {gamePath ? (
        <div className="text-xs text-muted-foreground truncate" title={gamePath}>
          {prefabNames.size > 0 ? `${prefabNames.size} names resolved` : 'Scanned - no names found'}
          <br />
          <span className="text-muted-foreground/60">{gamePath.split('/').pop()}</span>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground mb-1">
          Link game to resolve prefab IDs to names
        </p>
      )}
      <button
        onClick={handleSelectGamePath}
        disabled={isScanning}
        className="w-full px-2 py-1.5 text-xs bg-secondary text-foreground rounded border border-border hover:border-primary/50 transition-colors disabled:opacity-50"
      >
        {isScanning ? 'Scanning bundles...' : gamePath ? 'Change Game Path' : 'Link Rust Game Install'}
      </button>
      {scanError && (
        <div className="mt-1 p-1.5 text-xs text-red-400 bg-red-950/30 rounded border border-red-900/50">
          {scanError}
        </div>
      )}
    </div>
  )

  if (hasMap) {
    return (
      <div className="p-3 border-b border-border">
        <button
          onClick={handleOpenDialog}
          className="w-full px-3 py-2 text-sm bg-primary text-primary-foreground rounded hover:opacity-90 transition-opacity font-medium"
        >
          Open Another Map
        </button>
        {gamePathSection}
      </div>
    )
  }

  return (
    <div className="p-3 border-b border-border">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-primary bg-primary/10'
            : 'border-border hover:border-primary/50'
        }`}
      >
        <svg
          className="w-10 h-10 mx-auto mb-2 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 103.583 6.9a4.5 4.5 0 018.834-1.5A4.5 4.5 0 1118 16M9 13l3-3 3 3M12 10v9"
          />
        </svg>
        <p className="text-sm text-foreground font-medium">
          Drop .map file here
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          or click to browse
        </p>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".map"
        onChange={handleFileInput}
        className="hidden"
      />
      {error && (
        <div className="mt-2 p-2 text-xs text-red-400 bg-red-950/30 rounded border border-red-900/50">
          {error}
        </div>
      )}
      {gamePathSection}
    </div>
  )
}
