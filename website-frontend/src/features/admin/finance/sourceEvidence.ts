export const MAX_SOURCE_EVIDENCE_BYTES = 65_536;

export type SourceEvidenceMap = Record<string, string>;

export function parseSourceEvidenceJson(raw: string): SourceEvidenceMap | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const entries = Object.entries(parsed as Record<string, unknown>);
    if (entries.length === 0) return null;
    const result: SourceEvidenceMap = {};
    for (const [key, value] of entries) {
      if (typeof value !== "string") return null;
      result[key] = value;
    }
    return result;
  } catch {
    return null;
  }
}

export async function readSourceEvidenceFile(file: File): Promise<SourceEvidenceMap | null> {
  if (file.size > MAX_SOURCE_EVIDENCE_BYTES) return null;
  const text = await file.text();
  return parseSourceEvidenceJson(text);
}
