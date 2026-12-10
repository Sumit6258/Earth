export function buildGistemp(buf: Buffer): { years: number[]; nLat: number; nLon: number; cellDeg: number; frames: Uint8Array; global: { year: number; anomaly: number | null }[] };
