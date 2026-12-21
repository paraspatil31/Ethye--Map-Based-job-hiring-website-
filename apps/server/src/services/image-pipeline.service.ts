import sharp from "sharp";
import { AppError } from "../middlewares/error.middleware.js";

export interface ProcessedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: "image/webp";
  exifStripped: true;
}

/**
 * Validates image magic bytes (JPEG, PNG, WebP, AVIF/HEIF).
 */
export function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (!Buffer.isBuffer(buf) || buf.byteLength < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  // AVIF / HEIF: ....ftyp
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") return true;
  return false;
}

/**
 * BIZ-007: Validates, strips all EXIF/GPS/XMP metadata, resizes (max 1200px), and converts to WebP.
 */
export async function processBusinessImage(input: Buffer): Promise<ProcessedImageResult> {
  if (!Buffer.isBuffer(input) || input.byteLength === 0) {
    throw new AppError(400, "Image payload is required", "INVALID_IMAGE");
  }
  if (input.byteLength > 5 * 1024 * 1024) {
    throw new AppError(400, "Image exceeds 5 MB limit", "IMAGE_TOO_LARGE");
  }
  if (!hasValidImageMagicBytes(input)) {
    throw new AppError(400, "Unsupported or invalid image file", "INVALID_IMAGE");
  }

  try {
    // sharp strips EXIF, GPS, IPTC, and XMP metadata by default when withMetadata() is omitted
    const { data, info } = await sharp(input)
      .rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      width: info.width,
      height: info.height,
      sizeBytes: data.length,
      mimeType: "image/webp",
      exifStripped: true,
    };
  } catch {
    throw new AppError(400, "Could not process image file", "INVALID_IMAGE");
  }
}
