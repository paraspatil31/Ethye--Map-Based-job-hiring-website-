import { Router, type Request, type Response } from "express";
import path from "node:path";
import fsp from "node:fs/promises";
import { LocalStorageService, getStorageService } from "../lib/storage.js";

const router = Router();

function parseMultipart(buffer: Buffer, boundary: string): { fields: Record<string, string>; file?: { filename: string; buffer: Buffer; contentType: string } } {
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const endBoundaryBuffer = Buffer.from(`--${boundary}--`);
  const fields: Record<string, string> = {};
  let file: { filename: string; buffer: Buffer; contentType: string } | undefined;

  let start = 0;
  while (start < buffer.length) {
    const boundaryIdx = buffer.indexOf(boundaryBuffer, start);
    if (boundaryIdx === -1) break;

    const nextBoundaryIdx = buffer.indexOf(boundaryBuffer, boundaryIdx + boundaryBuffer.length);
    if (nextBoundaryIdx === -1) break;

    const partBuffer = buffer.subarray(boundaryIdx + boundaryBuffer.length, nextBoundaryIdx);
    start = nextBoundaryIdx;

    // Separate headers from body (delimited by \r\n\r\n)
    const headerEnd = partBuffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) continue;

    const headersText = partBuffer.subarray(0, headerEnd).toString("utf8");
    // Strip trailing \r\n from body
    let bodyEnd = partBuffer.length;
    if (partBuffer[bodyEnd - 2] === 0x0d && partBuffer[bodyEnd - 1] === 0x0a) {
      bodyEnd -= 2;
    }
    const bodyBuffer = partBuffer.subarray(headerEnd + 4, bodyEnd);

    const nameMatch = headersText.match(/name="([^"]+)"/i);
    const filenameMatch = headersText.match(/filename="([^"]+)"/i);
    const contentTypeMatch = headersText.match(/Content-Type:\s*([^\r\n]+)/i);

    if (nameMatch) {
      const fieldName = nameMatch[1];
      if (filenameMatch) {
        file = {
          filename: filenameMatch[1],
          buffer: bodyBuffer,
          contentType: contentTypeMatch ? contentTypeMatch[1].trim() : "application/octet-stream",
        };
      } else {
        fields[fieldName] = bodyBuffer.toString("utf8").trim();
      }
    }
  }

  return { fields, file };
}

/* ── Local Upload Endpoint ── */
router.post("/upload", async (req: Request, res: Response): Promise<void> => {
  // Production guard: 404 in production
  if (process.env["NODE_ENV"] === "production") {
    res.status(404).json({ error: "Not Found" });
    return;
  }

  try {
    const storageService = getStorageService();
    if (!(storageService instanceof LocalStorageService)) {
      res.status(400).json({ error: "Local storage not active" });
      return;
    }

    // Read full raw request stream
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(chunk as Buffer);
    }
    const rawBuffer = Buffer.concat(chunks);

    const contentType = req.headers["content-type"] || "";
    let key = "";
    let maxBytes = 5 * 1024 * 1024;
    let expiresAt = "";
    let signature = "";
    let declaredContentType = "";
    let fileBuffer: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
      const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : "";
      if (!boundary) {
        res.status(400).json({ error: "Missing multipart boundary" });
        return;
      }

      const parsed = parseMultipart(rawBuffer, boundary);
      key = parsed.fields["key"] || "";
      maxBytes = parseInt(parsed.fields["maxBytes"] || "5242880", 10);
      expiresAt = parsed.fields["expiresAt"] || parsed.fields["expires"] || "";
      signature = parsed.fields["signature"] || parsed.fields["token"] || "";
      declaredContentType = parsed.fields["contentType"] || parsed.fields["Content-Type"] || "";
      fileBuffer = parsed.file?.buffer || null;
    } else {
      // Binary upload with query params or headers
      key = (req.query["key"] as string) || (req.headers["x-storage-key"] as string) || "";
      maxBytes = parseInt((req.query["maxBytes"] as string) || (req.headers["x-storage-max-bytes"] as string) || "5242880", 10);
      expiresAt = (req.query["expiresAt"] as string) || (req.query["expires"] as string) || (req.headers["x-storage-expires"] as string) || (req.headers["x-storage-expires-at"] as string) || "";
      signature = (req.query["signature"] as string) || (req.query["token"] as string) || (req.headers["x-storage-token"] as string) || (req.headers["x-storage-signature"] as string) || "";
      declaredContentType = (req.headers["x-storage-content-type"] as string) || contentType;
      fileBuffer = rawBuffer;
    }

    if (!key || !expiresAt || !signature || !fileBuffer) {
      res.status(400).json({ error: "Missing required upload parameters or file data" });
      return;
    }

    // Expiry check
    if (Date.now() > Number(expiresAt)) {
      res.status(403).json({ error: "Upload token expired" });
      return;
    }

    // Signature verification
    const valid = storageService.verifyToken(
      `${key}:${declaredContentType || "application/octet-stream"}:${maxBytes}:${expiresAt}`,
      signature
    );

    // Fallback signature check if contentType varied slightly
    const validFallback =
      valid ||
      storageService.verifyToken(`${key}:application/pdf:${maxBytes}:${expiresAt}`, signature) ||
      storageService.verifyToken(
        `${key}:application/vnd.openxmlformats-officedocument.wordprocessingml.document:${maxBytes}:${expiresAt}`,
        signature
      );

    if (!validFallback) {
      res.status(403).json({ error: "Invalid upload signature" });
      return;
    }

    // Size limit check
    if (fileBuffer.length > maxBytes) {
      res.status(413).json({ error: "File exceeds maximum permitted size (5 MB)" });
      return;
    }

    // Write file to local storage directory
    await storageService.writeBuffer(key, fileBuffer);

    res.status(201).json({ message: "Upload successful", key, size: fileBuffer.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to process upload" });
  }
});

/* ── Local Download Endpoint ── */
router.get("/download", async (req: Request, res: Response): Promise<void> => {
  // Production guard: 404 in production
  if (process.env["NODE_ENV"] === "production") {
    res.status(404).json({ error: "Not Found" });
    return;
  }

  try {
    const storageService = getStorageService();
    if (!(storageService instanceof LocalStorageService)) {
      res.status(400).json({ error: "Local storage not active" });
      return;
    }

    const key = req.query["key"] as string;
    const fileName = req.query["fileName"] as string;
    const expiresAt = req.query["expiresAt"] as string;
    const signature = req.query["signature"] as string;

    if (!key || !fileName || !expiresAt || !signature) {
      res.status(400).json({ error: "Missing required download parameters" });
      return;
    }

    // Expiry check
    if (Date.now() > Number(expiresAt)) {
      res.status(403).json({ error: "Download link expired" });
      return;
    }

    // Verify signature
    const valid = storageService.verifyToken(
      `download:${key}:${fileName}:${expiresAt}`,
      signature
    );
    if (!valid) {
      res.status(403).json({ error: "Invalid download signature" });
      return;
    }

    const head = await storageService.head(key);
    if (!head) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const safeFileName = path.basename(fileName).replace(/["\r\n\\]/g, "");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Length", head.size);

    const buffer = await storageService.readRange(key, 0, head.size - 1);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to download file" });
  }
});

export default router;
