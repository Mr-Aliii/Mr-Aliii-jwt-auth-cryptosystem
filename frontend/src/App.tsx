/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { 
  Key, LogOut, RefreshCw, HelpCircle, Eye, ShieldAlert,
  Terminal, ShieldCheck, UserCheck, Activity, Database, Sparkles, Check, Flame
} from 'lucide-react';
import { User, ApiLogEntry } from './types';
import LoginForm from './components/LoginForm';
import JwtInspector from './components/JwtInspector';
import ApiPlayground from './components/ApiPlayground';
import LogAuditor from './components/LogAuditor';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [devMode, setDevMode] = useState<boolean>(true);
  const [logs, setLogs] = useState<ApiLogEntry[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'visual' | 'playground' | 'logs'>('visual');
  const [showExplanation, setShowExplanation] = useState(true);

  // Maintain initial load state to check if user has active cookie session on boot
  const initialCheckDone = useRef(false);

  // Fetch logs from Node backend
  const fetchLogs = async () => {
    try {
      const response = await fetch('/api/debug/logs');
      if (response.ok) {
        const data = await response.json();
        setLogs(data);
      }
    } catch (e) {
      console.error("Failed to query activity logs:", e);
    }
  };

  // Check if user is already logged in (retrieve access token silently via refresh token on app mount)
  const checkActiveSession = async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devMode })
      });

      if (response.ok) {
        const data = await response.json();
        setAccessToken(data.accessToken);

        // Safe decode email and role to reconstruct logged-in user profile
        const parts = data.accessToken.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(window.atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          setUser({
            id: payload.sub,
            email: payload.email,
            role: payload.role,
            createdAt: new Date().toISOString()
          });
        }
      }
    } catch (e) {
      console.log("No previous session found.");
    } finally {
      fetchLogs();
    }
  };

  // Silent Refresh mechanism
  const handleTokenRefresh = async (): Promise<string | null> => {
    setIsRefreshing(true);
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devMode })
      });

      if (response.ok) {
        const data = await response.json();
        setAccessToken(data.accessToken);

        const parts = data.accessToken.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(window.atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
          setUser(prev => prev ? {
            ...prev,
            id: payload.sub,
            email: payload.email,
            role: payload.role
          } : {
            id: payload.sub,
            email: payload.email,
            role: payload.role,
            createdAt: new Date().toISOString()
          });
        }
        fetchLogs();
        return data.accessToken;
      } else {
        // Refresh token invalid or missing, clear memory session
        setAccessToken(null);
        setUser(null);
        setTimeLeft(null);
        fetchLogs();
        return null;
      }
    } catch (e) {
      console.error("Token refresh network err:", e);
      return null;
    } finally {
      setIsRefreshing(false);
    }
  };

  // Corrupt/Simulate local access token expiry
  const handleCorruptToken = () => {
    if (!accessToken) return;
    const parts = accessToken.split('.');
    if (parts.length === 3) {
      // Create a claim payload with an 'exp' in the past (e.g. year 2000)
      const mockPayload = {
        sub: user?.id || "u_expired",
        email: user?.email || "expired@user.com",
        role: user?.role || "user",
        exp: Math.floor(Date.now() / 1000) - 3600 // 1 hour ago
      };
      const base64Payload = window.btoa(JSON.stringify(mockPayload))
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
      
      const expiredMockToken = `${parts[0]}.${base64Payload}.${parts[2]}`;
      setAccessToken(expiredMockToken);
      fetchLogs();
    }
  };

  // Perform full session logout
  const handleLogout = async () => {
    setIsRefreshing(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error(e);
    } finally {
      setAccessToken(null);
      setUser(null);
      setTimeLeft(null);
      fetchLogs();
      setIsRefreshing(false);
    }
  };

  const handleResetDatabase = async () => {
    try {
      const resp = await fetch('/api/debug/reset-db', { method: 'POST' });
      if (resp.ok) {
        setAccessToken(null);
        setUser(null);
        setTimeLeft(null);
        fetchLogs();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Hook periodic logs polling + auto checker on mount
  useEffect(() => {
    if (!initialCheckDone.current) {
      initialCheckDone.current = true;
      checkActiveSession();
    }

    const interval = setInterval(() => {
      fetchLogs();
    }, 4500);

    return () => clearInterval(interval);
  }, []);

  // Countdown timer calculation derived from the active Access Token's exp claim
  useEffect(() => {
    if (!accessToken) {
      setTimeLeft(null);
      return;
    }

    const parts = accessToken.split('.');
    if (parts.length !== 3) {
      setTimeLeft(null);
      return;
    }

    let intervalId: any;

    try {
      const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64Url));

      if (payload.exp) {
        const updateCountdown = () => {
          const now = Date.now() / 1000;
          const remaining = Math.max(0, Math.floor(payload.exp - now));
          setTimeLeft(remaining);

          if (remaining <= 0) {
            clearInterval(intervalId);
          }
        };

        updateCountdown();
        intervalId = setInterval(updateCountdown, 1000);
      }
    } catch (e) {
      console.error(e);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [accessToken]);

  // Compute Access Token bar percentage
  const getTokenProgress = () => {
    if (timeLeft === null) return 0;
    const maxTime = devMode ? 30 : 15 * 60; // 30s vs 15 min
    return (timeLeft / maxTime) * 100;
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-850 selection:bg-indigo-100 selection:text-indigo-900 flex flex-col justify-between" id="app_root">
      
      {/* Top Navigation banner / Global Header bar */}
      <header className="px-6 py-4 border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-50 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl shadow-sm">
            <Key className="w-5 h-5 animate-pulse" id="jwt-key" />
          </div>
          <div>
            <h1 className="font-bold tracking-tight text-slate-900 text-base">JWT REST Cryptosystem</h1>
            <p className="text-[11px] text-slate-400 font-mono font-bold uppercase tracking-wider">React v19 + Node/Express (Stateless Auths)</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowExplanation((prev: boolean) => !prev)}
            className="text-xs text-slate-600 hover:text-slate-950 flex items-center gap-1.5 bg-white border border-slate-200 shadow-sm px-4 py-2 rounded-xl hover:bg-slate-50 transition cursor-pointer font-semibold"
          >
            <HelpCircle className="w-4 h-4 text-slate-500" />
            <span>{showExplanation ? "Hide Info" : "Aesthetic Architecture Documentation"}</span>
          </button>
        </div>
      </header>

      {/* Main Grid Content Wrapper */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-8 flex flex-col gap-6">
        
        {/* Dynamic Architectural Overview Description */}
        {showExplanation && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm relative overflow-hidden transition-all duration-300">
            <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 bg-indigo-150/15 w-48 h-48 rounded-full blur-3xl pointer-events-none"></div>
            
            <div className="flex items-center gap-2 text-indigo-650 font-bold text-xs mb-3.5 tracking-wider uppercase">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              <span>Production-Grade Architecture Specification</span>
            </div>

            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 mb-4">
              Secure Refresh Token Rotation (RTR) & Custom JWT Lifespans
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-slate-600 text-xs md:text-sm leading-relaxed">
              <div className="space-y-2 border-r border-slate-100 pr-4 last:border-0">
                <h4 className="font-bold text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  1. Stateless Bearer Tokens
                </h4>
                <p className="text-[12px] text-slate-500 font-medium">
                  Access Tokens are passed inside the <code className="text-slate-800 font-mono font-bold bg-slate-50 px-1 py-0.5 rounded border border-slate-200">Authorization: Bearer &lt;JWT&gt;</code> header. The server verifies signatures statelessly without checking databases, providing maximum scale and minimal latency.
                </p>
              </div>
              <div className="space-y-2 border-r border-slate-100 pr-4 last:border-0">
                <h4 className="font-bold text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                  2. Cross-Site Scripting Guard
                </h4>
                <p className="text-[12px] text-slate-500 font-medium">
                  The Refresh Token is isolated in a secure, <span className="text-indigo-600 font-bold">HttpOnly Cookie</span> inaccessible to JavaScript. This isolates token compromise vectors completely against malicious browser extensions or injects.
                </p>
              </div>
              <div className="space-y-2 last:border-0">
                <h4 className="font-bold text-slate-800 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-violet-500"></span>
                  3. Token Rotation (RTR)
                </h4>
                <p className="text-[12px] text-slate-500 font-medium">
                  Whenever the access token expires, a silent request exchanged with the server revokes the old refresh token, registers a new one, and returns a new Access claim, neutralizing replay leaks.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Dashboard Frame Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start flex-1">
          
          {/* LEFT COLUMN: User session panel / login system (lg:col-span-4) */}
          <div className="lg:col-span-4 space-y-6">
            
            {!user ? (
              // Unauthenticated Login view
              <LoginForm 
                onAuthSuccess={(token, usr) => {
                  setAccessToken(token);
                  setUser(usr);
                }} 
                devMode={devMode}
                setDevMode={setDevMode}
                onServerActionOccurred={fetchLogs}
              />
            ) : (
              // Authenticated Dashboard Control panel
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shadow-sm">
                      {user.email.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-800 max-w-[150px] truncate" title={user.email}>
                        {user.email}
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1 mt-1.5 ${
                        user.role === 'admin' 
                          ? 'bg-rose-50 text-rose-700 border border-rose-105' 
                          : user.role === 'moderator' 
                          ? 'bg-amber-50 text-amber-700 border border-amber-105' 
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-105'
                      }`}>
                        <UserCheck className="w-3.5 h-3.5" />
                        {user.role}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleLogout}
                    disabled={isRefreshing}
                    title="Terminate current session"
                    className="p-2 text-slate-500 hover:text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 shadow-sm rounded-xl transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>

                {/* Token Expiration Visual Countdown block */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                      <Activity className="text-indigo-600 w-3.5 h-3.5" />
                      <span>Access Token Lifespan</span>
                    </span>
                    <span className={`font-mono text-xs font-bold ${
                      timeLeft === null ? 'text-slate-400' :
                      timeLeft <= 5 ? 'text-rose-600 animate-pulse font-extrabold' : 'text-emerald-600'
                    }`}>
                      {timeLeft === null ? 'Inactive' :
                       timeLeft === 0 ? 'EXPIRED' : `${timeLeft}s remaining`}
                    </span>
                  </div>

                  {/* Progressive indicator bar */}
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/60">
                    <div 
                      className={`h-full transition-all duration-1000 rounded-full ${
                        timeLeft === null ? 'w-0' :
                        timeLeft === 0 ? 'w-0' :
                        timeLeft <= 5 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${timeLeft !== null && timeLeft > 0 ? getTokenProgress() : 0}%` }}
                    />
                  </div>

                  {/* Informational state details */}
                  <div className="text-[10px] text-slate-400 flex justify-between font-bold">
                    <span>Issued Statelessly</span>
                    <span>Format: Compact JWT</span>
                  </div>
                </div>

                {/* Session Testing Admin Panel Actions */}
                <div className="bg-slate-50/50 p-5 border border-slate-200/80 rounded-2xl space-y-4">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Interactive Simulators
                  </div>

                  <div className="space-y-2.5">
                    {/* Manual Token Refresh */}
                    <button
                      onClick={handleTokenRefresh}
                      disabled={isRefreshing}
                      className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white transition text-xs font-semibold py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-sm active:translate-y-[1px]"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      <span>Manual Silent Refresh (Rotate)</span>
                    </button>

                    {/* Expire Access Token */}
                    <button
                      onClick={handleCorruptToken}
                      title="Set token expiration to a past year date"
                      className="w-full bg-rose-50 hover:bg-rose-100/80 text-rose-750 border border-rose-200 transition text-xs font-bold py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 cursor-pointer active:translate-y-[1px]"
                    >
                      <Flame className="w-3.5 h-3.5 text-rose-650" />
                      <span>Set Expiry Claim to Year 2000</span>
                    </button>
                  </div>

                  <p className="text-[10px] text-slate-400 leading-relaxed font-semibold">
                    💡 <span className="text-slate-500 font-bold">Test Refresh Flow:</span> Click &ldquo;Set Expiry Claim&rdquo; to manually trigger expiration. Then try querying any REST endpoint on the right. Your client interceptor will immediately recognize the failure, query <span className="text-indigo-600 underline">POST /auth/refresh</span> to get a rotated token, and fulfill the API check silently!
                  </p>
                </div>
              </div>
            )}

            {/* Sub-system Stats Dock */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 text-xs space-y-3 shadow-sm">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">JWT Cryptography specs</div>
              <div className="space-y-1.5 text-slate-550 font-mono text-[11px] font-semibold">
                <div className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0">
                  <span>Signature Mode:</span>
                  <span className="text-slate-800 font-bold">HS256 (HMAC SHA-256)</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0">
                  <span>Hashed with:</span>
                  <span className="text-slate-800 font-bold">bcryptjs (Factor 10)</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0">
                  <span>Refresh strategy:</span>
                  <span className="text-rose-650 font-bold">Rotation (One-use)</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0">
                  <span>Transport mechanism:</span>
                  <span className="text-indigo-600 font-extrabold">HttpOnly Cookie</span>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMNS: Main inspection dashboard workspace (lg:col-span-8) */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Navigational Tabs Selector inside Workspace */}
            <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-[1px]" id="workspace_tab_bar">
              <button
                onClick={() => setActiveWorkspaceTab('visual')}
                className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition select-none cursor-pointer ${
                  activeWorkspaceTab === 'visual'
                    ? 'border-indigo-600 text-indigo-700 font-bold bg-white rounded-t-xl border-x border-t border-slate-200'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-200'
                }`}
              >
                <Eye className="w-4 h-4" />
                <span>JWT Token Inspector</span>
              </button>
              
              <button
                onClick={() => setActiveWorkspaceTab('playground')}
                className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition select-none cursor-pointer ${
                  activeWorkspaceTab === 'playground'
                    ? 'border-indigo-600 text-indigo-700 font-bold bg-white rounded-t-xl border-x border-t border-slate-200'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-200'
                }`}
              >
                <Terminal className="w-4 h-4" />
                <span>REST API Playground</span>
              </button>

              <button
                onClick={() => setActiveWorkspaceTab('logs')}
                className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition select-none cursor-pointer ${
                  activeWorkspaceTab === 'logs'
                    ? 'border-indigo-600 text-indigo-700 font-bold bg-white rounded-t-xl border-x border-t border-slate-200'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-200'
                }`}
              >
                <Activity className="w-4 h-4" />
                <span>System Audits & DB</span>
              </button>
            </div>

            {/* Dynamic Workspace Workspace View switcher */}
            <div className="transition-all duration-200">
              
              {activeWorkspaceTab === 'visual' && (
                <JwtInspector token={accessToken} />
              )}

              {activeWorkspaceTab === 'playground' && (
                <ApiPlayground 
                  accessToken={accessToken} 
                  devMode={devMode}
                  onRefreshTriggered={handleTokenRefresh}
                  onServerActionOccurred={fetchLogs}
                />
              )}

              {activeWorkspaceTab === 'logs' && (
                <LogAuditor 
                  logs={logs} 
                  onRefreshLogs={fetchLogs} 
                  onResetDatabase={handleResetDatabase}
                />
              )}

            </div>

          </div>

        </div>

      </main>

      {/* Elegant minimalist footer */}
      <footer className="border-t border-slate-200 py-6 mt-12 bg-white text-center text-xs text-slate-500 font-medium">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>This JWT Authentication sandbox runs full-stack inside Google Cloud. Credentials are fully hashed on the server using indexable salt standards.</p>
          <div className="flex gap-4 font-bold font-mono text-[10px]">
            <span className="text-indigo-600">HttpOnly: Strict</span>
            <span className="text-emerald-600">Bcrypt: Active</span>
            <span className="text-amber-600">RTR: Activated</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
