export interface VectorData {
  x: number
  y: number
  z: number
}

export interface MapData {
  name: string
  data: Uint8Array
}

export interface PrefabData {
  category: string
  id: number
  position: VectorData
  rotation: VectorData
  scale: VectorData
}

export interface PathData {
  name: string
  nodes: VectorData[]
  // Additional fields from protobuf
  [key: string]: unknown
}

export interface WorldData {
  size: number
  maps: MapData[]
  prefabs: PrefabData[]
  paths: PathData[]
}

export interface ParsedMapFile {
  version: number
  timestamp: number
  world: WorldData
}

export interface TerrainHeightmap {
  resolution: number
  heights: Float32Array
  size: number
}

export interface SplatData {
  resolution: number
  channels: Uint8Array[]
  channelNames: string[]
}

export const SPLAT_CHANNEL_NAMES = [
  'Dirt',
  'Snow',
  'Sand',
  'Rock',
  'Grass',
  'Forest',
  'Stones',
  'Gravel',
] as const

export const BIOME_CHANNEL_NAMES = [
  'Biome0',
  'Biome1',
  'Biome2',
  'Biome3',
] as const

export const TerrainTopology = {
  Field: 1,
  Cliff: 2,
  Summit: 4,
  Beachside: 8,
  Beach: 16,
  Forest: 32,
  Forestside: 64,
  Ocean: 128,
  Oceanside: 256,
  Decor: 512,
  Monument: 1024,
  Road: 2048,
  Roadside: 4096,
  Swamp: 8192,
  Bridge: 8192,
  River: 16384,
  Riverside: 32768,
  Lake: 65536,
  Lakeside: 131072,
  Offshore: 262144,
  Powerline: 524288,
  Rail: 524288,
  Runway: 1048576,
  Railside: 1048576,
  Building: 2097152,
  Cliffside: 4194304,
  Mountain: 8388608,
  Clutter: 16777216,
  Alt: 33554432,
  Tier0: 67108864,
  Tier1: 134217728,
  Tier2: 268435456,
  Mainland: 536870912,
  Hilltop: 1073741824,
} as const
