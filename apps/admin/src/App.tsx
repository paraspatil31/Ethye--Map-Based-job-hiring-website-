import { useState } from "react";
import { useAdminAuth } from "./context/AuthContext.js";
import { Navbar } from "./components/Navbar.js";
import { ReauthModal } from "./components/ReauthModal.js";
import { LoginPage } from "./pages/LoginPage.js";
import { DashboardPage } from "./pages/DashboardPage.js";
import { ReportsPage } from "./pages/ReportsPage.js";
import { JobsPage } from "./pages/JobsPage.js";
import { UsersPage } from "./pages/UsersPage.js";
import { AuditLogPage } from "./pages/AuditLogPage.js";
import { CampaignsPage } from "./pages/CampaignsPage.js";
import { ModerationPage } from "./pages/ModerationPage.js";
import { Shield } from "lucide-react";

export function App() {
  const { user, isAuthenticated, isLoading } = useAdminAuth();
  const [activeTab, setActiveTab] = useState("dashboard");

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-100">
        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mb-4">
          <Shield className="w-6 h-6 animate-pulse" />
        </div>
        <p className="text-xs text-slate-400 font-medium">Validating administrative session...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-indigo-500/30 selection:text-indigo-200">
      <Navbar currentTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === "dashboard" && <DashboardPage onNavigate={setActiveTab} />}
        {activeTab === "reports" && <ReportsPage />}
        {activeTab === "jobs" && <JobsPage />}
        {activeTab === "moderation" && <ModerationPage />}
        {activeTab === "users" && <UsersPage />}
        {activeTab === "campaigns" && <CampaignsPage />}
        {activeTab === "audit" && <AuditLogPage />}
      </main>

      <footer className="border-t border-slate-900 py-4 px-6 text-center text-[11px] text-slate-600">
        Ethya Administrative Backoffice • Strict 15-minute access sessions with 8-hour maximum boundary • Audit logging active
      </footer>

      {/* Global Elevation Reauth Modal */}
      <ReauthModal />
    </div>
  );
}
export default App;
