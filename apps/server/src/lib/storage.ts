import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export interface IStorageService {
  createPresignedPost(p: {
    key: string;
    contentType: string;
    maxBytes: number;
    expiresInSeconds?: number;
  }): Promise<{ url: string; fields: Record<string, string> }>;

  createPresignedDownloadUrl(p: {
    key: string;
    downloadFileName: string;
    expiresInSeconds?: number;
  }): Promise<string>;

  head(key: string): Promise<{ size: number; contentType?: string } | null>;
  readRange(key: string, start: number, end: number): Promise<Buffer>;
  copy(srcKey: string, destKey: string): Promise<void>;
  delete(key: string): Promise<void>;
}

/* ─────────────────────────────────────────────────────────────
 * Local Storage Service (Dev & Test Only)
 * ───────────────────────────────────────────────────────────── */
export class LocalStorageService implements IStorageService {
  private baseDir: string;
  private secret: string;
  private baseUrl: string;

  constructor(options?: { baseDir?: string; secret?: string; baseUrl?: string }) {
    this.baseDir = options?.baseDir ?? path.resolve(process.cwd(), ".uploads");
    this.secret =
      options?.secret ??
      process.env["STORAGE_SECRET"] ??
      process.env["JWT_SECRET"] ??
      "local-storage-secret-dev-test";
    this.baseUrl =
      options?.baseUrl ??
      process.env["STORAGE_BASE_URL"] ??
      "";
  }

  private resolvePath(key: string): string {
    if (typeof key !== "string" || !key || key.includes("..")) {
      throw new Error("Path traversal attempted");
    }
    const sanitizedKey = key.replace(/^\/+/, "");
    const resolved = path.resolve(this.baseDir, sanitizedKey);
    if (!resolved.startsWith(path.resolve(this.baseDir))) {
      throw new Error("Path traversal attempted");
    }
    return resolved;
  }

  signToken(data: string): string {
    return crypto.createHmac("sha256", this.secret).update(data).digest("hex");
  }

