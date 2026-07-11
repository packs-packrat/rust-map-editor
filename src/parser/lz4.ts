/**
 * LZ4 legacy chunked stream decompression.
 *
 * The Rust .map file uses LZ4 legacy format which is a chunked block stream.
 * Each chunk: varint flags, varint origSize, [varint compSize if flags & 1], then block data.
 * Each block uses standard LZ4 block decompression.
 */

/**
 * Decode a single LZ4 block.
 * Based on the LZ4 block format specification.
 */
function lz4BlockDecode(input: Uint8Array, outputSize: number): Uint8Array {
  const output = new Uint8Array(outputSize)
  let ip = 0
  let op = 0

  while (ip < input.length) {
    const token = input[ip++]

    // Literals length
    let literalLength = token >> 4
    if (literalLength === 15) {
      let b: number
      do {
        b = input[ip++]
        literalLength += b
      } while (b === 255)
    }

    // Copy literals
    if (literalLength > 0) {
      output.set(input.subarray(ip, ip + literalLength), op)
      ip += literalLength
      op += literalLength
    }

    if (ip >= input.length) break

    // Match offset (16-bit little-endian)
    const offset = input[ip] | (input[ip + 1] << 8)
    ip += 2

    // Match length
    let matchLength = (token & 0x0f) + 4
    if ((token & 0x0f) === 15) {
      let b: number
      do {
        b = input[ip++]
        matchLength += b
      } while (b === 255)
    }

    // Copy match
    const matchStart = op - offset
    for (let i = 0; i < matchLength; i++) {
      output[op] = output[matchStart + i]
      op++
    }
  }

  return output
}

/**
 * Read a varint from a Uint8Array at the given offset.
 * Returns [value, newOffset].
 */
function readVarint(data: Uint8Array, offset: number): [number, number] {
  let result = 0
  let shift = 0
  let pos = offset

  while (pos < data.length) {
    const byte = data[pos++]
    result |= (byte & 0x7f) << shift
    if ((byte & 0x80) === 0) break
    shift += 7
  }

  return [result >>> 0, pos]
}

/**
 * Decompress an LZ4 legacy chunked stream.
 * The format is a sequence of chunks, each with:
 * - varint flags (if flags & 1, compressed size follows)
 * - varint original (decompressed) size
 * - varint compressed size (only if flags & 1)
 * - block data (compressed size bytes, or original size if uncompressed)
 */
export function decompressLz4Legacy(data: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = []
  let offset = 0

  while (offset < data.length) {
    // Read flags
    const [flags, pos1] = readVarint(data, offset)
    offset = pos1

    // Read original size
    const [origSize, pos2] = readVarint(data, offset)
    offset = pos2

    let compSize = origSize
    if (flags & 1) {
      // Compressed - read compressed size
      const [cs, pos3] = readVarint(data, offset)
      compSize = cs
      offset = pos3
    }

    const blockData = data.subarray(offset, offset + compSize)
    offset += compSize

    if (flags & 1) {
      // Compressed block
      chunks.push(lz4BlockDecode(blockData, origSize))
    } else {
      // Uncompressed block
      chunks.push(blockData.subarray(0, origSize))
    }
  }

  // Concatenate all chunks
  const totalSize = chunks.reduce((sum, c) => sum + c.length, 0)
  const result = new Uint8Array(totalSize)
  let pos = 0
  for (const chunk of chunks) {
    result.set(chunk, pos)
    pos += chunk.length
  }

  return result
}
