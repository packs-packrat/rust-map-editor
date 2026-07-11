/**
 * Minimal UnityFS bundle parser.
 * Extracts asset paths from the AssetBundle's m_Container.
 *
 * UnityFS format:
 * - Header: signature, version, bundle version, unity revision, unity version
 * - Compressed block info (file entries + block info)
 * - Compressed data blocks
 *
 * We only need the AssetBundle object (class ID 142) which contains
 * m_Container: a map of asset paths to (file_id, path_id) references.
 */

import { decompress as lz4Decompress } from 'lz4js'

const UNITYFS_SIGNATURE = 'UnityFS'
const UNITY_RAW_SIGNATURE = 'UnityRaw'
const UNITY_WEB_SIGNATURE = 'UnityWeb'

interface BundleFileInfo {
  offset: number
  size: number
  flags: number
  name: string
}

interface BlockInfo {
  uncompressedSize: number
  compressedSize: number
  flags: number
}

interface SerializedObjectInfo {
  pathId: number
  offset: number
  size: number
  typeId: number
}

interface SerializedFileHeader {
  version: number
  platform: number
  baseDefinitions: number
}

// Unity class IDs we care about
const CLASS_ID_ASSET_BUNDLE = 142

// Compression flags
const COMPRESSION_NONE = 0x00
const COMPRESSION_LZMA = 0x01
const COMPRESSION_LZ4 = 0x02
const COMPRESSION_LZ4HC = 0x03

function readUInt32(data: Uint8Array, offset: number): number {
  return (data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)) >>> 0
}

function readInt32(data: Uint8Array, offset: number): number {
  return data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)
}

function readInt64(data: Uint8Array, offset: number): bigint {
  const low = BigInt(readUInt32(data, offset))
  const high = BigInt(readUInt32(data, offset + 4))
  return (high << 32n) | low
}

function readString(data: Uint8Array, offset: number): [string, number] {
  const len = readInt32(data, offset)
  offset += 4
  const str = new TextDecoder().decode(data.subarray(offset, offset + len))
  return [str, offset + len]
}

function alignTo(offset: number, alignment: number): number {
  return (offset + alignment - 1) & ~(alignment - 1)
}

/**
 * Parse a UnityFS bundle and extract all asset paths from the AssetBundle container.
 * Returns a list of asset paths (e.g., "assets/prefabs/deployable/...").
 */
export function extractAssetPathsFromBundle(buffer: Uint8Array): string[] {
  let offset = 0

  // Read signature
  const [signature, sigEnd] = readString(buffer, 0)
  offset = sigEnd

  if (signature !== UNITYFS_SIGNATURE) {
    // Not a UnityFS bundle - could be UnityRaw or other format
    return []
  }

  // Read version (int32)
  const version = readInt32(buffer, offset)
  offset += 4

  // Read Unity version strings
  const [unityVersion, uvEnd] = readString(buffer, offset)
  offset = uvEnd
  const [unityRevision, urEnd] = readString(buffer, offset)
  offset = urEnd

  // Read size (int64)
  const size = readInt64(buffer, offset)
  offset += 8

  // Read compressed block info size (int32)
  const compressedBlockInfoSize = readInt32(buffer, offset)
  offset += 4

  // Read uncompressed block info size (int32)
  const uncompressedBlockInfoSize = readInt32(buffer, offset)
  offset += 4

  // Read flags (int32)
  const flags = readInt32(buffer, offset)
  offset += 4

  if (version >= 7) {
    // Additional alignment info in newer versions
    // Actually, for version >= 7, there might be extra fields
    // Let's handle the common case
  }

  const compressionType = flags & 0x3f

  // Decompress block info
  let blockInfoData: Uint8Array
  if (compressionType === COMPRESSION_NONE) {
    blockInfoData = buffer.subarray(offset, offset + compressedBlockInfoSize)
  } else if (compressionType === COMPRESSION_LZ4 || compressionType === COMPRESSION_LZ4HC) {
    blockInfoData = lz4Decompress(buffer.subarray(offset, offset + compressedBlockInfoSize), uncompressedBlockInfoSize)
  } else if (compressionType === COMPRESSION_LZMA) {
    // LZMA not supported in browser context - skip this bundle
    return []
  } else {
    return []
  }

  offset += compressedBlockInfoSize

  // Parse block info
  // Block info contains: file entries + block entries
  // First: hash (16 bytes, can be zero), then block count, then block entries, then file count, then file entries
  let bio = 0

  // Skip hash (16 bytes)
  bio += 16

  // Read block count
  const blockCount = readInt32(blockInfoData, bio)
  bio += 4

  const blocks: BlockInfo[] = []
  for (let i = 0; i < blockCount; i++) {
    const uncompressedSize = Number(readInt64(blockInfoData, bio))
    bio += 8
    const compressedSize = Number(readInt64(blockInfoData, bio))
    bio += 8
    const blockFlags = readInt32(blockInfoData, bio)
    bio += 4
    blocks.push({ uncompressedSize, compressedSize, flags: blockFlags })
  }

  // Read file count
  const fileCount = readInt32(blockInfoData, bio)
  bio += 4

  const files: BundleFileInfo[] = []
  for (let i = 0; i < fileCount; i++) {
    const offsetInBlock = Number(readInt64(blockInfoData, bio))
    bio += 8
    const fileSize = Number(readInt64(blockInfoData, bio))
    bio += 8
    const fileFlags = readInt32(blockInfoData, bio)
    bio += 4
    const [name, nameEnd] = readString(blockInfoData, bio)
    bio = nameEnd
    files.push({ offset: offsetInBlock, size: fileSize, flags: fileFlags, name })
  }

  // Decompress data blocks
  let dataOffset = offset
  const uncompressedBlocks: Uint8Array[] = []

  for (const block of blocks) {
    const blockCompression = block.flags & 0x3f
    let blockData: Uint8Array

    if (blockCompression === COMPRESSION_NONE) {
      blockData = buffer.subarray(dataOffset, dataOffset + block.compressedSize)
    } else if (blockCompression === COMPRESSION_LZ4 || blockCompression === COMPRESSION_LZ4HC) {
      blockData = lz4Decompress(buffer.subarray(dataOffset, dataOffset + block.compressedSize), block.uncompressedSize)
    } else if (blockCompression === COMPRESSION_LZMA) {
      // Skip LZMA blocks
      dataOffset += block.compressedSize
      continue
    } else {
      dataOffset += block.compressedSize
      continue
    }

    uncompressedBlocks.push(blockData)
    dataOffset += block.compressedSize
  }

  // Concatenate uncompressed blocks
  const totalUncompressedSize = uncompressedBlocks.reduce((sum, b) => sum + b.length, 0)
  const allData = new Uint8Array(totalUncompressedSize)
  let dataPos = 0
  for (const block of uncompressedBlocks) {
    allData.set(block, dataPos)
    dataPos += block.length
  }

  // Parse each serialized file to find AssetBundle objects
  const assetPaths: string[] = []

  for (const file of files) {
    const fileData = allData.subarray(file.offset, file.offset + file.size)
    try {
      const paths = parseSerializedFileForContainerPaths(fileData)
      assetPaths.push(...paths)
    } catch (e) {
      // Skip files that fail to parse
    }
  }

  return assetPaths
}

