/**
 * Minimal protobuf field reader.
 * No .proto file needed - parse fields by tag number and wire type.
 */

export const WIRE_TYPE = {
  VARINT: 0,
  FIXED64: 1,
  LENGTH_DELIMITED: 2,
  FIXED32: 5,
} as const

export interface ProtobufField {
  fieldNumber: number
  wireType: number
  value: number | bigint | string | Uint8Array | ProtobufReader
}

export class ProtobufReader {
  private data: Uint8Array
  private offset: number
  private end: number

  constructor(data: Uint8Array, start = 0, length?: number) {
    this.data = data
    this.offset = start
    this.end = length !== undefined ? start + length : data.length
  }

  get position(): number {
    return this.offset
  }

  get remaining(): number {
    return this.end - this.offset
  }

  get isAtEnd(): boolean {
    return this.offset >= this.end
  }

  readVarint(): number {
    let result = 0
    let shift = 0

    while (this.offset < this.end) {
      const byte = this.data[this.offset++]
      result |= (byte & 0x7f) << shift
      if ((byte & 0x80) === 0) break
      shift += 7
      if (shift > 35) {
        // Handle large varints - switch to bigint-safe reading
        return this.readVarintBig()
      }
    }

    return result >>> 0
  }

  private readVarintBig(): number {
    // For our use case, varints should fit in 32 bits (field numbers, sizes)
    // This is a fallback that just reads remaining bytes
    let result = 0
    let shift = 0
    while (this.offset < this.end) {
      const byte = this.data[this.offset++]
      result |= (byte & 0x7f) << shift
      if ((byte & 0x80) === 0) break
      shift += 7
    }
    return result
  }

  readTag(): { fieldNumber: number; wireType: number } {
    const tag = this.readVarint()
    return {
      fieldNumber: tag >> 3,
      wireType: tag & 0x07,
    }
  }

  readFixed32(): number {
    const val =
      this.data[this.offset] |
      (this.data[this.offset + 1] << 8) |
      (this.data[this.offset + 2] << 16) |
      (this.data[this.offset + 3] << 24)
    this.offset += 4
    return val >>> 0
  }

  readFixed32Signed(): number {
    const val =
      this.data[this.offset] |
      (this.data[this.offset + 1] << 8) |
      (this.data[this.offset + 2] << 16) |
      (this.data[this.offset + 3] << 24)
    this.offset += 4
    return val | 0
  }

  readFloat(): number {
    const buf = new ArrayBuffer(4)
    const view = new DataView(buf)
    view.setUint32(0, this.readFixed32(), true)
    return view.getFloat32(0, true)
  }

  readFixed64(): bigint {
    const low = this.readFixed32()
    const high = this.readFixed32()
    return (BigInt(high) << 32n) | BigInt(low)
  }

  readBytes(): Uint8Array {
    const length = this.readVarint()
    const bytes = this.data.subarray(this.offset, this.offset + length)
    this.offset += length
    return bytes
  }

  readString(): string {
    const bytes = this.readBytes()
    return new TextDecoder().decode(bytes)
  }

  /**
   * Read a length-delimited sub-message as a new ProtobufReader.
   */
  readMessage(): ProtobufReader {
    const length = this.readVarint()
    const subReader = new ProtobufReader(this.data, this.offset, length)
    this.offset += length
    return subReader
  }

  /**
   * Skip a field based on its wire type.
   */
  skipField(wireType: number): void {
    switch (wireType) {
      case WIRE_TYPE.VARINT:
        this.readVarint()
        break
      case WIRE_TYPE.FIXED64:
        this.offset += 8
        break
      case WIRE_TYPE.LENGTH_DELIMITED: {
        const len = this.readVarint()
        this.offset += len
        break
      }
      case WIRE_TYPE.FIXED32:
        this.offset += 4
        break
      default:
        throw new Error(`Unknown wire type: ${wireType}`)
    }
  }

  /**
   * Read all fields from this reader, returning a map of fieldNumber -> array of values.
   */
  readAllFields(): Map<number, ProtobufField[]> {
    const fields = new Map<number, ProtobufField[]>()

    while (!this.isAtEnd) {
      const { fieldNumber, wireType } = this.readTag()

      let value: number | bigint | string | Uint8Array | ProtobufReader
      switch (wireType) {
        case WIRE_TYPE.VARINT:
          value = this.readVarint()
          break
        case WIRE_TYPE.FIXED64:
          value = this.readFixed64()
          break
        case WIRE_TYPE.LENGTH_DELIMITED:
          value = this.readBytes()
          break
        case WIRE_TYPE.FIXED32:
          value = this.readFixed32()
          break
        default:
          this.skipField(wireType)
          continue
      }

      const field: ProtobufField = { fieldNumber, wireType, value }
      if (!fields.has(fieldNumber)) {
        fields.set(fieldNumber, [])
      }
      fields.get(fieldNumber)!.push(field)
    }

    return fields
  }
}
