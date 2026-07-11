import { create } from 'zustand'
import type { ParsedMapFile, TerrainHeightmap, SplatData, PrefabData } from '@/parser/types'

interface MapStore {
  // Loading state
  isLoading: boolean
  error: string | null
  fileName: string | null

  // Parsed data
  parsedMap: ParsedMapFile | null
  terrain: TerrainHeightmap | null
  splat: SplatData | null

  // Prefab name resolution
  prefabNames: Map<number, string>
  gamePath: string | null
  isScanning: boolean
  scanError: string | null
  scanProgress: string | null

  // UI state
  selectedPrefab: PrefabData | null
  showWater: boolean
  showWireframe: boolean

  // Actions
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  setMapData: (fileName: string, parsed: ParsedMapFile, terrain: TerrainHeightmap | null, splat: SplatData | null) => void
  clearMap: () => void
  selectPrefab: (prefab: PrefabData | null) => void
  toggleWater: () => void
  toggleWireframe: () => void
  setPrefabNames: (names: Map<number, string>, gamePath: string) => void
  setScanning: (scanning: boolean) => void
  setScanError: (error: string | null) => void
  setScanProgress: (progress: string | null) => void
}

export const useMapStore = create<MapStore>((set) => ({
  isLoading: false,
  error: null,
  fileName: null,
  parsedMap: null,
  terrain: null,
  splat: null,
  prefabNames: new Map(),
  gamePath: null,
  isScanning: false,
  scanError: null,
  scanProgress: null,
  selectedPrefab: null,
  showWater: true,
  showWireframe: false,

  setLoading: (loading) => set({ isLoading: loading }),
  setError: (error) => set({ error, isLoading: false }),
  setMapData: (fileName, parsedMap, terrain, splat) =>
    set({ fileName, parsedMap, terrain, splat, isLoading: false, error: null }),
  clearMap: () =>
    set({
      fileName: null,
      parsedMap: null,
      terrain: null,
      splat: null,
      selectedPrefab: null,
      error: null,
    }),
  selectPrefab: (prefab) => set({ selectedPrefab: prefab }),
  toggleWater: () => set((s) => ({ showWater: !s.showWater })),
  toggleWireframe: () => set((s) => ({ showWireframe: !s.showWireframe })),
  setPrefabNames: (names, gamePath) => set({ prefabNames: names, gamePath, isScanning: false, scanError: null }),
  setScanning: (scanning) => set({ isScanning: scanning }),
  setScanError: (error) => set({ scanError: error, isScanning: false }),
  setScanProgress: (progress) => set({ scanProgress: progress }),
}))
