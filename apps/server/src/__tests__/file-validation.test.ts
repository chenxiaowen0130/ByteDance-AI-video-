import { describe, it, expect } from 'vitest';
import { validateMagicBytes } from '../lib/file-validation';

describe('validateMagicBytes', () => {
  it('validates a real PNG file signature', () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const result = validateMagicBytes(pngHeader, 'image/png');
    expect(result.valid).toBe(true);
  });

  it('validates a real JPEG file signature', () => {
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const result = validateMagicBytes(jpegHeader, 'image/jpeg');
    expect(result.valid).toBe(true);
  });

  it('rejects a file with wrong magic bytes', () => {
    const exeHeader = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // MZ (DOS executable)
    const result = validateMagicBytes(exeHeader, 'image/png');
    expect(result.valid).toBe(false);
    expect(result.detectedType).toBeUndefined();
  });

  it('passes unknown MIME types through', () => {
    const data = Buffer.from([0x00, 0x01, 0x02, 0x03]);
    const result = validateMagicBytes(data, 'application/octet-stream');
    expect(result.valid).toBe(true);
  });

  it('validates GIF89a signature', () => {
    const gifHeader = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    const result = validateMagicBytes(gifHeader, 'image/gif');
    expect(result.valid).toBe(true);
  });
});
