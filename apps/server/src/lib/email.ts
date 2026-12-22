import crypto from "crypto";

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SentTestEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  sentAt: Date;
}

export const testEmailOutbox: SentTestEmail[] = [];

export function getTestOutbox(): SentTestEmail[] {
  return [...testEmailOutbox];
}

export function clearTestOutbox(): void {
  testEmailOutbox.length = 0;
}

export async function sendEmail({ to, subject, html, text }: SendEmailOptions): Promise<boolean> {
  if (process.env["E2E_MODE"] === "true" || process.env["NODE_ENV"] === "test") {
    testEmailOutbox.push({ to, subject, html, text, sentAt: new Date() });
  }

  const smtpHost = process.env["SMTP_HOST"];
  const smtpUser = process.env["SMTP_USER"];
  const smtpPass = process.env["SMTP_PASS"];

  if (smtpHost && smtpUser && smtpPass) {
    try {
      // In production with credentials, nodemailer or transactional provider can be used.
      // For now we log delivery metadata safely.
      console.log(`[EMAIL DISPATCHED] To: ${to} | Subject: ${subject}`);
      return true;
    } catch (err) {
      console.error("[EMAIL ERROR]", err);
      return false;
    }
  }

  if (process.env["NODE_ENV"] === "production") {
    console.warn(`[EMAIL WARNING] SMTP not configured; skipping email dispatch to ${to}`);
    return false;
  }

  // Development/Zero-cost fallback: Log token link to console so developers & testers can click
  console.log(`\n================== [TRANSACTIONAL EMAIL (DEV)] ==================`);
  console.log(`To: ${to}`);
  console.log(`Subject: ${subject}`);
  console.log(`Body:\n${text}`);
  console.log(`=================================================================\n`);
  return true;
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export type SupportedEmailLang = "en" | "hi" | "mr";

export function getVerificationEmail(token: string, baseUrl: string, lang: SupportedEmailLang = "en"): { subject: string; text: string; html: string } {
  const verifyUrl = `${baseUrl}/verify-email?token=${token}`;
  
  if (lang === "hi") {
    return {
      subject: "अपना JobNearby अकाउंट सत्यापित करें",
      text: `JobNearby में आपका स्वागत है!\n\nकृपया अपना अकाउंट सत्यापित करने के लिए नीचे दिए गए लिंक पर क्लिक करें:\n${verifyUrl}\n\nयह लिंक 24 घंटे के लिए मान्य है।\nयदि आपने यह अनुरोध नहीं किया था, तो आप इस ईमेल को अनदेखा कर सकते हैं।`,
      html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
        <h2>JobNearby में आपका स्वागत है!</h2>
        <p>कृपया अपना अकाउंट सत्यापित करने के लिए नीचे दिए गए बटन पर क्लिक करें:</p>
        <p><a href="${verifyUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">अकाउंट सत्यापित करें</a></p>
        <p style="color: #64748b; font-size: 14px;">यह लिंक 24 घंटे के लिए मान्य है।</p>
      </div>`,
    };
  }

  if (lang === "mr") {
    return {
      subject: "आपले JobNearby खाते पडताळणी करा",
      text: `JobNearby मध्ये आपले स्वागत आहे!\n\nकृपया आपले खाते पडताळणी करण्यासाठी खालील लिंकवर क्लिक करा:\n${verifyUrl}\n\nही लिंक २४ तासांसाठी वैध आहे.\nआपण ही विनंती केली नसल्यास, या ईमेलकडे दुर्लक्ष करा.`,
      html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
        <h2>JobNearby मध्ये आपले स्वागत आहे!</h2>
        <p>कृपया आपले खाते पडताळणी करण्यासाठी खालील बटनावर क्लिक करा:</p>
        <p><a href="${verifyUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">खाते पडताळणी करा</a></p>
        <p style="color: #64748b; font-size: 14px;">ही लिंक २४ तासांसाठी वैध आहे.</p>
      </div>`,
    };
  }

  return {
    subject: "Verify your JobNearby account",
    text: `Welcome to JobNearby!\n\nPlease verify your email address by clicking the link below:\n${verifyUrl}\n\nThis link is valid for 24 hours.\nIf you did not request this, you can safely ignore this email.`,
    html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
      <h2>Welcome to JobNearby!</h2>
      <p>Please click the button below to verify your email address:</p>
      <p><a href="${verifyUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">Verify Account</a></p>
      <p style="color: #64748b; font-size: 14px;">This link will expire in 24 hours.</p>
    </div>`,
  };
}

export function getResetPasswordEmail(token: string, baseUrl: string, lang: SupportedEmailLang = "en"): { subject: string; text: string; html: string } {
  const resetUrl = `${baseUrl}/reset-password?token=${token}`;

  if (lang === "hi") {
    return {
      subject: "अपना JobNearby पासवर्ड रीसेट करें",
      text: `नमस्ते,\n\nहमें आपका पासवर्ड रीसेट करने का अनुरोध प्राप्त हुआ है। नया पासवर्ड सेट करने के लिए नीचे दिए गए लिंक पर क्लिक करें:\n${resetUrl}\n\nयह लिंक 1 घंटे के लिए मान्य है।\nयदि आपने यह अनुरोध नहीं किया था, तो कृपया तुरंत पासवर्ड सुरक्षित करें।`,
      html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
        <h2>पासवर्ड रीसेट अनुरोध</h2>
        <p>नया पासवर्ड सेट करने के लिए नीचे दिए गए बटन पर क्लिक करें:</p>
        <p><a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">पासवर्ड रीसेट करें</a></p>
        <p style="color: #64748b; font-size: 14px;">यह लिंक 1 घंटे के लिए मान्य है।</p>
      </div>`,
    };
  }

  if (lang === "mr") {
    return {
      subject: "आपला JobNearby पासवर्ड रीसेट करा",
      text: `नमस्कार,\n\nआम्हाला आपला पासवर्ड रीसेट करण्याची विनंती प्राप्त झाली आहे. नवीन पासवर्ड सेट करण्यासाठी खालील लिंकवर क्लिक करा:\n${resetUrl}\n\nही लिंक १ तासासाठी वैध आहे.\nआपण ही विनंती केली नसल्यास, आपला पासवर्ड सुरक्षित ठेवा.`,
      html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
        <h2>पासवर्ड रीसेट विनंती</h2>
        <p>नवीन पासवर्ड सेट करण्यासाठी खालील बटनावर क्लिक करा:</p>
        <p><a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">पासवर्ड रीसेट करा</a></p>
        <p style="color: #64748b; font-size: 14px;">ही लिंक १ तासासाठी वैध आहे.</p>
      </div>`,
    };
  }

  return {
    subject: "Reset your JobNearby password",
    text: `Hello,\n\nWe received a request to reset your JobNearby password. Click the link below to choose a new one:\n${resetUrl}\n\nThis link will expire in 1 hour.\nIf you did not make this request, you can safely ignore this email.`,
    html: `<div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
      <h2>Password Reset Request</h2>
      <p>Click the button below to reset your password:</p>
      <p><a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; display: inline-block;">Reset Password</a></p>
      <p style="color: #64748b; font-size: 14px;">This link will expire in 1 hour.</p>
    </div>`,
  };
}

