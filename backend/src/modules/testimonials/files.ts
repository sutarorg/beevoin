/** Upload checks by content (magic bytes), never by the client-declared MIME type. */
export type SniffedType = "image/png" | "image/jpeg" | "image/webp" | "application/pdf";
export function sniff(buf: Buffer): SniffedType | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  return null;
}
export const EXT: Record<SniffedType, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/pdf": "pdf" };
export interface UploadedFile { buffer: Buffer; size: number; originalname: string; mimetype: string }
export const safeName = (n: string) => n.normalize("NFC").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || "file";
