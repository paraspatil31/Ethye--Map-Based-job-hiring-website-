import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapPin, Building2, CheckCircle2,
  ArrowLeft, ArrowRight, Eye, EyeOff, Briefcase, AlertCircle, ShieldAlert,
  Tag, Lock, User, Store, Coffee, HeartPulse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth, saveSession, ApiRequestError } from "@/lib/api";
import {
  getLastLocation,
  checkGeolocationPermission,
  saveLastLocation,
  DEFAULT_FALLBACK_LOCATION,
} from "@/lib/locationStorage";
import { TurnstileWidget, type TurnstileWidgetRef } from "@/components/TurnstileWidget";

type Role = "seeker" | "recruiter" | null;
type Tab = "signin" | "signup";

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || /^\+?[\d\s\-()]{7,15}$/.test(v), "Enter a valid phone number");

const signInSchema = z.object({
  email: z.string().trim().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const signUpSeekerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Invalid email address"),
  phone: optionalPhoneSchema,
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string(),
  location: z.string().trim().min(2, "Location is required"),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

const signUpRecruiterSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required"),
  fullName: z.string().trim().min(2, "Your name is required"),
  email: z.string().trim().email("Invalid email address"),
  phone: optionalPhoneSchema,
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string(),
  location: z.string().trim().min(2, "Location is required"),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="text-destructive text-xs mt-1 font-medium"
    >
      {message}
    </motion.p>
  );
}