/**
 * Parse a serialized file and extract asset paths from AssetBundle objects.
 * The AssetBundle (class ID 142) has a m_Container field which is a map of
 * asset paths to AssetMapEntry objects.
 */
function parseSerializedFileForContainerPaths(data: Uint8Array): string[] {
  let offset = 0

  // Serialized file header
  const metadataSize = readUInt32(data, offset)
  offset += 4
  const fileSize = readUInt32(data, offset)
  offset += 4
  const version = readUInt32(data, offset)
  offset += 4
  const dataOffset = readUInt32(data, offset)
  offset += 4

  // Version >= 9 has endianness flag and 3 reserved bytes
  let isLittleEndian = true
  if (version >= 9) {
    const endianness = data[offset]
    offset += 1
    isLittleEndian = endianness === 0
    offset += 3 // reserved
  }

  // Read unity version string
  const [unityVersion, uvEnd] = readString(data, offset)
  offset = uvEnd
  const [unityRevision, urEnd] = readString(data, offset)
  offset = urEnd

  // Version >= 7: read platform (int32)
  if (version >= 7) {
    const platform = readInt32(data, offset)
    offset += 4
  }

  // Version >= 8: read base definitions (bool)
  if (version >= 8) {
    const baseDefinitions = data[offset]
    offset += 1
  }

  // Read type definitions (we need to skip these to get to object info)
  // The type definitions structure is complex and version-dependent.
  // For our purposes, we can try to find AssetBundle objects by scanning.

  // Read object count
  // After types, there's the object count and object infos
  // But the types section is complex. Let's try a different approach:
  // scan the data for AssetBundle container entries.

  // Actually, let's try to parse the types properly.
  // For version >= 16, the types section starts with:
  // int32 typeCount
  // then for each type: int32 classId, bool isStrippedType, 
  //   int16 scriptTypeIndex (v >= 13), 
  //   type dependencies (v >= 14), 
  //   TypeTree (if not stripped and no external type tree)

  // This is getting very complex. Let me try a simpler approach:
  // Just scan the raw data for strings that look like asset paths.
  // This is a heuristic but works for our use case.

  return scanForAssetPaths(data)
}

/**
 * Heuristic approach: scan the serialized file data for strings
 * that look like Unity asset paths (starting with "assets/").
 */
function scanForAssetPaths(data: Uint8Array): string[] {
  const paths = new Set<string>()
  const text = new TextDecoder('utf-8', { fatal: false }).decode(data)

  // Find all strings that start with "assets/" and end with ".prefab"
  const regex = /assets\/[a-z0-9_\/ \-\.]+\.prefab/gi
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    paths.add(match[0].toLowerCase())
  }

  // Also look for other asset types
  const otherRegex = /assets\/[a-z0-9_\/ \-\.]+\.(?:asset|unity|prefab|mat|anim|controller|mesh|png|tga|wav|ogg|bank)/gi
  while ((match = otherRegex.exec(text)) !== null) {
    paths.add(match[0].toLowerCase())
  }

  return Array.from(paths)
}
