import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { CheckCircle2, XCircle, Loader2, Mail, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth, getUser, saveSession, getToken } from "@/lib/api";

export default function VerifyEmail() {
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const [resendEmail, setResendEmail] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (!token) {
      setStatus("error");
      setMessage("No verification token found in URL. Please use the link sent to your email.");
      return;
    }

    auth
      .verifyEmail(token)
      .then((res) => {
        setStatus("success");
        setMessage(res.message || "Your email has been successfully verified!");
        // Update user in session if logged in
        const user = getUser();
        if (user) {
          const rawToken = getToken() || "";
          saveSession({ token: rawToken, user: { ...user, emailVerified: true } });
        }
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err.message || "Verification link is invalid or has expired.");
      });
  }, []);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail) return;
    setResendLoading(true);
    setResendMessage(null);
    try {
      const res = await auth.resendVerification(resendEmail);
      setResendMessage(res.message);
    } catch (err: any) {
      setResendMessage(err.message || "Failed to resend verification email.");
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border border-slate-100 text-center">
        {status === "loading" && (
          <div className="py-12">
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-bold text-slate-800">Verifying your email...</h2>
            <p className="text-sm text-slate-500 mt-2">Please wait while we confirm your account.</p>
          </div>
        )}

        {status === "success" && (
          <div className="py-8">
            <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Email Verified!</h2>
            <p className="text-slate-600 mt-2">{message}</p>
            <div className="mt-8 flex flex-col gap-3">
              <Button
                onClick={() => navigate("/explore")}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-6 rounded-xl flex items-center justify-center gap-2"
              >
                Start Exploring Jobs <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate("/seeker")}
                className="w-full py-6 rounded-xl border-slate-200"
              >
                Go to Dashboard
              </Button>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="py-6">
            <div className="w-16 h-16 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-4 text-rose-600">
              <XCircle className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Verification Failed</h2>
            <p className="text-slate-600 mt-2">{message}</p>

            <div className="mt-8 border-t border-slate-100 pt-6 text-left">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600" /> Need a new link?
              </h3>
              <form onSubmit={handleResend} className="mt-3 space-y-3">
                <Input
                  type="email"
                  placeholder="Enter your email address"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  required
                />
                <Button
                  type="submit"
                  disabled={resendLoading}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium"
                >
                  {resendLoading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" /> Sending...
                    </span>
                  ) : (
                    "Resend Verification Link"
                  )}
                </Button>
              </form>
              {resendMessage && (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3 mt-3">
                  {resendMessage}
                </p>
              )}
            </div>

            <div className="mt-6">
              <Link href="/auth" className="text-sm text-blue-600 hover:underline">
                Return to Sign In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
