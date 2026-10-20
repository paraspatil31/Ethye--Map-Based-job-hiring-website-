import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  validateResumeBuffer,
  scanResume,
  sanitizeFileName,
  validatePdf,
  validateDocx,
} from "../lib/resume-validator.js";
import { LocalStorageService } from "../lib/storage.js";

describe("SEC-006 Workstream 3: File Upload Hardening & Magic-Byte Validation", () => {
  describe("1. Magic-Byte and Type Validation", () => {
    it("rejects empty files with 'File is empty' error", () => {
      const empty = Buffer.alloc(0);
      const res = validateResumeBuffer(empty, "pdf");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /empty/i);
    });

    it("rejects files exceeding 5 MB limit", () => {
      const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 1);
      const res = validateResumeBuffer(bigBuffer, "pdf");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /5 MB/i);
    });

    it("accepts authentic PDF documents starting with %PDF- header", () => {
      const validPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
      const res = validateResumeBuffer(validPdf, "pdf");
      assert.equal(res.valid, true);
      assert.equal(res.mimeType, "application/pdf");
    });

    it("rejects spoofed PDF: executable PE file renamed to .pdf", () => {
      // MZ header
      const fakePdf = Buffer.concat([Buffer.from("MZ\x90\x00\x03\x00"), Buffer.alloc(100)]);
      const res = validateResumeBuffer(fakePdf, "pdf");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /Invalid PDF/i);
    });

    it("rejects spoofed DOCX: plain text file with PK header missing word/document.xml", () => {
      // Standard zip without word/document.xml
      const zipHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
      const fakeDocx = Buffer.concat([zipHeader, Buffer.alloc(50), Buffer.from("some/random/file.txt")]);
      const res = validateResumeBuffer(fakeDocx, "docx");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /word\/document\.xml/i);
    });

    it("rejects legacy .doc OLE binary format", () => {
      // OLE CFB header D0 CF 11 E0 padded to > 30 bytes
      const legacyDoc = Buffer.concat([
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        Buffer.alloc(40),
      ]);
      const res = validateResumeBuffer(legacyDoc, "docx");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /Legacy \.doc format is not supported/i);
    });
  });

  describe("2. Malware & Heuristic Inspection (scanResume)", () => {
    it("detects and flags executable headers (MZ)", async () => {
      const exeBuffer = Buffer.concat([Buffer.from("MZ\x90\x00"), Buffer.alloc(100)]);
      const scan = await scanResume(exeBuffer);
      assert.equal(scan.clean, false);
      assert.match(scan.error || "", /Executable PE header/i);
    });

    it("detects and flags macro-enabled documents (vbaProject.bin)", async () => {
      const macroDoc = Buffer.concat([
        Buffer.from("%PDF-1.4\n"),
        Buffer.from("vbaProject.bin embedded payload"),
      ]);
      const scan = await scanResume(macroDoc);
      assert.equal(scan.clean, false);
      assert.match(scan.error || "", /Macro-enabled/i);
    });

    it("detects and flags embedded script tags (<script)", async () => {
      const scriptDoc = Buffer.concat([
        Buffer.from("%PDF-1.4\n"),
        Buffer.from("<script>alert('xss')</script>"),
      ]);
      const scan = await scanResume(scriptDoc);
      assert.equal(scan.clean, false);
      assert.match(scan.error || "", /script tag/i);
    });
  });

  describe("3. Path Traversal & Filename Sanitization", () => {
    it("strips directory traversal sequences from client filenames", () => {
      const maliciousName = "../../../../../etc/passwd";
      const sanitized = sanitizeFileName(maliciousName, "pdf");
      assert.equal(sanitized.includes("/"), false);
      assert.equal(sanitized.includes("\\"), false);
      assert.equal(sanitized.includes(".."), false);
      assert.equal(path.extname(sanitized), ".pdf");
    });

    it("strips shell metacharacters and control characters", () => {
      const maliciousName = "my_resume; rm -rf /; `whoami`.pdf";
      const sanitized = sanitizeFileName(maliciousName, "pdf");
      assert.equal(sanitized.includes(";"), false);
      assert.equal(sanitized.includes("`"), false);
      assert.equal(sanitized.includes("/"), false);
    });

    it("LocalStorageService throws error when path traversal is attempted in storage key", () => {
      const storage = new LocalStorageService();
      // Test internal resolvePath via prototype or method
      assert.throws(() => {
        (storage as any).resolvePath("../../../sensitive-file.txt");
      }, /Path traversal/);
    });
  });
});
