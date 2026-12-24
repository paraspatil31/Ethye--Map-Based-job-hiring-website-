import { Router, type Request, type Response, type NextFunction, type IRouter } from "express";
import { BusinessModel, DailyCounterModel } from "../models/index.js";
import { logger } from "../lib/logger.js";
import { publicBusinessFilter } from "../utils/ist-time.js";
import { AppError } from "../middlewares/error.middleware.js";

const router: IRouter = Router();

const CRAWLER_UA_PATTERN =
  /WhatsApp|facebookexternalhit|Twitterbot|TelegramBot|Slackbot|LinkedInBot|Discordbot/i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getIstDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * GET /b/:shortCode (BIZ-008)
 * Resolves business short link strictly to /businesses/:id (no open redirects).
 * Serves OpenGraph HTML for WhatsApp/social link-preview crawlers.
 */
router.get("/:shortCode", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawCode = req.params["shortCode"];
    const shortCode = Array.isArray(rawCode) ? rawCode[0] : rawCode;
    if (!shortCode || !/^[a-zA-Z0-9_-]{4,24}$/.test(shortCode)) {
      next(new AppError(404, "Business link not found", "NOT_FOUND"));
      return;
    }

    const business = await BusinessModel.findOne({
      shortCode,
      ...publicBusinessFilter(),
    })
      .select({ _id: 1, name: 1, description: 1, address: 1, photos: 1, logo: 1 })
      .lean();

    if (!business) {
      next(new AppError(404, "Business link not found", "NOT_FOUND"));
      return;
    }

    const targetPath = `/businesses/${business._id.toString()}`;

    if (req.query["qr"] === "1") {
      try {
        await DailyCounterModel.updateOne(
          { businessId: business._id, dateIst: getIstDateString() },
          { $inc: { qrScans: 1 } },
          { upsert: true }
        ).exec();
      } catch (err) {
        logger.warn(
          { err, businessId: business._id.toString() },
          "Failed to increment QR scan counter"
        );
      }
    }

    const ua = String(req.headers["user-agent"] || "");
    if (req.query["preview"] === "1" || CRAWLER_UA_PATTERN.test(ua)) {
      const baseUrl = (process.env["CLIENT_URL"] || "https://ethye.com").replace(/\/+$/, "");
      const title = escapeHtml(`${business.name} | ethye`);
      const desc = escapeHtml(
        business.description?.slice(0, 160) ||
          `Visit ${business.name} at ${business.address} on ethye.`
      );
      const image = business.photos?.[0] || business.logo || "";
      const ogImageTag = image
        ? `<meta property="og:image" content="${escapeHtml(image)}" />`
        : "";
      const canonicalUrl = escapeHtml(`${baseUrl}${targetPath}`);

      res
        .status(200)
        .type("text/html")
        .send(
          `<!doctype html><html lang="en"><head><meta charset="utf-8" />` +
            `<title>${title}</title>` +
            `<meta property="og:type" content="website" />` +
            `<meta property="og:title" content="${title}" />` +
            `<meta property="og:description" content="${desc}" />` +
            `<meta property="og:url" content="${canonicalUrl}" />` +
            ogImageTag +
            `<meta http-equiv="refresh" content="0;url=${escapeHtml(targetPath)}" />` +
            `</head><body>Redirecting to <a href="${escapeHtml(targetPath)}">${title}</a>...</body></html>`
        );
      return;
    }

    res.redirect(302, targetPath);
  } catch (err) {
    next(err);
  }
});

export default router;
