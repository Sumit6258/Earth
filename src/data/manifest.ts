/** The slice of public/data/manifest.json the data panels need. */
export interface ManifestLike { datasets?: { id: string }[]; unavailable?: Record<string, string> }
