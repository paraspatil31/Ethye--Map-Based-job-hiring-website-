import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import {
  ShieldCheck,
  KeyRound,
  Smartphone,
  LogOut,
  Trash2,
  Activity,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  auth,
  type SessionInfo,
  type SecurityEventInfo,
  type TwoFactorStatus,
} from "@/lib/api";

export function AccountSecurityPanel() {
  const [, navigate] = useLocation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [twoFactorStatus, setTwoFactorStatus] = useState<TwoFactorStatus | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [events, setEvents] = useState<SecurityEventInfo[]>([]);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  // 2FA setup state
  const [setupData, setSetupData] = useState<{
    secret: string;
    otpauthUrl: string;
    qrCodeDataUrl: string;
  } | null>(null);
  const [setupCode, setSetupCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableInput, setDisableInput] = useState("");
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusRes, sessRes, actRes] = await Promise.all([
        auth.getTwoFactorStatus(),
        auth.getSessions(),
        auth.getActivity(20),
      ]);
      setTwoFactorStatus(statusRes);
      setSessions(sessRes.sessions);
      setEvents(actRes.events);
    } catch (err: any) {
      setError(err?.message || "Failed to load security settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await auth.changePassword({
        currentPassword: currentPassword || undefined,
        newPassword,
      });
      setBanner(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to update password.");
    } finally {
      setPwSaving(false);
    }
  };

  const handleStart2FA = async () => {
    setError(null);
    setBanner(null);
    setTwoFactorBusy(true);
    try {
      const res = await auth.setupTwoFactor();
      setSetupData(res);
      setRecoveryCodes(null);
      setSetupCode("");
    } catch (err: any) {
      setError(err?.message || "Could not start 2FA setup.");
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleVerify2FASetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setTwoFactorBusy(true);
    try {
      const res = await auth.verifyTwoFactorSetup(setupCode.trim());
      setSetupData(null);
      setSetupCode("");
      setRecoveryCodes(res.recoveryCodes);
      setBanner("Two-factor authentication is now enabled. Save your recovery codes!");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Invalid authenticator code.");
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disableInput.trim()) return;
    setError(null);
    setBanner(null);
    setTwoFactorBusy(true);
    try {
      await auth.disableTwoFactor(
        twoFactorStatus?.hasPassword
          ? { password: disableInput }
          : { code: disableInput.trim() }
      );
      setDisableInput("");
      setRecoveryCodes(null);
      setBanner("Two-factor authentication has been disabled.");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Could not disable 2FA.");
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleRevokeSession = async (id: string, isCurrent: boolean) => {
    setError(null);
    setBanner(null);
    try {
      await auth.revokeSession(id);
      if (isCurrent) {
        navigate("/auth");
        return;
      }
      setBanner("Session revoked.");
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to revoke session.");
    }
  };

  const handleLogoutAll = async () => {
    setError(null);
    try {
      await auth.logoutAll();
      navigate("/auth");
    } catch (err: any) {
      setError(err?.message || "Failed to sign out all devices.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-600 gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading security settings…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {banner}
        </div>
      )}

      {/* Two-Factor Authentication */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Two-Factor Authentication (TOTP)</h2>
              <p className="text-xs text-slate-500">
                Protect your account with an authenticator app and single-use recovery codes.
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
              twoFactorStatus?.totpEnabled
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {twoFactorStatus?.totpEnabled ? "Enabled" : "Off"}
          </span>
        </div>

        {!twoFactorStatus?.totpEnabled && !setupData && (
          <Button
            type="button"
            onClick={handleStart2FA}
            disabled={twoFactorBusy}
            className="bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] font-bold"
          >
            Enable Authenticator 2FA
          </Button>
        )}

        {setupData && (
          <form onSubmit={handleVerify2FASetup} className="space-y-4 border-t border-slate-100 pt-4">
            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <img
                src={setupData.qrCodeDataUrl}
                alt="2FA QR Code"
                className="w-40 h-40 rounded-xl border border-slate-200 p-2 bg-white"
              />
              <div className="space-y-2 flex-1">
                <p className="text-xs text-slate-600">
                  Scan this QR code with Google Authenticator, Authy, or 1Password, or enter the secret key manually:
                </p>
                <div className="flex items-center gap-2">
                  <code className="text-xs bg-slate-100 px-2.5 py-1.5 rounded-lg font-mono select-all">
                    {setupData.secret}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(setupData.secret);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 1500);
                    }}
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </Button>
                </div>
              </div>
            </div>
            <div className="flex gap-2 items-end max-w-sm">
              <div className="flex-1">
                <Label htmlFor="setup-totp-code" className="text-xs font-semibold">
                  Enter 6-digit code to confirm
                </Label>
                <Input
                  id="setup-totp-code"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  placeholder="123456"
                  required
                />
              </div>
              <Button type="submit" disabled={twoFactorBusy}>
                Verify & Enable
              </Button>
            </div>
          </form>
        )}

        {recoveryCodes && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
            <p className="text-xs font-bold text-amber-900">
              Save these single-use recovery codes in a safe place (shown once):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              {recoveryCodes.map((rc) => (
                <div key={rc} className="bg-white border border-amber-200 rounded-md px-2 py-1 text-center">
                  {rc}
                </div>
              ))}
            </div>
          </div>
        )}

        {twoFactorStatus?.totpEnabled && (
          <form onSubmit={handleDisable2FA} className="flex flex-col sm:flex-row gap-2 items-end border-t border-slate-100 pt-4">
            <div className="flex-1 w-full">
              <Label htmlFor="disable-2fa-input" className="text-xs text-slate-600">
                {twoFactorStatus.hasPassword
                  ? "Enter current password to disable 2FA"
                  : "Enter authenticator or recovery code to disable 2FA"}
              </Label>
              <Input
                id="disable-2fa-input"
                type={twoFactorStatus.hasPassword ? "password" : "text"}
                value={disableInput}
                onChange={(e) => setDisableInput(e.target.value)}
                required
              />
            </div>
            <Button type="submit" variant="outline" disabled={twoFactorBusy}>
              Disable 2FA
            </Button>
            <span className="text-xs text-slate-500 sm:ml-2">
              {twoFactorStatus.recoveryCodesRemaining} recovery codes left
            </span>
          </form>
        )}
      </section>

      {/* Change Password */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Change Password</h2>
            <p className="text-xs text-slate-500">
              Updating your password signs out all other active devices.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="grid gap-3 max-w-md">
          {twoFactorStatus?.hasPassword && (
            <div>
              <Label htmlFor="curr-pw" className="text-xs font-semibold">Current Password</Label>
              <Input
                id="curr-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
          )}
          <div>
            <Label htmlFor="new-pw" className="text-xs font-semibold">New Password</Label>
            <Input
              id="new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="conf-pw" className="text-xs font-semibold">Confirm New Password</Label>
            <Input
              id="conf-pw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={pwSaving} className="w-fit">
            {pwSaving ? "Updating…" : "Update Password"}
          </Button>
        </form>
      </section>

      {/* Active Sessions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-slate-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Active Sessions</h2>
              <p className="text-xs text-slate-500">Devices currently signed in to your account.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={handleLogoutAll} className="gap-1.5">
              <LogOut className="w-3.5 h-3.5" /> Sign out all devices
            </Button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No active sessions found.</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {s.deviceLabel || s.platform || "Web browser"}
                    </span>
                    {s.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    IP: {s.ip || "Unknown"} · Last active: {new Date(s.lastUsedAt).toLocaleString()}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleRevokeSession(s.id, s.isCurrent)}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recent Security & Login Activity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Security Activity</h2>
            <p className="text-xs text-slate-500">Sign-ins, password updates, and 2FA events.</p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {events.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No recent activity recorded.</p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{ev.eventType.replace(/_/g, " ")}</span>
                  <span className="text-slate-500 ml-2">IP: {ev.ip || "Unknown"}</span>
                </div>
                <span className="text-slate-400">{new Date(ev.createdAt).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
