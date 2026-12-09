// Stream/download quality settings and the playback quality indicator. The
// API doesn't say what it actually sends, so the delivered quality
// is derived from what we asked for: the server transcodes only when the requested
// format differs from the source's, or the source's bitrate exceeds maxBitRate.

export type Quality = "original" | "opus-192" | "opus-128" | "opus-96";

export const QUALITIES: readonly { value: Quality; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "opus-192", label: "Opus 192" },
  { value: "opus-128", label: "Opus 128" },
  { value: "opus-96", label: "Opus 96" },
];

export const isQuality = (v: unknown): v is Quality => QUALITIES.some((q) => q.value === v);

/** Parameters for the stream (and later download) request. */
export function requestParams(quality: Quality): { format: string; maxBitRate?: number } {
  if (quality === "original") return { format: "raw" };
  const [format, kbps] = quality.split("-") as [string, string];
  return { format, maxBitRate: Number(kbps) };
}

export interface SourceInfo {
  suffix?: string;
  /** kbps */
  bitRate?: number;
  /** OpenSubsonic */
  bitDepth?: number;
  /** OpenSubsonic, Hz */
  samplingRate?: number;
}

const LOSSLESS = new Set(["flac", "alac", "wav", "aif", "aiff", "ape", "wv", "dsf", "dff"]);

/** "FLAC 24/96", "FLAC 16/44.1", "MP3 320", "FLAC"; empty when nothing is known. */
export function describeSource(s: SourceInfo): string {
  const format = s.suffix?.toUpperCase() ?? "";
  const lossless = !!s.suffix && LOSSLESS.has(s.suffix.toLowerCase());
  let detail = "";
  if (lossless && s.bitDepth && s.samplingRate) {
    detail = `${s.bitDepth}/${Number((s.samplingRate / 1000).toFixed(1))}`;
  } else if (!lossless && s.bitRate) {
    detail = String(s.bitRate);
  }
  return [format, detail].filter(Boolean).join(" ");
}

/** Whether the server will transcode `source` for a request at `quality`. */
export function transcodes(source: SourceInfo, quality: Quality): boolean {
  const { format, maxBitRate } = requestParams(quality);
  if (format === "raw") return false;
  if (source.suffix?.toLowerCase() !== format) return true;
  return !!maxBitRate && (source.bitRate ?? 0) > maxBitRate;
}

/** The indicator: "FLAC 24/96", or "FLAC 16/44.1 → Opus 128" when transcoded. */
export function describePlayback(source: SourceInfo, quality: Quality): string {
  const from = describeSource(source);
  if (!transcodes(source, quality)) return from;
  const { format, maxBitRate } = requestParams(quality);
  const to = `${format[0]!.toUpperCase()}${format.slice(1)} ${maxBitRate}`;
  return from ? `${from} → ${to}` : to;
}
