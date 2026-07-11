import { decompressLz4Legacy } from './lz4'
import { ProtobufReader, WIRE_TYPE } from './protobuf'
import type {
  WorldData,
  MapData,
  PrefabData,
  PathData,
  VectorData,
  ParsedMapFile,
  TerrainHeightmap,
  SplatData,
} from './types'
import { SPLAT_CHANNEL_NAMES } from './types'

/**
 * Parse a VectorData protobuf message (fields 1,2,3 = x,y,z as floats, wire type 5).
 */
function parseVector(reader: ProtobufReader): VectorData {
  const vec: VectorData = { x: 0, y: 0, z: 0 }
  while (!reader.isAtEnd) {
    const { fieldNumber, wireType } = reader.readTag()
    if (wireType === WIRE_TYPE.FIXED32) {
      const val = reader.readFloat()
      if (fieldNumber === 1) vec.x = val
      else if (fieldNumber === 2) vec.y = val
      else if (fieldNumber === 3) vec.z = val
      else reader.skipField(wireType)
    } else {
      reader.skipField(wireType)
    }
  }
  return vec
}

/**
 * Parse a PrefabData protobuf message.
 * Field 1: string category
 * Field 2: uint32 id
 * Field 3: VectorData position
 * Field 4: VectorData rotation
 * Field 5: VectorData scale
 */
function parsePrefab(reader: ProtobufReader): PrefabData {
  const prefab: PrefabData = {
    category: '',
    id: 0,
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  }

  while (!reader.isAtEnd) {
    const { fieldNumber, wireType } = reader.readTag()
    switch (fieldNumber) {
      case 1:
        prefab.category = reader.readString()
        break
      case 2:
        prefab.id = reader.readVarint()
        break
      case 3:
        prefab.position = parseVector(reader.readMessage())
        break
      case 4:
        prefab.rotation = parseVector(reader.readMessage())
        break
      case 5:
        prefab.scale = parseVector(reader.readMessage())
        break
      default:
        reader.skipField(wireType)
    }
  }

  return prefab
}

/**
 * Parse a PathData protobuf message.
 * Field 1: string name
 * Various other fields (bools, floats, etc.)
 * Nodes are VectorData repeated in a specific field.
 */
function parsePath(reader: ProtobufReader): PathData {
  const path: PathData = { name: '', nodes: [] }

  while (!reader.isAtEnd) {
    const { fieldNumber, wireType } = reader.readTag()
    switch (fieldNumber) {
      case 1:
        path.name = reader.readString()
        break
      case 7: // nodes field (repeated VectorData)
        path.nodes.push(parseVector(reader.readMessage()))
        break
      default:
        reader.skipField(wireType)
    }
  }

  return path
}

/**
 * Parse a MapData protobuf message.
 * Field 1: string name
 * Field 2: bytes data
 */
function parseMap(reader: ProtobufReader): MapData {
  const map: MapData = { name: '', data: new Uint8Array(0) }

  while (!reader.isAtEnd) {
    const { fieldNumber, wireType } = reader.readTag()
    switch (fieldNumber) {
      case 1:
        map.name = reader.readString()
        break
      case 2:
        map.data = reader.readBytes()
        break
      default:
        reader.skipField(wireType)
    }
  }

  return map
}

/**
 * Parse WorldData protobuf message.
 * Field 1: uint32 size
 * Field 2: repeated MapData maps
 * Field 3: repeated PrefabData prefabs
 * Field 4: repeated PathData paths
 */
function parseWorldData(reader: ProtobufReader): WorldData {
  const world: WorldData = {
    size: 0,
    maps: [],
    prefabs: [],
    paths: [],
  }

  while (!reader.isAtEnd) {
    const { fieldNumber, wireType } = reader.readTag()
    switch (fieldNumber) {
      case 1:
        world.size = reader.readVarint()
        break
      case 2:
        world.maps.push(parseMap(reader.readMessage()))
        break
      case 3:
        world.prefabs.push(parsePrefab(reader.readMessage()))
        break
      case 4:
        world.paths.push(parsePath(reader.readMessage()))
        break
      default:
        reader.skipField(wireType)
    }
  }

  return world
}

