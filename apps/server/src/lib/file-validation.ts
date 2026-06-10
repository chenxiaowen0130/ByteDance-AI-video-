/**
 * Magic bytes (file signatures) validation.
 *
 * MIME types from the client are trivially spoofable. This module reads the
 * first bytes of a buffer and compares them against known file signatures to
 * verify the actual format matches the claimed one.
 */

const MAGIC_BYTES: Record<string, number[][]> = {
  'image/png': [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  'image/jpeg': [[0xff, 0xd8, 0xff]],
  'image/gif': [[0x47, 0x49, 0x46, 0x38]], // GIF89a or GIF87a
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF....WEBP
  'image/bmp': [[0x42, 0x4d]],
  'image/svg+xml': [[0x3c]], // starts with <
  'video/mp4': [[0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70]], // ....ftyp
  'video/webm': [[0x1a, 0x45, 0xdf, 0xa3]],
  'video/quicktime': [[0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70]], // ...ftyp
  'audio/mpeg': [[0xff, 0xfb], [0xff, 0xf3], [0xff, 0xf2], [0x49, 0x44, 0x33]], // MP3 (with ID3)
  'audio/mp3': [[0xff, 0xfb], [0xff, 0xf3], [0xff, 0xf2], [0x49, 0x44, 0x33]],
  'audio/wav': [[0x52, 0x49, 0x46, 0x46]], // RIFF....WAVE
  'audio/ogg': [[0x4f, 0x67, 0x67, 0x53]], // OggS
};

function matchesSignature(buffer: Buffer, signature: number[]): boolean {
  if (buffer.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) return false;
  }
  return true;
}

export interface ValidationResult {
  valid: boolean;
  claimedType: string;
  detectedType?: string;
}

export function validateMagicBytes(buffer: Buffer, claimedMimeType: string): ValidationResult {
  const signatures = MAGIC_BYTES[claimedMimeType];

  // Unknown MIME type — allow with warning (not all types have documented magic bytes)
  if (!signatures) {
    return { valid: true, claimedType: claimedMimeType };
  }

  const matched = signatures.some((sig) => matchesSignature(buffer, sig));

  if (matched) {
    return { valid: true, claimedType: claimedMimeType, detectedType: claimedMimeType };
  }

  // Try to detect actual type
  let detectedType: string | undefined;
  for (const [mime, sigs] of Object.entries(MAGIC_BYTES)) {
    if (sigs.some((sig) => matchesSignature(buffer, sig))) {
      detectedType = mime;
      break;
    }
  }

  return { valid: false, claimedType: claimedMimeType, detectedType };
}
