/**
 * Minimal CBOR decoder/encoder for WebAuthn attestation objects and COSE keys.
 * Supports integers, byte/text strings, arrays, maps, tags (unwrapped), and simple values.
 */

const MAX_DEPTH = 16;

/**
 * @param {Buffer} input
 * @returns {unknown}
 */
export function decodeCbor(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const state = { buf, offset: 0 };
  const value = readItem(state, 0);
  if (state.offset !== buf.length) {
    throw new Error("cbor_trailing_bytes");
  }
  return value;
}

/**
 * Decode the first CBOR item and return unused trailing bytes (COSE keys in authData).
 * @param {Buffer} input
 */
export function decodeCborFirst(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const state = { buf, offset: 0 };
  const value = readItem(state, 0);
  return { value, rest: buf.subarray(state.offset) };
}

/**
 * @param {unknown} value
 * @returns {Buffer}
 */
export function encodeCbor(value) {
  const chunks = [];
  writeItem(chunks, value);
  return Buffer.concat(chunks);
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} depth
 */
function readItem(state, depth) {
  if (depth > MAX_DEPTH) throw new Error("cbor_too_deep");
  if (state.offset >= state.buf.length) throw new Error("cbor_truncated");

  const initial = state.buf[state.offset++];
  const major = initial >> 5;
  const additional = initial & 0x1f;

  switch (major) {
    case 0:
      return readUint(state, additional);
    case 1: {
      const n = readUint(state, additional);
      return -1 - n;
    }
    case 2:
      return readBytes(state, additional);
    case 3:
      return readBytes(state, additional).toString("utf8");
    case 4: {
      const length = readLength(state, additional);
      const items = [];
      for (let i = 0; i < length; i += 1) items.push(readItem(state, depth + 1));
      return items;
    }
    case 5: {
      const length = readLength(state, additional);
      /** @type {Map<unknown, unknown>} */
      const map = new Map();
      for (let i = 0; i < length; i += 1) {
        const key = readItem(state, depth + 1);
        const val = readItem(state, depth + 1);
        map.set(normalizeMapKey(key), val);
      }
      return map;
    }
    case 6: {
      readUint(state, additional);
      return readItem(state, depth + 1);
    }
    case 7:
      return readSimple(state, additional);
    default:
      throw new Error("cbor_unsupported");
  }
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} additional
 */
function readUint(state, additional) {
  if (additional < 24) return additional;
  if (additional === 24) return readFixed(state, 1);
  if (additional === 25) return readFixed(state, 2);
  if (additional === 26) return readFixed(state, 4);
  if (additional === 27) {
    const high = readFixed(state, 4);
    const low = readFixed(state, 4);
    const value = high * 2 ** 32 + low;
    if (!Number.isSafeInteger(value)) throw new Error("cbor_uint_too_large");
    return value;
  }
  throw new Error("cbor_indefinite_unsupported");
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} additional
 */
function readLength(state, additional) {
  const length = readUint(state, additional);
  if (length > 1_000_000) throw new Error("cbor_length_too_large");
  return length;
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} size
 */
function readFixed(state, size) {
  if (state.offset + size > state.buf.length) throw new Error("cbor_truncated");
  let value = 0;
  for (let i = 0; i < size; i += 1) {
    value = value * 256 + state.buf[state.offset++];
  }
  return value;
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} additional
 */
function readBytes(state, additional) {
  const length = readLength(state, additional);
  if (state.offset + length > state.buf.length) throw new Error("cbor_truncated");
  const bytes = state.buf.subarray(state.offset, state.offset + length);
  state.offset += length;
  return Buffer.from(bytes);
}

/**
 * @param {{ buf: Buffer, offset: number }} state
 * @param {number} additional
 */
function readSimple(state, additional) {
  if (additional === 20) return false;
  if (additional === 21) return true;
  if (additional === 22) return null;
  if (additional === 23) return undefined;
  throw new Error("cbor_simple_unsupported");
}

/**
 * @param {unknown} key
 */
function normalizeMapKey(key) {
  if (typeof key === "number" || typeof key === "string") return key;
  if (Buffer.isBuffer(key)) return key.toString("hex");
  return String(key);
}

/**
 * @param {Buffer[]} chunks
 * @param {unknown} value
 */
function writeItem(chunks, value) {
  if (value === false) {
    chunks.push(Buffer.from([0xf4]));
    return;
  }
  if (value === true) {
    chunks.push(Buffer.from([0xf5]));
    return;
  }
  if (value == null) {
    chunks.push(Buffer.from([0xf6]));
    return;
  }
  if (typeof value === "number") {
    if (!Number.isInteger(value)) throw new Error("cbor_non_integer");
    if (value >= 0) writeTypeAndLength(chunks, 0, value);
    else writeTypeAndLength(chunks, 1, -1 - value);
    return;
  }
  if (typeof value === "string") {
    const bytes = Buffer.from(value, "utf8");
    writeTypeAndLength(chunks, 3, bytes.length);
    chunks.push(bytes);
    return;
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const bytes = Buffer.from(value);
    writeTypeAndLength(chunks, 2, bytes.length);
    chunks.push(bytes);
    return;
  }
  if (Array.isArray(value)) {
    writeTypeAndLength(chunks, 4, value.length);
    for (const item of value) writeItem(chunks, item);
    return;
  }
  if (value instanceof Map) {
    writeTypeAndLength(chunks, 5, value.size);
    for (const [key, val] of value.entries()) {
      writeItem(chunks, key);
      writeItem(chunks, val);
    }
    return;
  }
  throw new Error("cbor_encode_unsupported");
}

/**
 * @param {Buffer[]} chunks
 * @param {number} major
 * @param {number} length
 */
function writeTypeAndLength(chunks, major, length) {
  const mt = major << 5;
  if (length < 24) {
    chunks.push(Buffer.from([mt | length]));
    return;
  }
  if (length < 256) {
    chunks.push(Buffer.from([mt | 24, length]));
    return;
  }
  if (length < 65536) {
    const buf = Buffer.alloc(3);
    buf[0] = mt | 25;
    buf.writeUInt16BE(length, 1);
    chunks.push(buf);
    return;
  }
  const buf = Buffer.alloc(5);
  buf[0] = mt | 26;
  buf.writeUInt32BE(length, 1);
  chunks.push(buf);
}

/**
 * Read a COSE/CBOR map field by integer label.
 * @param {unknown} map
 * @param {number} label
 */
export function cborMapGet(map, label) {
  if (!(map instanceof Map)) return undefined;
  if (map.has(label)) return map.get(label);
  if (map.has(String(label))) return map.get(String(label));
  return undefined;
}