/**
 * Main entry point: parse a .map file from an ArrayBuffer.
 */
export function parseMapFile(buffer: ArrayBuffer): ParsedMapFile {
  const data = new Uint8Array(buffer)

  if (data.length < 12) {
    throw new Error('File too small to be a valid .map file')
  }

  // Read header: 4-byte version (uint32 LE) + 8-byte timestamp (int64 LE)
  const view = new DataView(buffer)
  const version = view.getUint32(0, true)
  const timestamp = Number(view.getBigInt64(4, true))

  if (version !== 9 && version !== 10) {
    throw new Error(`Unsupported map version: ${version} (expected 9 or 10)`)
  }

  // Decompress LZ4 legacy stream (starts at offset 12)
  const compressedData = data.subarray(12)
  const decompressed = decompressLz4Legacy(compressedData)

  // Parse protobuf WorldData
  const reader = new ProtobufReader(decompressed)
  const world = parseWorldData(reader)

  return { version, timestamp, world }
}

/**
 * Extract terrain heightmap from WorldData.
 * The 'terrain' map contains 16-bit height values indexed [z, x].
 * Height resolution: NextPowerOfTwo(size * 0.5) + 1
 */
export function extractTerrainHeightmap(world: WorldData): TerrainHeightmap | null {
  const terrainMap = world.maps.find((m) => m.name === 'terrain')
  if (!terrainMap) return null

  const data = terrainMap.data
  const heightCount = data.byteLength / 2
  const resolution = Math.round(Math.sqrt(heightCount))

  // Convert 16-bit signed values to floats
  // BitUtility.Short2Float maps signed short to float range
  // The terrain Y range is -500 to +500 (1000 total)
  // Short2Float: value / 32767.0 * 500.0 (approximate)
  const heights = new Float32Array(heightCount)
  const heightView = new DataView(data.buffer, data.byteOffset, data.byteLength)

  for (let i = 0; i < heightCount; i++) {
    const shortVal = heightView.getInt16(i * 2, true)
    heights[i] = (shortVal / 32767.0) * 500.0
  }

  return { resolution, heights, size: world.size }
}

/**
 * Extract splat data from WorldData.
 * The 'splat' map contains 8-bit values with 8 channels (RGBA x 2 textures).
 * Splat resolution: NextPowerOfTwo(size * 0.5)
 */
export function extractSplatData(world: WorldData): SplatData | null {
  const splatMap = world.maps.find((m) => m.name === 'splat')
  if (!splatMap) return null

  const data = splatMap.data
  const pixelCount = data.byteLength / 4 // 4 channels per pixel (RGBA)
  const resolution = Math.round(Math.sqrt(pixelCount))

  // Splat data is stored as 2 RGBA textures = 8 channels total
  // Each pixel has 4 bytes, so we have pixelCount pixels * 4 bytes
  // 8 channels means 2 layers of RGBA
  const channels: Uint8Array[] = []
  const numLayers = Math.floor(data.byteLength / (pixelCount * 4))

  for (let layer = 0; layer < numLayers && layer < 2; layer++) {
    for (let ch = 0; ch < 4; ch++) {
      const channelData = new Uint8Array(pixelCount)
      for (let i = 0; i < pixelCount; i++) {
        channelData[i] = data[layer * pixelCount * 4 + i * 4 + ch]
      }
      channels.push(channelData)
    }
  }

  return {
    resolution,
    channels,
    channelNames: [...SPLAT_CHANNEL_NAMES],
  }
}

/**
 * Get the next power of two.
 */
export function nextPowerOfTwo(n: number): number {
  let p = 1
  while (p < n) p <<= 1
  return p
}

/**
 * Calculate terrain mesh resolution from world size.
 */
export function getTerrainResolution(size: number): number {
  return nextPowerOfTwo(Math.floor(size * 0.5)) + 1
}
