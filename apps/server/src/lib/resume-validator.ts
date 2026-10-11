import path from "node:path";

export interface ValidationResult {
  valid: boolean;
  mimeType?: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  error?: string;
}

export interface ScanResult {
  clean: boolean;
  status: "clean" | "infected" | "error";
  error?: string;
}

/**
 * Sanitizes a client-provided filename to a safe display name
 */
export function sanitizeFileName(name: string, ext: "pdf" | "docx"): string {
  const base = path.basename(name).replace(/\.[^/.]+$/, "");
  const cleanBase = base
    .replace(/[^\w\s.-]/g, "")
    .trim()
    .slice(0, 60) || "Resume";
  return `${cleanBase}.${ext}`;
}

/**
 * Validates PDF magic bytes (%PDF-)
 */
export function validatePdf(buffer: Buffer): { valid: boolean; error?: string } {
  if (buffer.length < 5) {
    return { valid: false, error: "File is too small to be a valid PDF document." };
  }

  // Handle optional UTF-8 BOM
  let offset = 0;
  if (buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    offset = 3;
  }

  // Look for %PDF- (0x25, 0x50, 0x44, 0x46, 0x2D) within first 1024 bytes
  const header = buffer.subarray(offset, Math.min(buffer.length, offset + 1024));
  const pdfMagic = Buffer.from("%PDF-", "ascii");
  if (header.indexOf(pdfMagic) !== 0) {
    return { valid: false, error: "Invalid PDF document: missing %PDF- header." };
  }

  return { valid: true };
}

/**
 * Validates that a file is a valid DOCX archive containing word/document.xml
 */
export function validateDocx(buffer: Buffer): { valid: boolean; error?: string } {
  if (buffer.length < 30) {
    return { valid: false, error: "File is too small to be a valid DOCX document." };
  }

  // Check legacy .doc (OLE CFB header: D0 CF 11 E0)
  if (
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    return {
      valid: false,
      error: "Legacy .doc format is not supported due to security macros. Please save and upload as modern .docx or .pdf.",
    };
  }

  // Must start with PK\x03\x04 (0x50, 0x4B, 0x03, 0x04)
  if (
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    return { valid: false, error: "Invalid Word document: missing PK ZIP header." };
  }

  // Scan local file headers and central directory for word/document.xml
  let foundWordDoc = false;
  let offset = 0;
  const maxLen = buffer.length;

  while (offset + 30 <= maxLen) {
    const sig = buffer.readUInt32LE(offset);

    // Local file header: 0x04034b50
    if (sig === 0x04034b50) {
      if (offset + 30 > maxLen) break;
      const fileNameLen = buffer.readUInt16LE(offset + 26);
      const extraFieldLen = buffer.readUInt16LE(offset + 28);
      const compSize = buffer.readUInt32LE(offset + 18);

      const fnStart = offset + 30;
      if (fnStart + fileNameLen <= maxLen) {
        const fileName = buffer.subarray(fnStart, fnStart + fileNameLen).toString("utf8");
        if (fileName === "word/document.xml" || fileName === "word\\document.xml") {
          foundWordDoc = true;
          break;
        }
      }

      offset = fnStart + fileNameLen + extraFieldLen + compSize;
      continue;
    }

    // Central directory header: 0x02014b50
    if (sig === 0x02014b50) {
      if (offset + 46 > maxLen) break;
      const fileNameLen = buffer.readUInt16LE(offset + 28);
      const extraFieldLen = buffer.readUInt16LE(offset + 30);
      const commentLen = buffer.readUInt16LE(offset + 32);

      const fnStart = offset + 46;
      if (fnStart + fileNameLen <= maxLen) {
        const fileName = buffer.subarray(fnStart, fnStart + fileNameLen).toString("utf8");
        if (fileName === "word/document.xml" || fileName === "word\\document.xml") {
          foundWordDoc = true;
          break;
        }
      }

      offset = fnStart + fileNameLen + extraFieldLen + commentLen;
      continue;
    }

    // Advance 1 byte if not aligned or unknown tag
    offset++;
  }

  if (!foundWordDoc) {
    // Also perform quick binary substring search across buffer as a fallback for compressed central directories
    const target = Buffer.from("word/document.xml", "utf8");
    if (buffer.indexOf(target) !== -1) {
      foundWordDoc = true;
    }
  }

  if (!foundWordDoc) {
    return {
      valid: false,
      error: "Invalid DOCX document: archive does not contain word/document.xml entry.",
    };
  }

  return { valid: true };
}

/**
 * Validates buffer against declared format and returns normalized mimeType
 */
export function validateResumeBuffer(
  buffer: Buffer,
  declaredExt: string
): ValidationResult {
  const normExt = declaredExt.toLowerCase().replace(/^\./, "");

  if (buffer.length === 0) {
    return { valid: false, error: "File is empty." };
  }

  if (buffer.length > 5 * 1024 * 1024) {
    return { valid: false, error: "File exceeds 5 MB size limit." };
  }

  if (normExt === "pdf") {
    const res = validatePdf(buffer);
    if (!res.valid) return res;
    return { valid: true, mimeType: "application/pdf" };
  }

  if (normExt === "docx") {
    const res = validateDocx(buffer);
    if (!res.valid) return res;
    return {
      valid: true,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  return {
    valid: false,
    error: `Unsupported file format (.${normExt}). Only .pdf and .docx files are permitted.`,
  };
}

/**
 * Scans file buffer for malware and suspicious patterns
 */
export async function scanResume(buffer: Buffer): Promise<ScanResult> {
  // 1. External ClamAV scanner integration (if configured)
  const clamUrl = process.env["CLAMAV_URL"];
  if (clamUrl) {
    try {
      const res = await fetch(`${clamUrl}/scan`, {
        method: "POST",
        body: buffer,
        headers: { "Content-Type": "application/octet-stream" },
      });
      if (res.ok) {
        const data = (await res.json()) as { isInfected?: boolean; virusName?: string };
        if (data.isInfected) {
          return {
            clean: false,
            status: "infected",
            error: `Infected with: ${data.virusName || "malware"}`,
          };
        }
        return { clean: true, status: "clean" };
      }
    } catch {
      // ClamAV network error: fall back to heuristic scan
    }
  }

  // 2. Heuristic safety inspection
  // Check for executable MZ header (0x4D, 0x5A)
  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return {
      clean: false,
      status: "infected",
      error: "Executable PE header detected in document.",
    };
  }

  // Check for suspicious macro project in DOCX (vbaProject.bin)
  const vbaSignature = Buffer.from("vbaProject.bin", "utf8");
  if (buffer.indexOf(vbaSignature) !== -1) {
    return {
      clean: false,
      status: "infected",
      error: "Macro-enabled file (vbaProject.bin) detected. Macros are not permitted for security.",
    };
  }

  // Check for executable script blocks
  const scriptPattern = Buffer.from("<script", "utf8");
  if (buffer.indexOf(scriptPattern) !== -1) {
    return {
      clean: false,
      status: "infected",
      error: "Embedded script tag detected in document.",
    };
  }

  return { clean: true, status: "clean" };
}
