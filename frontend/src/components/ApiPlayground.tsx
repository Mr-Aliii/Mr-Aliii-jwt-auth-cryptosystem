/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Send, Terminal, Loader2, ShieldCheck, ShieldAlert, KeyRound } from 'lucide-react';

interface ConsoleLine {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'outgoing';
  text: string;
}

interface ApiPlaygroundProps {
  accessToken: string | null;
  devMode: boolean;
  onRefreshTriggered: () => Promise<string | null>;
  onServerActionOccurred: () => void;
}

export default function ApiPlayground({
  accessToken,
  devMode,
  onRefreshTriggered,
  onServerActionOccurred
}: ApiPlaygroundProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const [lastResponse, setLastResponse] = useState<any>(null);
  const [lastResponseStatus, setLastResponseStatus] = useState<{ code: number; text: string } | null>(null);
  const [autoRefreshActive, setAutoRefreshActive] = useState<boolean>(true);

  const logToConsole = (type: ConsoleLine['type'], text: string) => {
    const newLine: ConsoleLine = {
      id: "line_" + Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      type,
      text
    };
    setConsoleLines(prev => [newLine, ...prev]);
  };

  const clearConsole = () => {
    setConsoleLines([]);
    setLastResponse(null);
    setLastResponseStatus(null);
  };

  const handleApiCall = async (endpoint: string, expectedRoles: string[]) => {
    setLoading(endpoint);
    setLastResponse(null);
    setLastResponseStatus(null);

    const fullUrl = `${endpoint}`;
    
    logToConsole('outgoing', `HTTP GET ${fullUrl} (Requirements: ${expectedRoles.join(', ') || 'None'})`);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (accessToken) {
      const truncatedToken = accessToken.substring(0, 15) + "..." + accessToken.substring(accessToken.length - 12);
      headers['Authorization'] = `Bearer ${accessToken}`;
      logToConsole('info', `Header Attached - Authorization: Bearer ${truncatedToken}`);
    } else {
      logToConsole('warning', `No Access Token found in memory. Mounting request without Authorization headers.`);
    }

    try {
      let response = await fetch(fullUrl, { headers });
      let statusCode = response.status;
      let statusText = response.statusText;
      let data: any = null;

      try {
        data = await response.json();
      } catch (err) {
        // No json response
      }

      logToConsole(
        statusCode >= 200 && statusCode < 300 ? 'success' : 'error',
        `Server Response: ${statusCode} ${statusText}`
      );

      // Token Expired Intercept Handler
      if (statusCode === 401 && data && data.code === 'TOKEN_EXPIRED') {
        logToConsole('warning', `AXIOS INTERCEPT: Access Token expired (401 code TOKEN_EXPIRED). Locking outgoing requests.`);

        if (autoRefreshActive) {
          logToConsole('info', `Attempting Silent Token Refresh Flow (/api/auth/refresh)...`);
          
          const newAccessToken = await onRefreshTriggered();
          
          if (newAccessToken) {
            logToConsole('success', `Silent Refresh SUCCESS! New Access Token stored in React memory.`);
            logToConsole('info', `Retrying original request with brand new Token...`);

            // Retry!
            const retryHeaders: Record<string, string> = {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${newAccessToken}`
            };

            const retryResponse = await fetch(fullUrl, { headers: retryHeaders });
            statusCode = retryResponse.status;
            statusText = retryResponse.statusText;
            
            try {
              data = await retryResponse.json();
            } catch (err) {}

            logToConsole(
              statusCode >= 200 && statusCode < 300 ? 'success' : 'error',
              `Retry Server Response: ${statusCode} ${statusText}`
            );
          } else {
            logToConsole('error', `Silent Refresh FAILED. Session is invalid. Redirecting login...`);
          }
        } else {
          logToConsole('warning', `Silent Refresh disabled. Refusing auto-re-authentication. Payload remains locked.`);
        }
      }

      setLastResponse(data);
      setLastResponseStatus({ code: statusCode, text: statusText });
      onServerActionOccurred(); // Refresh visual auditor dashboard
    } catch (err: any) {
      logToConsole('error', `Network connection failed: ${err.message}`);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-full shadow-sm">
      
      {/* Playground Header */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-indigo-600" />
          <h3 className="font-bold text-slate-800 text-sm">Role-Based Authorization Sandbox</h3>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-slate-700 select-none font-semibold">
            <input
              type="checkbox"
              checked={autoRefreshActive}
              onChange={(e) => setAutoRefreshActive(e.target.checked)}
              className="rounded bg-slate-50 border-slate-300 text-indigo-600 focus:ring-indigo-500/10 w-4.5 h-4.5 cursor-pointer"
            />
            <span>Silently Refresh Tokens (Axios Interception)</span>
          </label>
        </div>
      </div>

      {/* Main Container */}
      <div className="p-6 flex-1 flex flex-col md:grid md:grid-cols-2 gap-6 overflow-auto">
        
        {/* Left Side: Buttons */}
        <div className="flex flex-col gap-4">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            1. Query Protected REST APIs
          </div>

          <p className="text-xs text-slate-400 leading-normal -mt-1">
            Click these routes below to request secure content. Notice how the server regulates permission depending on the user claims inside the signed JWT.
          </p>

          <div className="space-y-3 mt-1">
            
            {/* Route 1: Public endpoint */}
            <div className="border border-slate-200/70 bg-slate-50/40 p-3.5 rounded-xl flex flex-col gap-2 transition hover:bg-slate-50 hover:shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-700 font-mono">GET /api/public/data</span>
                <span className="text-[10px] bg-slate-155 text-slate-600 border border-slate-200 font-bold px-2 py-0.5 rounded-md">
                  Public
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Accessible globally without passing any headers or secrets.
              </div>
              <button
                onClick={() => handleApiCall('/api/public/data', [])}
                disabled={loading !== null}
                className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white transition text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:translate-y-[1px]"
              >
                {loading === '/api/public/data' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Fetch Public Data</span>
              </button>
            </div>

            {/* Route 2: User protected endpoint */}
            <div className="border border-slate-200/70 bg-slate-50/40 p-3.5 rounded-xl flex flex-col gap-2 transition hover:bg-slate-50 hover:shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-indigo-400 font-mono">GET /api/protected/user</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold px-2 py-0.5 rounded-md">
                  User + Mod + Admin
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Requires a validated JWT in the Auth header. Any role permission.
              </div>
              <button
                onClick={() => handleApiCall('/api/protected/user', ['user', 'moderator', 'admin'])}
                disabled={loading !== null}
                className="w-full bg-indigo-600 hover:bg-indigo-550 disabled:opacity-50 text-white transition text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-indigo-100 active:translate-y-[1px]"
              >
                {loading === '/api/protected/user' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Request Authenticated Data</span>
              </button>
            </div>

            {/* Route 3: Moderator protected endpoint */}
            <div className="border border-slate-200/70 bg-slate-50/40 p-3.5 rounded-xl flex flex-col gap-2 transition hover:bg-slate-50 hover:shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-amber-500 font-mono">GET /api/protected/moderator</span>
                <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-100 font-semibold px-2 py-0.5 rounded-md">
                  Mod + Admin Only
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Requires claims check: User must hold role `moderator` or `admin`.
              </div>
              <button
                onClick={() => handleApiCall('/api/protected/moderator', ['moderator', 'admin'])}
                disabled={loading !== null}
                className="w-full bg-amber-600 hover:bg-amber-550 border border-amber-500/30 disabled:opacity-50 text-white transition text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-amber-100 active:translate-y-[1px]"
              >
                {loading === '/api/protected/moderator' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Query Moderator Workspace</span>
              </button>
            </div>

            {/* Route 4: Admin protected endpoint */}
            <div className="border border-slate-200/70 bg-slate-50/40 p-3.5 rounded-xl flex flex-col gap-2 transition hover:bg-slate-50 hover:shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-rose-500 font-mono">GET /api/protected/admin</span>
                <span className="text-[10px] bg-rose-50 text-rose-750 border border-rose-100 font-semibold px-2 py-0.5 rounded-md">
                  Admin Only
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Strict Admin restriction. Completely locked off from standard accounts.
              </div>
              <button
                onClick={() => handleApiCall('/api/protected/admin', ['admin'])}
                disabled={loading !== null}
                className="w-full bg-rose-600 hover:bg-rose-500 border border-rose-500/30 disabled:opacity-50 text-white transition text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-rose-100 active:translate-y-[1px]"
              >
                {loading === '/api/protected/admin' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Unlock Master Console</span>
              </button>
            </div>

          </div>
        </div>

        {/* Right Side: Visual Output Console */}
        <div className="flex flex-col h-full gap-3 overflow-hidden">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-widest flex justify-between items-center">
            <span>2. Interactive Network Logs</span>
            <button
              onClick={clearConsole}
              className="text-[10px] text-indigo-600 hover:text-indigo-800 hover:underline transition uppercase font-bold cursor-pointer"
            >
              Clear Logs
            </button>
          </div>

          {/* Sandbox Console panel */}
          <div className="flex-1 bg-slate-900 rounded-xl p-3.5 font-mono text-[11px] leading-snug overflow-y-auto border border-slate-800 flex flex-col gap-1.5 h-[230px] md:h-auto min-h-[150px] text-slate-300 shadow-inner">
            {consoleLines.length === 0 ? (
              <div className="text-slate-600 text-center my-auto italic select-none">
                <Terminal className="w-6 h-6 mx-auto mb-1.5 text-slate-850" />
                Console idle. Click endpoints on the left to fire authorized requests.
              </div>
            ) : (
              consoleLines.map(line => (
                <div key={line.id} className="flex gap-2 items-start text-left shrink-0">
                  <span className="text-[10px] text-slate-500 font-light select-none whitespace-nowrap pt-0.5">
                    [{line.timestamp}]
                  </span>
                  <p className={`break-all ${
                    line.type === 'outgoing' ? 'text-indigo-300 font-semibold' :
                    line.type === 'success' ? 'text-emerald-400' :
                    line.type === 'warning' ? 'text-amber-400' :
                    line.type === 'error' ? 'text-rose-400 font-bold' : 'text-slate-400'
                  }`}>
                    {line.type === 'outgoing' ? '➔ ' : line.type === 'success' ? '✔ ' : line.type === 'warning' ? '⚠ ' : line.type === 'error' ? '✘ ' : '  '}
                    {line.text}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Last Response JSON */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 h-[180px] shrink-0 flex flex-col justify-between overflow-auto shadow-inner">
            <div>
              <div className="flex justify-between items-center border-b border-slate-800 pb-1.5 mb-1.5 text-[10px] text-slate-500 font-semibold tracking-wider font-mono uppercase">
                <span>Last Response Body</span>
                {lastResponseStatus && (
                  <span className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
                    lastResponseStatus.code >= 200 && lastResponseStatus.code < 300
                      ? 'bg-emerald-500/10 text-emerald-400 font-bold'
                      : lastResponseStatus.code === 401
                      ? 'bg-amber-500/10 text-amber-400 font-bold'
                      : 'bg-rose-500/10 text-rose-400 font-bold'
                  }`}>
                    {lastResponseStatus.code === 200 && <ShieldCheck className="w-3 h-3" />}
                    {lastResponseStatus.code !== 200 && <ShieldAlert className="w-3 h-3" />}
                    {lastResponseStatus.code} {lastResponseStatus.text}
                  </span>
                )}
              </div>
              
              {lastResponse ? (
                <pre className="font-mono text-[10px] text-indigo-300 overflow-x-auto select-all leading-normal">
                  {JSON.stringify(lastResponse, null, 2)}
                </pre>
              ) : (
                <div className="text-[10px] font-mono text-slate-650 italic select-none mt-2">
                  No payload received. Send an API request above.
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
