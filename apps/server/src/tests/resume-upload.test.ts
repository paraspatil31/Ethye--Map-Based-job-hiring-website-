import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import mongoose from "mongoose";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel } from "../models/user.model.js";
import { JobModel } from "../models/job.model.js";
import { ApplicationModel } from "../models/application.model.js";
import { SeekerProfileModel } from "../models/seeker-profile.model.js";
import { ResumeAuditModel } from "../models/resume-audit.model.js";
import { validateResumeBuffer, scanResume, sanitizeFileName } from "../lib/resume-validator.js";

describe("SEEK-004: Résumé Upload with Per-Job Policy", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    process.env["JWT_SECRET"] = "test-jwt-secret-key-32chars-minimum!";
    await connectDB();
    await new Promise<void>((resolve) => {
      server = createServer(app);
      server.listen(0, () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://127.0.0.1:${address.port}/api`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  describe("Unit: Format Validation & Magic Bytes", () => {
    it("accepts valid PDF magic bytes (%PDF-)", () => {
      const pdfBuffer = Buffer.from("%PDF-1.4 header and content of resume");
      const res = validateResumeBuffer(pdfBuffer, "pdf");
      assert.equal(res.valid, true);
      assert.equal(res.mimeType, "application/pdf");
    });

    it("rejects corrupted/renamed PDF", () => {
      const fakePdf = Buffer.from("NOT_A_PDF_CONTENT");
      const res = validateResumeBuffer(fakePdf, "pdf");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /PDF/);
    });

    it("rejects legacy .doc file", () => {
      const legacyDoc = Buffer.from("\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1");
      const res = validateResumeBuffer(legacyDoc, "doc");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /Unsupported file format/);
    });

    it("accepts valid DOCX containing word/document.xml", () => {
      // Create minimal buffer mimicking zip entry with word/document.xml
      const pkHeader = Buffer.from("PK\x03\x04");
      const zipContent = Buffer.from("word/document.xml with valid text");
      const docxBuffer = Buffer.concat([pkHeader, zipContent]);
      const res = validateResumeBuffer(docxBuffer, "docx");
      assert.equal(res.valid, true);
      assert.equal(res.mimeType, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    });

    it("rejects file exceeding 5 MB", () => {
      const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
      oversized.write("%PDF-", 0);
      const res = validateResumeBuffer(oversized, "pdf");
      assert.equal(res.valid, false);
      assert.match(res.error || "", /5 MB/);
    });

    it("sanitizes filename correctly", () => {
      const safe = sanitizeFileName("../../malicious name @#$%.pdf", "pdf");
      assert.equal(safe.endsWith(".pdf"), true);
      assert.ok(!safe.includes("/"));
      assert.ok(!safe.includes(".."));
    });
  });

  describe("Integration: End-to-end Résumé Upload, Policy Enforcement, and Privacy", () => {
    let seekerToken: string;
    let seekerId: string;
    let recruiterToken: string;
    let recruiterId: string;
    let otherRecruiterToken: string;
    let requiredJobId: string;
    let optionalJobId: string;
    let noneJobId: string;

    it("registers seeker and recruiters", async () => {
      const emailSuffix = Date.now();
      // Register seeker
      const sRes = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Resume Seeker",
          email: `seeker.resume.${emailSuffix}@test.local`,
          password: "Password123!",
          role: "seeker",
          location: "Mumbai, Maharashtra",
        }),
      });
      const sData = (await sRes.json()) as any;
      assert.equal(sRes.status, 201);
      seekerToken = sData.token;
      seekerId = sData.user.id;
      await UserModel.updateOne({ _id: seekerId }, { emailVerified: true });

      // Register recruiter 1
      const rRes = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Primary Recruiter",
          email: `recruiter.resume.${emailSuffix}@test.local`,
          password: "Password123!",
          role: "recruiter",
          companyName: "Acme Corp",
          location: "Mumbai, Maharashtra",
        }),
      });
      const rData = (await rRes.json()) as any;
      assert.equal(rRes.status, 201);
      recruiterToken = rData.token;
      recruiterId = rData.user.id;
      await UserModel.updateOne(
        { _id: recruiterId },
        {
          emailVerified: true,
          status: "active",
          employerProfile: {
            businessName: "Acme Corp",
            contactPhone: "+91 98765 43210",
            description: "Leading technology firm in Mumbai",
            address: "Mumbai, Maharashtra",
            location: { type: "Point", coordinates: [72.8777, 19.076] },
          },
        }
      );

      // Register recruiter 2 (unauthorized third-party)
      const r2Res = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Other Recruiter",
          email: `other.recruiter.${emailSuffix}@test.local`,
          password: "Password123!",
          role: "recruiter",
          companyName: "Rival Corp",
          location: "Mumbai, Maharashtra",
        }),
      });
      const r2Data = (await r2Res.json()) as any;
      assert.equal(r2Res.status, 201);
      otherRecruiterToken = r2Data.token;
      await UserModel.updateOne(
        { _id: r2Data.user.id },
        {
          emailVerified: true,
          status: "active",
          employerProfile: {
            businessName: "Rival Corp",
            contactPhone: "+91 98765 43211",
            description: "Competitor company in Mumbai",
            address: "Mumbai, Maharashtra",
            location: { type: "Point", coordinates: [72.8777, 19.076] },
          },
        }
      );
    });

    it("recruiter creates jobs with different resume policies: required, optional, none", async () => {
      // 1. Required job
      const resReq = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          title: "Senior Engineer (Resume Required)",
          description: "Must provide a resume.",
          company: "Acme Corp",
          location: "Mumbai",
          category: "Technology",
          type: "full-time",
          resumePolicy: "required",
          coordinates: { lat: 19.076, lng: 72.8777 },
        }),
      });
      const dataReq = (await resReq.json()) as any;
      assert.equal(resReq.status, 201);
      const jobReq = dataReq.job || dataReq;
      assert.equal(jobReq.resumePolicy, "required");
      requiredJobId = String(jobReq._id || jobReq.id);

      // 2. Optional job
      const resOpt = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          title: "Store Associate (Resume Optional)",
          description: "Resume optional.",
          company: "Acme Corp",
          location: "Mumbai",
          category: "Retail",
          type: "part-time",
          resumePolicy: "optional",
          coordinates: { lat: 19.076, lng: 72.8777 },
        }),
      });
      const dataOpt = (await resOpt.json()) as any;
      assert.equal(resOpt.status, 201);
      const jobOpt = dataOpt.job || dataOpt;
      assert.equal(jobOpt.resumePolicy, "optional");
      optionalJobId = String(jobOpt._id || jobOpt.id);

      // 3. None job (default)
      const resNone = await fetch(`${baseUrl}/jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${recruiterToken}`,
        },
        body: JSON.stringify({
          title: "Delivery Driver (No Resume)",
          description: "No resume needed.",
          company: "Acme Corp",
          location: "Mumbai",
          category: "Logistics",
          type: "contract",
          coordinates: { lat: 19.076, lng: 72.8777 },
        }),
      });
      const dataNone = (await resNone.json()) as any;
      assert.equal(resNone.status, 201);
      const jobNone = dataNone.job || dataNone;
      assert.equal(jobNone.resumePolicy, "none");
      noneJobId = String(jobNone._id || jobNone.id);
    });

    it("prevents applying to required job when seeker has no resume", async () => {
      const res = await fetch(`${baseUrl}/jobs/${requiredJobId}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          note: "Applying without resume",
          includeResume: true,
        }),
      });
      const data = await res.json() as any;
      assert.equal(res.status, 400);
      assert.equal(data.error?.code, "RESUME_REQUIRED");
    });

    it("seeker uploads, validates, and confirms a resume to profile", async () => {
      // 1. Get presigned upload URL
      const upRes = await fetch(`${baseUrl}/me/seeker-profile/resume/upload-url`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          fileName: "alice_resume.pdf",
          fileSizeBytes: 2048,
          mimeType: "application/pdf",
        }),
      });
      const upData = await upRes.json() as any;
      assert.equal(upRes.status, 200);
      assert.ok(upData.uploadUrl);
      assert.ok(upData.key);
      assert.ok(upData.fields);

      // 2. Perform direct storage upload
      const uploadTargetUrl = upData.uploadUrl.startsWith("http")
        ? upData.uploadUrl
        : `${baseUrl.replace(/\/api$/, "")}${upData.uploadUrl}`;
      const dummyPdfContent = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");
      const directUploadRes = await fetch(uploadTargetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "x-storage-key": upData.fields.key,
          "x-storage-token": upData.fields.signature,
          "x-storage-expires": upData.fields.expiresAt,
          "x-storage-content-type": "application/pdf",
        },
        body: dummyPdfContent,
      });
      assert.equal(directUploadRes.status, 201);

      // 3. Confirm resume
      const confRes = await fetch(`${baseUrl}/me/seeker-profile/resume/confirm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          key: upData.key,
          fileName: "alice_resume.pdf",
        }),
      });
      const confData = await confRes.json() as any;
      assert.equal(confRes.status, 200);
      assert.ok(confData.profile.resume);
      assert.equal(confData.profile.resume.fileName, "alice_resume.pdf");
      // CRITICAL: Ensure internal fileKey is never exposed
      assert.equal(confData.profile.resume.fileKey, undefined);

      // Verify audit log
      const audit = await ResumeAuditModel.findOne({ actorId: seekerId, action: "upload" });
      assert.ok(audit);
    });

    it("seeker can obtain signed download URL for own resume", async () => {
      const res = await fetch(`${baseUrl}/me/seeker-profile/resume/download-url`, {
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      const data = await res.json() as any;
      assert.equal(res.status, 200);
      assert.ok(data.downloadUrl);
      assert.equal(data.fileName, "alice_resume.pdf");
    });

    let appliedApplicationId: string;

    it("seeker applies to required job with resume attached", async () => {
      const res = await fetch(`${baseUrl}/jobs/${requiredJobId}/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          note: "Here is my application with resume attached.",
          includeResume: true,
        }),
      });
      const data = await res.json() as any;
      assert.equal(res.status, 201);
      appliedApplicationId = data.application._id || data.application.id;

      // Verify application was snapshotted
      const appDoc = await ApplicationModel.findById(appliedApplicationId);
      assert.ok(appDoc?.resumeAttachment?.fileKey);
      assert.ok(appDoc.resumeAttachment.fileKey.startsWith("applications/"));
    });

    it("recruiter views applicants list: hasResume is true and no fileKey exposed", async () => {
      const res = await fetch(`${baseUrl}/jobs/${requiredJobId}/applications`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      const data = await res.json() as any;
      assert.equal(res.status, 200);
      assert.equal(data.applicants.length, 1);
      const applicant = data.applicants[0];
      assert.equal(applicant.hasResume, true);
      assert.ok(applicant.resume);
      assert.equal(applicant.resume.fileName, "alice_resume.pdf");
      assert.equal(applicant.resume.fileKey, undefined);
      assert.equal(applicant.resumeAttachment, undefined);
    });

    it("recruiter can generate 15-minute download URL for submitted resume", async () => {
      const res = await fetch(`${baseUrl}/applications/${appliedApplicationId}/resume/download-url`, {
        headers: { Authorization: `Bearer ${recruiterToken}` },
      });
      const data = await res.json() as any;
      assert.equal(res.status, 200);
      assert.ok(data.downloadUrl);
      assert.equal(data.fileName, "alice_resume.pdf");

      // Verify download audit log
      const audit = await ResumeAuditModel.findOne({
        actorId: recruiterId,
        action: "download",
        applicationId: appliedApplicationId,
      });
      assert.ok(audit);
    });

    it("masks with 404 when unauthorized recruiter attempts to download applicant resume", async () => {
      const res = await fetch(`${baseUrl}/applications/${appliedApplicationId}/resume/download-url`, {
        headers: { Authorization: `Bearer ${otherRecruiterToken}` },
      });
      assert.equal(res.status, 404);
    });

    it("submitted resume remains intact when seeker deletes profile resume", async () => {
      // Seeker deletes resume from profile
      const delRes = await fetch(`${baseUrl}/me/seeker-profile/resume`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${seekerToken}` },
      });
      assert.equal(delRes.status, 200);

      // Verify profile no longer has resume
      const prof = await SeekerProfileModel.findOne({ userId: seekerId });
      assert.equal(prof?.resume?.fileKey, undefined);

      // Verify recruiter can still download the snapshotted resume from the submitted application
      const downloadRes = await fetch(
        `${baseUrl}/applications/${appliedApplicationId}/resume/download-url`,
        { headers: { Authorization: `Bearer ${recruiterToken}` } }
      );
      assert.equal(downloadRes.status, 200);
      const dlData = await downloadRes.json() as any;
      assert.ok(dlData.downloadUrl);
    });
  });
});