  verifyToken(data: string, token: string): boolean {
    if (typeof data !== "string" || typeof token !== "string") return false;
    const expected = this.signToken(data);
    if (token.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  }

  async createPresignedPost(p: {
    key: string;
    contentType: string;
    maxBytes: number;
    expiresInSeconds?: number;
  }): Promise<{ url: string; fields: Record<string, string> }> {
    const expiresIn = p.expiresInSeconds ?? 900;
    const expiresAt = Date.now() + expiresIn * 1000;
    const signature = this.signToken(`${p.key}:${p.contentType}:${p.maxBytes}:${expiresAt}`);

    return {
      url: `${this.baseUrl}/api/storage/upload`,
      fields: {
        key: p.key,
        contentType: p.contentType,
        maxBytes: String(p.maxBytes),
        expiresAt: String(expiresAt),
        signature,
      },
    };
  }

  async createPresignedDownloadUrl(p: {
    key: string;
    downloadFileName: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const expiresIn = p.expiresInSeconds ?? 900;
    const expiresAt = Date.now() + expiresIn * 1000;
    const signature = this.signToken(`download:${p.key}:${p.downloadFileName}:${expiresAt}`);

    const params = new URLSearchParams({
      key: p.key,
      fileName: p.downloadFileName,
      expiresAt: String(expiresAt),
      signature,
    });

    return `${this.baseUrl}/api/storage/download?${params.toString()}`;
  }

  async head(key: string): Promise<{ size: number; contentType?: string } | null> {
    try {
      const filePath = this.resolvePath(key);
      const stat = await fsp.stat(filePath);
      const ext = path.extname(key).toLowerCase();
      const contentType =
        ext === ".pdf"
          ? "application/pdf"
          : ext === ".docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/octet-stream";
      return { size: stat.size, contentType };
    } catch (err: any) {
      if (err.code === "ENOENT") return null;
      throw err;
    }
  }

  async readRange(key: string, start: number, end: number): Promise<Buffer> {
    const filePath = this.resolvePath(key);
    const fd = await fsp.open(filePath, "r");
    try {
      const length = end - start + 1;
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await fd.read(buffer, 0, length, start);
      return buffer.subarray(0, bytesRead);
    } finally {
      await fd.close();
    }
  }

  async copy(srcKey: string, destKey: string): Promise<void> {
    const srcPath = this.resolvePath(srcKey);
    const destPath = this.resolvePath(destKey);
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
    await fsp.copyFile(srcPath, destPath);
  }

  async delete(key: string): Promise<void> {
    try {
      const filePath = this.resolvePath(key);
      await fsp.unlink(filePath);
    } catch (err: any) {
      if (err.code !== "ENOENT") throw err;
    }
  }

  async writeBuffer(key: string, buffer: Buffer): Promise<void> {
    const filePath = this.resolvePath(key);
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(filePath, buffer);
  }
}

/* ─────────────────────────────────────────────────────────────
 * S3 Storage Service (AWS S3 / Cloudflare R2 / MinIO)
 * ───────────────────────────────────────────────────────────── */
export class S3StorageService implements IStorageService {
  private bucket: string;
  private region: string;
  private endpoint?: string;
  private accessKeyId: string;
  private secretAccessKey: string;

  constructor(options?: {
    bucket?: string;
    region?: string;
    endpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
  }) {
    this.bucket = options?.bucket ?? process.env["S3_BUCKET"] ?? "";
    this.region = options?.region ?? process.env["S3_REGION"] ?? "ap-south-1";
    this.endpoint = options?.endpoint ?? process.env["S3_ENDPOINT"];
    this.accessKeyId = options?.accessKeyId ?? process.env["AWS_ACCESS_KEY_ID"] ?? "";
    this.secretAccessKey = options?.secretAccessKey ?? process.env["AWS_SECRET_ACCESS_KEY"] ?? "";

    if (!this.bucket) {
      throw new Error("S3_BUCKET is required for S3StorageService");
    }
  }

  private getBaseUrl(): string {
    if (this.endpoint) {
      return `${this.endpoint.replace(/\/+$/, "")}/${this.bucket}`;
    }
    return `https://${this.bucket}.s3.${this.region}.amazonaws.com`;
  }

  private hmacSha256(key: Buffer | string, data: string): Buffer {
    return crypto.createHmac("sha256", key).update(data, "utf8").digest();
  }

  private getSigningKey(dateStr: string): Buffer {
    const kDate = this.hmacSha256(`AWS4${this.secretAccessKey}`, dateStr);
    const kRegion = this.hmacSha256(kDate, this.region);
    const kService = this.hmacSha256(kRegion, "s3");
    return this.hmacSha256(kService, "aws4_request");
  }

  async createPresignedPost(p: {
    key: string;
    contentType: string;
    maxBytes: number;
    expiresInSeconds?: number;
  }): Promise<{ url: string; fields: Record<string, string> }> {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const credential = `${this.accessKeyId}/${dateStr}/${this.region}/s3/aws4_request`;

    const expiresIn = p.expiresInSeconds ?? 900;
    const expiration = new Date(Date.now() + expiresIn * 1000).toISOString();

    const policy = {
      expiration,
      conditions: [
        { bucket: this.bucket },
        { key: p.key },
        { "Content-Type": p.contentType },
        ["content-length-range", 0, p.maxBytes],
        { "x-amz-credential": credential },
        { "x-amz-algorithm": "AWS4-HMAC-SHA256" },
        { "x-amz-date": amzDate },
      ],
    };

    const policyBase64 = Buffer.from(JSON.stringify(policy)).toString("base64");
    const signingKey = this.getSigningKey(dateStr);
    const signature = crypto
      .createHmac("sha256", signingKey)
      .update(policyBase64, "utf8")
      .digest("hex");

    return {
      url: this.getBaseUrl(),
      fields: {
        key: p.key,
        "Content-Type": p.contentType,
        policy: policyBase64,
        "x-amz-algorithm": "AWS4-HMAC-SHA256",
        "x-amz-credential": credential,
        "x-amz-date": amzDate,
        "x-amz-signature": signature,
      },
    };
  }

  async createPresignedDownloadUrl(p: {
    key: string;
    downloadFileName: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const credential = `${this.accessKeyId}/${dateStr}/${this.region}/s3/aws4_request`;
    const expiresIn = String(p.expiresInSeconds ?? 900);

    const safeName = encodeURIComponent(p.downloadFileName);
    const disposition = `attachment; filename="${safeName}"`;

    const queryParams: Record<string, string> = {
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": credential,
      "X-Amz-Date": amzDate,
      "X-Amz-Expires": expiresIn,
      "X-Amz-SignedHeaders": "host",
      "response-content-disposition": disposition,
      "response-content-type": "application/octet-stream",
    };

    const host = new URL(this.getBaseUrl()).host;
    const sortedKeys = Object.keys(queryParams).sort();
    const canonicalQuery = sortedKeys
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
      .join("&");

    const canonicalUri = `/${p.key.split("/").map(encodeURIComponent).join("/")}`;
    const canonicalHeaders = `host:${host}\n`;
    const canonicalRequest = [
      "GET",
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      "host",
      "UNSIGNED-PAYLOAD",
    ].join("\n");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      `${dateStr}/${this.region}/s3/aws4_request`,
      crypto.createHash("sha256").update(canonicalRequest, "utf8").digest("hex"),
    ].join("\n");

    const signingKey = this.getSigningKey(dateStr);
    const signature = crypto
      .createHmac("sha256", signingKey)
      .update(stringToSign, "utf8")
      .digest("hex");

    return `${this.getBaseUrl()}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  async head(key: string): Promise<{ size: number; contentType?: string } | null> {
    try {
      const url = `${this.getBaseUrl()}/${key.split("/").map(encodeURIComponent).join("/")}`;
      const res = await fetch(url, { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`S3 HEAD failed: ${res.statusText}`);
      const size = parseInt(res.headers.get("content-length") || "0", 10);
      const contentType = res.headers.get("content-type") || undefined;
      return { size, contentType };
    } catch {
      return null;
    }
  }

  async readRange(key: string, start: number, end: number): Promise<Buffer> {
    const url = `${this.getBaseUrl()}/${key.split("/").map(encodeURIComponent).join("/")}`;
    const res = await fetch(url, {
      headers: { Range: `bytes=${start}-${end}` },
    });
    if (!res.ok) throw new Error(`S3 readRange failed: ${res.statusText}`);
    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  async copy(srcKey: string, destKey: string): Promise<void> {
    const url = `${this.getBaseUrl()}/${destKey.split("/").map(encodeURIComponent).join("/")}`;
    const copySource = `/${this.bucket}/${srcKey.split("/").map(encodeURIComponent).join("/")}`;
    const res = await fetch(url, {
      method: "PUT",
      headers: { "x-amz-copy-source": copySource },
    });
    if (!res.ok) throw new Error(`S3 copy failed: ${res.statusText}`);
  }

  async delete(key: string): Promise<void> {
    const url = `${this.getBaseUrl()}/${key.split("/").map(encodeURIComponent).join("/")}`;
    await fetch(url, { method: "DELETE" });
  }
}

/* ─────────────────────────────────────────────────────────────
 * Factory & Active Instance
 * ───────────────────────────────────────────────────────────── */
let activeStorageService: IStorageService | null = null;

export function getStorageService(): IStorageService {
  if (activeStorageService) return activeStorageService;

  if (process.env["NODE_ENV"] === "production") {
    if (!process.env["S3_BUCKET"]) {
      throw new Error(
        "Production environment error: S3_BUCKET configuration is required for résumé storage. Startup aborted."
      );
    }
    activeStorageService = new S3StorageService();
  } else {
    activeStorageService = new LocalStorageService();
  }

  return activeStorageService;
}

export function setStorageService(service: IStorageService): void {
  activeStorageService = service;
}
