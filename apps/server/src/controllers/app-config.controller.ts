import { type Request, type Response } from "express";

export interface AppConfigResponse {
  minSupportedVersion: string;
  latestVersion: string;
  maintenance: boolean;
  features: {
    quickApply: boolean;
    jobAlerts: boolean;
    resumeUpload: boolean;
    googleSignIn: boolean;
    whatsappShare: boolean;
  };
}

export async function getAppConfig(
  _req: Request,
  res: Response
): Promise<void> {
  const config: AppConfigResponse = {
    minSupportedVersion: process.env["APP_MIN_SUPPORTED_VERSION"] || "1.0.0",
    latestVersion: process.env["APP_LATEST_VERSION"] || "1.0.0",
    maintenance: process.env["APP_MAINTENANCE"] === "true",
    features: {
      quickApply: process.env["FEATURE_QUICK_APPLY"] !== "false",
      jobAlerts: process.env["FEATURE_JOB_ALERTS"] !== "false",
      resumeUpload: process.env["FEATURE_RESUME_UPLOAD"] !== "false",
      googleSignIn: process.env["FEATURE_GOOGLE_SIGNIN"] !== "false",
      whatsappShare: true,
    },
  };

  res.setHeader("Cache-Control", "public, max-age=300"); // 5 min cache
  res.json(config);
}