function PasswordInput({ id, testId, placeholder, registration, withLockIcon }: {
  id: string; testId: string; placeholder?: string;
  registration: ReturnType<ReturnType<typeof useForm>["register"]>;
  withLockIcon?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      {withLockIcon && (
        <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      )}
      <Input
        id={id}
        type={show ? "text" : "password"}
        placeholder={placeholder ?? "••••••••"}
        className={`${withLockIcon ? "pl-10" : ""} pr-10 bg-white/80 border-white/70 focus-visible:ring-[#F59E0B] h-11 rounded-xl`}
        data-testid={testId}
        {...registration}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

function AuthMapController({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);
    return () => clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);

  return null;
}

const AUTH_MAP_PINS = [
  { id: "pin-1", name: "Fresh Mart", badge: "10% OFF", color: "#2563EB", posClass: "top-[8%] left-[5%]", delay: "0s", icon: Store },
  { id: "pin-2", name: "Daily Crumb", badge: "20% OFF", color: "#F59E0B", posClass: "top-[10%] left-[28%]", delay: "0.4s", icon: Coffee },
  { id: "pin-3", name: "City Cafe", badge: "BOGO", color: "#F59E0B", posClass: "top-[9%] right-[24%]", delay: "0.9s", icon: Coffee },
  { id: "pin-4", name: "Vogue Hub", badge: "30% OFF", color: "#EC4899", posClass: "top-[14%] right-[5%]", delay: "1.3s", icon: Tag },
  { id: "pin-5", name: "Apollo Care", badge: "15% OFF", color: "#E11D48", posClass: "top-[38%] left-[4%]", delay: "0.6s", icon: HeartPulse },
  { id: "pin-6", name: "Green Park", badge: "Open", color: "#16A34A", posClass: "top-[42%] right-[5%]", delay: "1.1s", icon: Store },
  { id: "pin-7", name: "Tech Hiring", badge: "₹22k/mo", color: "#2563EB", posClass: "bottom-[26%] left-[7%]", delay: "1.6s", icon: Briefcase },
  { id: "pin-8", name: "Quick Fix", badge: "₹150 OFF", color: "#7C3AED", posClass: "bottom-[24%] right-[6%]", delay: "0.2s", icon: Building2 },
  { id: "pin-9", name: "Spice Route", badge: "25% OFF", color: "#F59E0B", posClass: "bottom-[8%] left-[18%]", delay: "0.8s", icon: Coffee },
  { id: "pin-10", name: "Metro Jobs", badge: "₹18k/mo", color: "#2563EB", posClass: "bottom-[9%] right-[20%]", delay: "1.4s", icon: Briefcase },
] as const;

const slideVariants = {
  enter: (dir: number) => ({ x: dir * 80, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir * -80, opacity: 0 }),
};

interface ApiErrorDetails {
  message: string;
  code?: string;
  retryAfterSeconds?: number;
}

export default function Auth() {
  const [, navigate] = useLocation();
  const [role, setRole] = useState<Role>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("role");
      if (p === "seeker" || p === "recruiter") return p;
    } catch { }
    return "seeker";
  });
  const [step, setStep] = useState<2 | 3>(2);
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const t = p.get("tab") || p.get("mode");
      if (t === "register" || t === "signup") return "signup";
    } catch { }
    return "signin";
  });
  const [dir, setDir] = useState(1);
  const [userName, setUserName] = useState("");
  const [apiError, setApiError] = useState<ApiErrorDetails | null>(null);
  const [loading, setLoading] = useState(false);

  // Turnstile state
  const [turnstileToken, setTurnstileToken] = useState("");
  const [loginCaptchaRequired, setLoginCaptchaRequired] = useState(false);
  const turnstileRef = useRef<TurnstileWidgetRef>(null);

  // Forgot password state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);
  const [twoFactorToken, setTwoFactorToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(() => {
    const saved = getLastLocation();
    return saved
      ? { lat: saved.lat, lng: saved.lng }
      : { lat: DEFAULT_FALLBACK_LOCATION.lat, lng: DEFAULT_FALLBACK_LOCATION.lng };
  });

  useEffect(() => {
    checkGeolocationPermission().then((perm) => {
      if (perm === "granted" && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setUserCoords(coords);
            saveLastLocation({
              lat: coords.lat,
              lng: coords.lng,
              label: "Current GPS Location",
              source: "gps",
            });
          },
          () => { },
          { timeout: 8000, maximumAge: 60000 }
        );
      }
    });
  }, []);

  const goTo = (next: 2 | 3) => {
    setDir(next > step ? 1 : -1);
    setApiError(null);
    setStep(next);
  };

  const handleAuthError = (err: unknown, fallbackMessage: string) => {
    turnstileRef.current?.reset();
    setTurnstileToken("");
    if (err instanceof ApiRequestError) {
      if (err.code === "CAPTCHA_REQUIRED") {
        setLoginCaptchaRequired(true);
      }
      setApiError({
        message: err.message,
        code: err.code,
        retryAfterSeconds: err.retryAfterSeconds,
      });
    } else if (err instanceof Error) {
      setApiError({ message: err.message });
    } else {
      setApiError({ message: fallbackMessage });
    }
  };

  const signInForm = useForm({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const signUpSeekerForm = useForm({
    resolver: zodResolver(signUpSeekerSchema),
    defaultValues: { fullName: "", email: "", phone: "", password: "", confirmPassword: "", location: "" },
  });
  const signUpRecruiterForm = useForm({
    resolver: zodResolver(signUpRecruiterSchema),
    defaultValues: { companyName: "", fullName: "", email: "", phone: "", password: "", confirmPassword: "", location: "" },
  });

  const activeAuthRole: "seeker" | "recruiter" = role ?? "seeker";

  const onSignIn = async (data: z.infer<typeof signInSchema>) => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await auth.login({
        email: data.email,
        password: data.password,
        role: activeAuthRole,
        turnstileToken: turnstileToken || undefined,
      });
      if (res.requiresTwoFactor && res.twoFactorToken) {
        setTwoFactorToken(res.twoFactorToken);
        setTwoFactorCode("");
        return;
      }
      saveSession(res);
      setUserName(res.user.fullName || res.user.email.split("@")[0]);
      setRole(res.user.role);
      goTo(3);
    } catch (err) {
      handleAuthError(err, "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorToken || !twoFactorCode.trim()) return;
    setLoading(true);
    setApiError(null);
    try {
      const res = await auth.verifyTwoFactorLogin({
        twoFactorToken,
        code: twoFactorCode.trim(),
      });
      saveSession(res);
      setTwoFactorToken(null);
      setTwoFactorCode("");
      setUserName(res.user.fullName || res.user.email.split("@")[0]);
      setRole(res.user.role);
      goTo(3);
    } catch (err) {
      handleAuthError(err, "Invalid verification code");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setApiError(null);
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

    try {
      if (googleClientId) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>(
            'script[src="https://accounts.google.com/gsi/client"]'
          );
          const initGsi = () => {
            const g = (window as any).google;
            if (!g?.accounts?.id) {
              reject(new Error("Google Sign-In failed to initialize"));
              return;
            }
            g.accounts.id.initialize({
              client_id: googleClientId,
              callback: async (response: { credential?: string }) => {
                if (!response?.credential) {
                  reject(new Error("No Google credential received"));
                  return;
                }
                try {
                  const res = await auth.googleAuth({
                    credential: response.credential,
                    role: role || "seeker",
                    location: "Mumbai, Maharashtra",
                  });
                  saveSession(res);
                  setUserName(res.user.fullName || res.user.email.split("@")[0]);
                  setRole(res.user.role);
                  goTo(3);
                  resolve();
                } catch (err) {
                  reject(err);
                }
              },
            });
            g.accounts.id.prompt((notification: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => {
              if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
                reject(new Error("Google Sign-In popup was dismissed or blocked by the browser."));
              }
            });
          };

          if (existing && (window as any).google?.accounts?.id) {
            initGsi();
          } else {
            const script = existing || document.createElement("script");
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.defer = true;
            script.onload = initGsi;
            script.onerror = () => reject(new Error("Failed to load Google Sign-In script"));
            if (!existing) document.head.appendChild(script);
          }
        });
        return;
      }

      // Development fallback when VITE_GOOGLE_CLIENT_ID is not configured
      const defaultEmail = prompt("Continue with Google - enter your Google email:", "user@gmail.com");
      if (!defaultEmail) {
        return;
      }
      const res = await auth.googleAuth({
        email: defaultEmail,
        fullName: defaultEmail.split("@")[0],
        role: role || "seeker",
        location: "Mumbai, Maharashtra",
      });
      saveSession(res);
      setUserName(res.user.fullName || res.user.email.split("@")[0]);
      setRole(res.user.role);
      goTo(3);
    } catch (err: any) {
      handleAuthError(err, "Google sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const email = signInForm.getValues("email") || forgotEmail;
    if (!email) return;
    setResendLoading(true);
    setResendFeedback(null);
    try {
      const res = await auth.resendVerification(email);
      setResendFeedback(res.message);
    } catch (err: any) {
      setResendFeedback(err?.message || "Failed to resend verification email.");
    } finally {
      setResendLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    setForgotFeedback(null);
    setApiError(null);
    try {
      const res = await auth.forgotPassword(forgotEmail, turnstileToken || undefined);
      setForgotFeedback(res.message);
      turnstileRef.current?.reset();
      setTurnstileToken("");
    } catch (err: any) {
      handleAuthError(err, "Failed to send reset instructions.");
    } finally {
      setForgotLoading(false);
    }
  };

  const onSignUpSeeker = async (data: z.infer<typeof signUpSeekerSchema>) => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await auth.register({
        role: "seeker",
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        password: data.password,
        location: data.location,
        turnstileToken: turnstileToken || undefined,
      });
      saveSession(res);
      setUserName(res.user.fullName);
      goTo(3);
    } catch (err) {
      handleAuthError(err, "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const onSignUpRecruiter = async (data: z.infer<typeof signUpRecruiterSchema>) => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await auth.register({
        role: "recruiter",
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        password: data.password,
        location: data.location,
        companyName: data.companyName,
        turnstileToken: turnstileToken || undefined,
      });
      saveSession(res);
      setUserName(res.user.fullName);
      goTo(3);
    } catch (err) {
      handleAuthError(err, "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (step === 3) {
      const dest = role === "recruiter" ? "/dashboard/recruiter" : "/";
      const t = setTimeout(() => navigate(dest), 2200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [step, navigate, role]);

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-[#0F172A] flex flex-col relative overflow-hidden font-sans">
      {/* Homepage-matched Ivory + Doodle Wallpaper Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,_rgba(250,204,21,0.16)_0%,_rgba(255,253,247,0)_65%)] -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.065] mix-blend-multiply -z-10"
        style={{
          backgroundImage: "url('/assets/doodle-bg.jpg')",
          backgroundRepeat: "repeat",
          backgroundSize: "420px 420px",
        }}
      />

      {/* Main content */}
      <div className={step === 2 ? "flex-1 flex w-full" : "flex-1 flex items-center justify-center px-4 pb-12"}>
        <AnimatePresence mode="wait" custom={dir}>
          {/* Step 2 — Split-Screen Glassmorphism Auth */}
          {step === 2 && (
            <motion.div
              key="step2"
              custom={dir}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="w-full min-h-screen grid lg:grid-cols-12"
            >
              {/* ── Left Panel: Brand & Value Props ── */}
              <div className="lg:col-span-4 relative bg-[#FFFDF7] px-6 sm:px-8 lg:pl-8 lg:pr-10 py-8 flex flex-col justify-between items-start overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#FACC15]/15 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-multiply"
                  style={{
                    backgroundImage: "url('/assets/doodle-bg.jpg')",
                    backgroundRepeat: "repeat",
                    backgroundSize: "380px 380px",
                  }}
                />

                {/* Top row: Ethye logo + LOCAL HUB + Back to Home */}
                <div className="relative z-10 w-full flex items-center justify-between gap-4">
                  <Link href="/" className="flex items-center gap-1.5 group" data-testid="link-logo-home">
                    <img
                      src="/logo.svg"
                      alt="Ethye"
                      className="w-9 h-9 object-contain group-hover:scale-105 transition-transform"
                    />
                    <span className="font-extrabold text-xl tracking-tight text-[#0F172A]">Ethye</span>
                    <span className="ml-1 text-[10px] font-extrabold uppercase tracking-widest text-amber-700 bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                      LOCAL HUB
                    </span>
                  </Link>

                  <Link href="/" data-testid="link-back-home">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 rounded-full h-9 px-4 border-slate-200 bg-white/90 hover:bg-white text-[#0F172A] text-xs font-semibold shadow-2xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Home
                    </Button>
                  </Link>
                </div>

                {/* Dynamic Role Headline & Feature Pills */}
                <div className="relative z-10 my-10 lg:my-auto w-full max-w-xl mr-auto text-left">
                  <p className="text-sm font-bold text-amber-700 mb-3">
                    {activeAuthRole === "recruiter"
                      ? "Grow Your Local Business"
                      : "Connect to Your Neighborhood"}
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight leading-[1.12] text-[#0F172A]">
                    {activeAuthRole === "recruiter" ? (
                      <>
                        List, Promote &amp; Hire with{" "}
                        <span className="text-[#F59E0B]">Ethye</span>
                      </>
                    ) : (
                      <>
                        Explore, Work &amp; Grow with{" "}
                        <span className="text-[#F59E0B]">Ethye</span>
                      </>
                    )}
                  </h1>
                  <p className="text-slate-600 text-sm sm:text-base mt-4 leading-relaxed max-w-md">
                    {activeAuthRole === "recruiter"
                      ? "Showcase your storefront on the live map, publish neighborhood offers, and hire verified local staff directly."
                      : "Discover nearby shops, live neighborhood offers, and local jobs—all in one hub."}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 mt-7">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-200/80 shadow-2xs text-xs font-semibold text-[#0F172A]">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" />
                      2D &amp; 3D Local Map
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-200/80 shadow-2xs text-xs font-semibold text-[#0F172A]">
                      <Tag className="w-3.5 h-3.5 text-amber-600" />
                      Live Neighborhood Offers
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-200/80 shadow-2xs text-xs font-semibold text-[#0F172A]">
                      <Briefcase className="w-3.5 h-3.5 text-slate-700" />
                      One-Tap Local Jobs
                    </span>
                  </div>
                </div>

                <div className="relative z-10 w-full hidden lg:flex items-center justify-between text-xs text-slate-500">
                  <span>&copy; {new Date().getFullYear()} Ethye Local Hub</span>
                  <div className="flex items-center gap-4">
                    <Link href="/privacy" className="hover:text-[#0F172A]">Privacy</Link>
                    <Link href="/about" className="hover:text-[#0F172A]">About</Link>
                  </div>
                </div>
              </div>

              {/* ── Right Panel: Live 2D User Map + Non-Interactive Blinking Pins + Frosted Glass Card ── */}
              <div className="lg:col-span-8 relative flex items-center justify-center px-4 sm:px-10 py-10 overflow-hidden bg-[#FFFDF7]">
                {/* Live 2D Map of User's Location */}
                <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 z-0">
                  <MapContainer
                    center={[userCoords.lat, userCoords.lng]}
                    zoom={13}
                    zoomControl={false}
                    scrollWheelZoom={false}
                    dragging={false}
                    doubleClickZoom={false}
                    touchZoom={false}
                    boxZoom={false}
                    keyboard={false}
                    attributionControl={false}
                    className="ethye-pastel-map"
                    style={{ width: "100%", height: "100%" }}
                  >
                    <TileLayer
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      maxZoom={19}
                    />
                    <AuthMapController lat={userCoords.lat} lng={userCoords.lng} />
                  </MapContainer>

                  {/* Soft white/ivory edge fade on all four sides (matching Home map) */}
                  <div
                    className="absolute inset-x-0 top-0 h-32 z-[5] pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(to bottom, rgba(255,253,247,0.92) 0%, rgba(255,253,247,0.4) 55%, transparent 100%)",
                    }}
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 h-32 z-[5] pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(to top, rgba(255,253,247,0.92) 0%, rgba(255,253,247,0.4) 55%, transparent 100%)",
                    }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 w-28 sm:w-36 z-[5] pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(to right, rgba(255,253,247,0.96) 0%, rgba(255,253,247,0.45) 55%, transparent 100%)",
                    }}
                  />
                  <div
                    className="absolute inset-y-0 right-0 w-28 sm:w-36 z-[5] pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(to left, rgba(255,253,247,0.92) 0%, rgba(255,253,247,0.4) 55%, transparent 100%)",
                    }}
                  />
                </div>

                {/* Non-Interactive Blinking Pins & Offer Badges */}
                {AUTH_MAP_PINS.map((pin) => {
                  const Icon = pin.icon;
                  return (
                    <div
                      key={pin.id}
                      aria-hidden="true"
                      className={`hidden md:flex flex-col items-center absolute z-10 ${pin.posClass} pointer-events-none select-none`}
                    >
                      <div className="mb-1 px-2 py-0.5 rounded-full border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-sm flex items-center gap-1 whitespace-nowrap">
                        <span className="text-[10px] font-bold text-[#0F172A]">{pin.name}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-[#FEF3C7] text-[#92400E] text-[9px] font-extrabold">
                          {pin.badge}
                        </span>
                      </div>

                      <div className="relative flex items-center justify-center">
                        <span
                          className="absolute w-7 h-7 rounded-full animate-ping opacity-60"
                          style={{ backgroundColor: pin.color, animationDelay: pin.delay, animationDuration: "2.2s" }}
                        />
                        <div
                          className="relative w-7 h-7 rounded-full rounded-bl-none -rotate-45 flex items-center justify-center border-2 border-white shadow-md"
                          style={{ backgroundColor: pin.color }}
                        >
                          <Icon className="w-3.5 h-3.5 text-white rotate-45" strokeWidth={2.4} />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="relative z-20 w-full max-w-[440px]">
                  <div className="bg-gradient-to-b from-white/10 via-white/5 to-transparent backdrop-blur-sm backdrop-saturate-150 rounded-3xl border border-white/30 shadow-[0_20px_50px_rgba(15,23,42,0.22),0_4px_12px_rgba(15,23,42,0.10),inset_0_1px_1px_rgba(255,255,255,0.65),inset_0_-1px_1px_rgba(255,255,255,0.15)] p-5 sm:p-6">
                    <div className="text-center mb-4">
                      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                        {activeTab === "signin" ? "Hello!" : "Create Account"}
                      </h2>
                      <p className="text-xs text-slate-700 mt-1">
                        {activeTab === "signin"
                          ? "We are really happy to see you again!"
                          : "Join your local Ethye hub in seconds."}
                      </p>
                    </div>

                    {/* Segmented Role Switcher */}
                    <div
                      role="group"
                      aria-label="Select account role"
                      className="p-1 rounded-full bg-slate-900/15 backdrop-blur-sm grid grid-cols-2 gap-1 mb-4"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setRole("seeker");
                          setApiError(null);
                        }}
                        data-testid="role-switch-seeker"
                        className={`px-3 py-2 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${activeAuthRole === "seeker"
                          ? "bg-[#FACC15] text-[#0F172A] shadow-sm"
                          : "text-[#0F172A]/80 hover:text-[#0F172A]"
                          }`}
                      >
                        <User className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="leading-tight text-left">Customer &amp; Job Seeker</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRole("recruiter");
                          setApiError(null);
                        }}
                        data-testid="role-switch-recruiter"
                        className={`px-3 py-2 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${activeAuthRole === "recruiter"
                          ? "bg-[#0F172A] text-white shadow-sm"
                          : "text-[#0F172A]/80 hover:text-[#0F172A]"
                          }`}
                      >
                        <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="leading-tight text-left">Business Owner &amp; Recruiter</span>
                      </button>
                    </div>

                    {/* API error banner */}
                    <AnimatePresence>
                      {apiError && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="flex items-start gap-2.5 bg-red-500/15 border border-red-500/30 text-red-900 rounded-xl px-4 py-3 mb-4 text-xs sm:text-sm font-medium overflow-hidden"
                        >
                          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                          <div className="flex-1">
                            {apiError.code === "RATE_LIMITED" && apiError.retryAfterSeconds ? (
                              <span>
                                Too many attempts. Please try again in{" "}
                                {apiError.retryAfterSeconds > 60
                                  ? `${Math.ceil(apiError.retryAfterSeconds / 60)} minutes`
                                  : `${apiError.retryAfterSeconds} seconds`}.
                              </span>
                            ) : apiError.code === "DISPOSABLE_EMAIL" ? (
                              <span>Temporary or disposable email domains are not permitted. Please use your permanent email.</span>
                            ) : apiError.code === "EMAIL_NOT_VERIFIED" ? (
                              <div className="flex flex-col gap-1.5">
                                <span>Your email address is not verified yet. Please verify your email to continue.</span>
                                <span className="text-xs opacity-90">Check your inbox or spam folder for the activation link.</span>
                                <div className="pt-0.5">
                                  <button
                                    type="button"
                                    onClick={handleResendVerification}
                                    disabled={resendLoading}
                                    data-testid="btn-resend-verification"
                                    className="text-xs font-bold underline text-red-950 hover:text-red-800 disabled:opacity-60"
                                  >
                                    {resendLoading ? "Sending…" : "Resend verification email"}
                                  </button>
                                </div>
                                {resendFeedback && (
                                  <span className="text-xs text-emerald-900 bg-emerald-50/90 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                                    {resendFeedback}
                                  </span>
                                )}
                              </div>
                            ) : apiError.code === "CAPTCHA_FAILED" ? (
                              <span>Security verification failed. Please complete the captcha check and try again.</span>
                            ) : apiError.code === "CAPTCHA_REQUIRED" ? (
                              <span>Security check required due to previous failed attempts. Please complete the verification below.</span>
                            ) : (
                              <span>{apiError.message}</span>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Two-Factor Authentication Sub-view */}
                    {twoFactorToken && activeTab === "signin" && (
                      <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A]">Two-Factor Verification</h3>
                          <p className="text-xs text-slate-600 mt-1">
                            Enter the 6-digit code from your authenticator app or a recovery code.
                          </p>
                        </div>
                        <div>
                          <Label htmlFor="totp-code" className="text-xs font-bold text-[#0F172A] mb-1.5 block">
                            Authentication Code
                          </Label>
                          <Input
                            id="totp-code"
                            type="text"
                            placeholder="123456 or XXXXX-XXXXX"
                            value={twoFactorCode}
                            onChange={(e) => setTwoFactorCode(e.target.value)}
                            required
                            data-testid="input-2fa-code"
                            className="bg-white/80 border-white/70 h-11 rounded-xl"
                          />
                        </div>
                        <div className="flex gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setTwoFactorToken(null);
                              setTwoFactorCode("");
                              setApiError(null);
                            }}
                            className="flex-1 h-11 rounded-xl bg-white/80"
                          >
                            Back
                          </Button>
                          <Button
                            type="submit"
                            disabled={loading || !twoFactorCode.trim()}
                            data-testid="btn-submit-2fa"
                            className="flex-1 h-11 rounded-xl bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] font-bold"
                          >
                            {loading ? "Verifying…" : "Verify & Sign In"}
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Forgot Password Sub-view */}
                    {!twoFactorToken && showForgotPassword && activeTab === "signin" && (
                      <form onSubmit={handleForgotPassword} className="space-y-4">
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A]">Reset your password</h3>
                          <p className="text-xs text-slate-600 mt-1">
                            Enter your account email to receive a password reset link.
                          </p>
                        </div>

                        {forgotFeedback && (
                          <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                            {forgotFeedback}
                          </div>
                        )}

                        <div>
                          <Label htmlFor="fp-email" className="text-xs font-bold text-[#0F172A] mb-1.5 block">
                            Email Address
                          </Label>
                          <Input
                            id="fp-email"
                            type="email"
                            placeholder="you@example.com"
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                            required
                            className="bg-white/80 border-white/70 h-11 rounded-xl"
                          />
                        </div>

                        <div className="flex justify-center my-2">
                          <TurnstileWidget
                            ref={turnstileRef}
                            action="forgot_password"
                            onVerify={(token) => setTurnstileToken(token)}
                            onExpire={() => setTurnstileToken("")}
                          />
                        </div>

                        <div className="flex gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setShowForgotPassword(false);
                              setForgotFeedback(null);
                              turnstileRef.current?.reset();
                              setTurnstileToken("");
                            }}
                            className="flex-1 h-11 rounded-xl bg-white/80"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            disabled={forgotLoading || !forgotEmail}
                            className="flex-1 h-11 rounded-xl bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] font-bold"
                          >
                            {forgotLoading ? "Sending..." : "Send Reset Link"}
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Sign In Form */}
                    {!twoFactorToken && !showForgotPassword && activeTab === "signin" && (
                      <form onSubmit={signInForm.handleSubmit(onSignIn)} className="space-y-3.5">
                        <div>
                          <Label htmlFor="si-email" className="text-xs font-bold text-[#0F172A] mb-1.5 block">
                            {activeAuthRole === "recruiter" ? "Business Email" : "Email"}
                          </Label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <Input
                              id="si-email"
                              type="email"
                              placeholder={
                                activeAuthRole === "recruiter"
                                  ? "owner@yourbusiness.com"
                                  : "Enter your email"
                              }
                              {...signInForm.register("email")}
                              data-testid="input-signin-email"
                              className="pl-10 bg-white/80 border-white/70 focus-visible:ring-[#FACC15] h-11 rounded-xl"
                            />
                          </div>
                          <FieldError message={signInForm.formState.errors.email?.message} />
                        </div>

                        <div>
                          <Label htmlFor="si-password" className="text-xs font-bold text-[#0F172A] mb-1.5 block">
                            Password
                          </Label>
                          <PasswordInput
                            id="si-password"
                            testId="input-signin-password"
                            withLockIcon
                            registration={signInForm.register("password")}
                          />
                          <FieldError message={signInForm.formState.errors.password?.message} />
                          <div className="flex justify-end mt-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setShowForgotPassword(true);
                                setForgotFeedback(null);
                                turnstileRef.current?.reset();
                                setTurnstileToken("");
                              }}
                              className="text-xs text-[#CA8A04] font-bold hover:underline"
                            >
                              Forgot password?
                            </button>
                          </div>
                        </div>

                        {loginCaptchaRequired && (
                          <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-xl flex flex-col items-center gap-2">
                            <div className="flex items-center gap-1.5 text-xs text-amber-900 font-semibold">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Security verification required</span>
                            </div>
                            <TurnstileWidget
                              ref={turnstileRef}
                              action="login"
                              onVerify={(token) => setTurnstileToken(token)}
                              onExpire={() => setTurnstileToken("")}
                            />
                          </div>
                        )}

                        <Button
                          type="submit"
                          disabled={loading}
                          data-testid="btn-submit-signin"
                          className={`w-full h-11 rounded-xl font-bold text-sm shadow-md transition-all gap-1.5 ${activeAuthRole === "recruiter"
                            ? "bg-[#0F172A] hover:bg-black text-white"
                            : "bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A]"
                            }`}
                        >
                          <span>
                            {loading
                              ? "Signing in…"
                              : activeAuthRole === "recruiter"
                                ? "Sign in to Business Hub"
                                : "Sign in"}
                          </span>
                          {!loading && <ArrowRight className="w-4 h-4" />}
                        </Button>

                        <div className="relative my-3">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-300/70" />
                          </div>
                          <div className="relative flex justify-center text-xs">
                            <span className="px-2.5 text-slate-600 font-medium bg-white/50 rounded-full backdrop-blur-xs">
                              or sign in with
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleGoogleSignIn}
                            disabled={loading}
                            data-testid="btn-google-signin"
                            aria-label="Continue with Google"
                            className="h-11 rounded-xl bg-white/90 hover:bg-white border-white/80 shadow-xs"
                          >
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z" />
                              <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                            </svg>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setApiError({
                                message: "Apple sign-in is coming soon. Please use Google or email.",
                                code: "SOCIAL_UNAVAILABLE",
                              })
                            }
                            aria-label="Continue with Apple"
                            className="h-11 rounded-xl bg-white/90 hover:bg-white border-white/80 shadow-xs text-[#0F172A]"
                          >
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                              <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                            </svg>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setApiError({
                                message: "Facebook sign-in is coming soon. Please use Google or email.",
                                code: "SOCIAL_UNAVAILABLE",
                              })
                            }
                            aria-label="Continue with Facebook"
                            className="h-11 rounded-xl bg-white/90 hover:bg-white border-white/80 shadow-xs"
                          >
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                              <circle cx="12" cy="12" r="10" fill="#1877F2" />
                              <path fill="#FFFFFF" d="M13.5 19v-6.2h2.1l.3-2.4h-2.4V8.8c0-.7.2-1.2 1.2-1.2h1.3V5.4c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3v1.8H8.8v2.4h2.1V19h2.6z" />
                            </svg>
                          </Button>
                        </div>

                        <p className="text-center text-xs text-slate-700 pt-2">
                          Don&apos;t have an account?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("signup");
                              setApiError(null);
                              setShowForgotPassword(false);
                              turnstileRef.current?.reset();
                              setTurnstileToken("");
                            }}
                            data-testid="tab-signup"
                            className="font-bold text-[#CA8A04] hover:underline"
                          >
                            Sign up
                          </button>
                        </p>
                      </form>
                    )}

                    {/* Sign Up — Customer & Job Seeker */}
                    {activeTab === "signup" && activeAuthRole === "seeker" && (
                      <form onSubmit={signUpSeekerForm.handleSubmit(onSignUpSeeker)} className="space-y-2.5">
                        {[
                          { id: "sk-name", label: "Full Name", placeholder: "Jane Doe", field: "fullName", testId: "input-seeker-name" },
                          { id: "sk-email", label: "Email", placeholder: "you@example.com", field: "email", testId: "input-seeker-email", type: "email" },
                          { id: "sk-phone", label: "Mobile Number (Optional)", placeholder: "+91 98765 43210", field: "phone", testId: "input-seeker-phone", type: "tel" },
                          { id: "sk-loc", label: "City / Location", placeholder: "Pune, Maharashtra", field: "location", testId: "input-seeker-location" },
                        ].map(({ id, label, placeholder, field, testId, type }) => (
                          <div key={id}>
                            <Label htmlFor={id} className="text-xs font-bold text-[#0F172A] mb-1 block">{label}</Label>
                            <Input
                              id={id}
                              type={type ?? "text"}
                              placeholder={placeholder}
                              {...signUpSeekerForm.register(field as "fullName" | "email" | "location" | "phone")}
                              data-testid={testId}
                              className="bg-white/80 border-white/70 h-9 rounded-xl text-sm"
                            />
                            <FieldError message={signUpSeekerForm.formState.errors[field as "fullName" | "email" | "location" | "phone"]?.message} />
                          </div>
                        ))}
                        <div>
                          <Label htmlFor="sk-pw" className="text-xs font-bold text-[#0F172A] mb-1 block">Password</Label>
                          <PasswordInput id="sk-pw" testId="input-seeker-password" registration={signUpSeekerForm.register("password")} />
                          <FieldError message={signUpSeekerForm.formState.errors.password?.message} />
                        </div>
                        <div>
                          <Label htmlFor="sk-cpw" className="text-xs font-bold text-[#0F172A] mb-1 block">Confirm Password</Label>
                          <PasswordInput id="sk-cpw" testId="input-seeker-confirm-password" registration={signUpSeekerForm.register("confirmPassword")} />
                          <FieldError message={signUpSeekerForm.formState.errors.confirmPassword?.message} />
                        </div>

                        <div className="flex justify-center py-1">
                          <TurnstileWidget
                            ref={turnstileRef}
                            action="register"
                            onVerify={(token) => setTurnstileToken(token)}
                            onExpire={() => setTurnstileToken("")}
                          />
                        </div>

                        <Button
                          type="submit"
                          disabled={loading}
                          data-testid="btn-submit-signup-seeker"
                          className="w-full h-11 rounded-xl font-bold text-sm text-[#0F172A] bg-[#FACC15] hover:bg-[#eab308] shadow-md"
                        >
                          {loading ? "Creating account…" : "Create Account"}
                        </Button>

                        <p className="text-center text-xs text-slate-700 pt-1">
                          Already have an account?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("signin");
                              setApiError(null);
                              turnstileRef.current?.reset();
                              setTurnstileToken("");
                            }}
                            data-testid="tab-signin"
                            className="font-bold text-[#CA8A04] hover:underline"
                          >
                            Sign in
                          </button>
                        </p>
                      </form>
                    )}

                    {/* Sign Up — Business Owner & Recruiter */}
                    {activeTab === "signup" && activeAuthRole === "recruiter" && (
                      <form onSubmit={signUpRecruiterForm.handleSubmit(onSignUpRecruiter)} className="space-y-2.5">
                        {[
                          { id: "rc-co", label: "Business / Company Name", placeholder: "Acme Store", field: "companyName", testId: "input-recruiter-company" },
                          { id: "rc-name", label: "Your Name", placeholder: "John Doe", field: "fullName", testId: "input-recruiter-name" },
                          { id: "rc-email", label: "Business Email", placeholder: "you@business.com", field: "email", testId: "input-recruiter-email", type: "email" },
                          { id: "rc-phone", label: "Contact Phone (Optional)", placeholder: "+91 98765 43210", field: "phone", testId: "input-recruiter-phone", type: "tel" },
                          { id: "rc-loc", label: "Business Location", placeholder: "Pune, Maharashtra", field: "location", testId: "input-recruiter-location" },
                        ].map(({ id, label, placeholder, field, testId, type }) => (
                          <div key={id}>
                            <Label htmlFor={id} className="text-xs font-bold text-[#0F172A] mb-1 block">{label}</Label>
                            <Input
                              id={id}
                              type={type ?? "text"}
                              placeholder={placeholder}
                              {...signUpRecruiterForm.register(field as "companyName" | "fullName" | "email" | "location" | "phone")}
                              data-testid={testId}
                              className="bg-white/80 border-white/70 h-9 rounded-xl text-sm"
                            />
                            <FieldError message={signUpRecruiterForm.formState.errors[field as "companyName" | "fullName" | "email" | "location" | "phone"]?.message} />
                          </div>
                        ))}
                        <div>
                          <Label htmlFor="rc-pw" className="text-xs font-bold text-[#0F172A] mb-1 block">Password</Label>
                          <PasswordInput id="rc-pw" testId="input-recruiter-password" registration={signUpRecruiterForm.register("password")} />
                          <FieldError message={signUpRecruiterForm.formState.errors.password?.message} />
                        </div>
                        <div>
                          <Label htmlFor="rc-cpw" className="text-xs font-bold text-[#0F172A] mb-1 block">Confirm Password</Label>
                          <PasswordInput id="rc-cpw" testId="input-recruiter-confirm-password" registration={signUpRecruiterForm.register("confirmPassword")} />
                          <FieldError message={signUpRecruiterForm.formState.errors.confirmPassword?.message} />
                        </div>

                        <div className="flex justify-center py-1">
                          <TurnstileWidget
                            ref={turnstileRef}
                            action="register"
                            onVerify={(token) => setTurnstileToken(token)}
                            onExpire={() => setTurnstileToken("")}
                          />
                        </div>

                        <Button
                          type="submit"
                          disabled={loading}
                          data-testid="btn-submit-signup-recruiter"
                          className="w-full h-11 rounded-xl font-bold text-sm text-white bg-[#0F172A] hover:bg-black shadow-md"
                        >
                          {loading ? "Creating account…" : "Create Business Account"}
                        </Button>

                        <p className="text-center text-xs text-slate-700 pt-1">
                          Already have an account?{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("signin");
                              setApiError(null);
                              turnstileRef.current?.reset();
                              setTurnstileToken("");
                            }}
                            data-testid="tab-signin"
                            className="font-bold text-[#CA8A04] hover:underline"
                          >
                            Sign in
                          </button>
                        </p>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 3 — Success */}
          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", duration: 0.55 }}
              className="flex flex-col items-center text-center px-4"
            >
              <div className="relative mb-8">
                <motion.div
                  animate={{ scale: [1, 1.15, 1], opacity: [0.2, 0.4, 0.2] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="absolute inset-0 rounded-full bg-green-400/30 blur-xl"
                />
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", delay: 0.2, stiffness: 200, damping: 12 }}
                  className="relative w-28 h-28 rounded-full bg-green-500/10 border-2 border-green-500/20 flex items-center justify-center"
                >
                  <CheckCircle2 className="w-14 h-14 text-green-500" strokeWidth={1.5} />
                </motion.div>
              </div>
              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-3xl font-extrabold mb-2"
              >
                {activeTab === "signin" ? "Welcome back" : "You're all set"},{" "}
                <span className="text-primary">{userName}</span>!
              </motion.h2>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.55 }}
                className="text-muted-foreground"
              >
                Taking you to your dashboard…
              </motion.p>
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.7, duration: 1.5, ease: "linear" }}
                style={{ transformOrigin: "left" }}
                className="mt-8 w-48 h-1 rounded-full bg-primary/40"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
