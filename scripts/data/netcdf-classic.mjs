// Minimal, dependency-free reader for netCDF classic (CDF-1) and 64-bit-offset (CDF-2) files: enough for gridded climate data.
// Big-endian. Not for NetCDF-4/HDF5 (those start with a different signature and are rejected with a clear message).
const T = { BYTE: 1, CHAR: 2, SHORT: 3, INT: 4, FLOAT: 5, DOUBLE: 6 };
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4, 6: 8 };
const pad4 = (n) => (n + 3) & ~3;

export function readClassic(buf) {
  if (buf.length < 8 || buf.toString('latin1', 0, 3) !== 'CDF') throw new Error('not a netCDF classic file (NetCDF-4/HDF5 files are not supported by this reader)');
  const version = buf[3];
  if (version !== 1 && version !== 2) throw new Error(`unsupported netCDF version byte ${version}`);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 4;
  const u32 = () => { const v = dv.getUint32(p); p += 4; return v; };
  const u64 = () => { const v = Number(dv.getBigUint64(p)); p += 8; return v; };
  const str = () => { const n = u32(); const s = buf.toString('latin1', p, p + n); p += pad4(n); return s; };
  const values = (type, n, at) => {
    if (type === T.CHAR) return buf.toString('latin1', at, at + n).replace(/\0+$/, '');
    const out = [];
    for (let i = 0; i < n; i++) {
      const o = at + i * SIZE[type];
      out.push(type === T.BYTE ? dv.getInt8(o) : type === T.SHORT ? dv.getInt16(o) : type === T.INT ? dv.getInt32(o) : type === T.FLOAT ? dv.getFloat32(o) : dv.getFloat64(o));
    }
    return out.length === 1 ? out[0] : out;
  };
  const attrs = () => {
    const out = {}, tag = u32(), n = u32();
    if (tag === 0) return out;
    if (tag !== 12) throw new Error('corrupt attribute list');
    for (let i = 0; i < n; i++) { const name = str(), type = u32(), nel = u32(); out[name] = values(type, nel, p); p += pad4(nel * SIZE[type]); }
    return out;
  };

  let numrecs = u32();
  const dims = [];
  let tag = u32(), n = u32();
  if (tag === 10) for (let i = 0; i < n; i++) dims.push({ name: str(), len: u32() });
  else if (tag !== 0) throw new Error('corrupt dimension list');
  const gatts = attrs();
  const vars = {};
  tag = u32(); n = u32();
  if (tag === 11) {
    for (let i = 0; i < n; i++) {
      const name = str(), nd = u32(), dimids = [];
      for (let d = 0; d < nd; d++) dimids.push(u32());
      const vatts = attrs(), type = u32(), vsize = u32(), begin = version === 1 ? u32() : u64();
      vars[name] = { name, dimids, attrs: vatts, type, vsize, begin, record: nd > 0 && dims[dimids[0]].len === 0 };
    }
  } else if (tag !== 0) throw new Error('corrupt variable list');
  const recVars = Object.values(vars).filter((v) => v.record);
  const recsize = recVars.reduce((s, v) => s + v.vsize, 0);
  if (numrecs === 0xffffffff && recVars.length) numrecs = Math.floor((buf.length - Math.min(...recVars.map((v) => v.begin))) / recsize);

  const read = (name) => {
    const v = vars[name];
    if (!v) throw new Error(`variable "${name}" not found (have: ${Object.keys(vars).join(', ')})`);
    const shape = v.dimids.map((id) => dims[id].len);
    const per = shape.slice(v.record ? 1 : 0).reduce((a, b) => a * b, 1), recs = v.record ? numrecs : 1, total = per * recs;
    const Arr = { [T.BYTE]: Int8Array, [T.SHORT]: Int16Array, [T.INT]: Int32Array, [T.FLOAT]: Float32Array, [T.DOUBLE]: Float64Array }[v.type];
    if (!Arr) throw new Error(`unsupported type ${v.type} for "${name}"`);
    const out = new Arr(total), w = SIZE[v.type];
    for (let r = 0; r < recs; r++) {
      const base = v.begin + (v.record ? r * recsize : 0);
      for (let i = 0; i < per; i++) {
        const o = base + i * w;
        out[r * per + i] = v.type === T.BYTE ? dv.getInt8(o) : v.type === T.SHORT ? dv.getInt16(o) : v.type === T.INT ? dv.getInt32(o) : v.type === T.FLOAT ? dv.getFloat32(o) : dv.getFloat64(o);
      }
    }
    return out;
  };
  return { version, dims, gatts, vars, numrecs, read, attr: (name, key) => vars[name]?.attrs[key] };
}
