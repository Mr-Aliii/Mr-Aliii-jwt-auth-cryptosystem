/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Database, Activity, RefreshCw, UserCheck, Trash2, Calendar, ClipboardList } from 'lucide-react';
import { ApiLogEntry, User } from '../types';

interface LogAuditorProps {
  logs: ApiLogEntry[];
  onRefreshLogs: () => void;
  onResetDatabase: () => Promise<void>;
}

export default function LogAuditor({ logs, onRefreshLogs, onResetDatabase }: LogAuditorProps) {
  const [activeTab, setActiveTab] = useState<'logs' | 'database'>('logs');
  const [dbUsers, setDbUsers] = useState<User[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchDbUsers = async () => {
    try {
      const resp = await fetch('/api/debug/users');
      if (resp.ok) {
        const data = await resp.json();
        setDbUsers(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    onRefreshLogs();
    await fetchDbUsers();
    setTimeout(() => {
      setIsRefreshing(false);
    }, 450);
  };

  const handleReset = async () => {
    if (window.confirm("Are you sure you want to reset the in-memory database? All newly registered users and logs will be deleted and reset to the default seeded users.")) {
      await onResetDatabase();
      await fetchDbUsers();
    }
  };

  useEffect(() => {
    fetchDbUsers();
    const interval = setInterval(() => {
      fetchDbUsers();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const getLogColorClass = (type: ApiLogEntry['type']) => {
    switch (type) {
      case 'login':
      case 'signup':
        return 'bg-emerald-50 border-emerald-100/85 text-emerald-900';
      case 'refresh_success':
        return 'bg-violet-50 border-violet-100/85 text-violet-900';
      case 'api_success':
        return 'bg-blue-55/40 border-blue-100/85 text-blue-900';
      case 'token_expired':
        return 'bg-amber-50/80 border-amber-100/85 text-amber-900';
      case 'api_denied':
      case 'refresh_failed':
        return 'bg-rose-50 border-rose-150 text-rose-900 font-semibold';
      default:
        return 'bg-slate-50 border-slate-200 text-slate-700';
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm h-full flex flex-col">
      
      {/* Tab Select & Actions Header */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center flex-wrap gap-3">
        <div className="flex bg-slate-200/60 p-1 rounded-xl border border-slate-200/50 text-xs">
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition ${
              activeTab === 'logs'
                ? 'bg-white text-indigo-600 border border-slate-200/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Activity className="w-4 h-4 text-indigo-500" />
            <span>Server Request Audits</span>
          </button>
          <button
            onClick={() => setActiveTab('database')}
            className={`px-4.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition ${
              activeTab === 'database'
                ? 'bg-white text-indigo-600 border border-slate-200/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Database className="w-4 h-4 text-indigo-500" />
            <span>Active DB Registry</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualRefresh}
            title="Force refresh status logs"
            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 bg-white border border-slate-200 shadow-sm rounded-lg hover:border-slate-350 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleReset}
            title="Reset DB state"
            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 bg-white border border-slate-200 shadow-sm rounded-lg hover:border-slate-350 transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-rose-500" />
            <span className="hidden sm:inline text-[11px]">Reset Database</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="p-6 flex-1 overflow-auto">
        
        {/* Tab logs: Server event stream */}
        {activeTab === 'logs' && (
          <div className="flex flex-col gap-4 h-full justify-between">
            <div className="space-y-3 flex-1">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2 mb-2">
                <ClipboardList className="w-4.5 h-4.5 text-slate-400" />
                <span>Express Server Request Logs</span>
              </div>

              {logs.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  No requests intercepted yet. Fill out forms or query routes to stream logs.
                </div>
              ) : (
                <div className="space-y-3 max-h-[400px] lg:max-h-[500px] overflow-y-auto pr-1">
                  {logs.map((log) => (
                    <div 
                      key={log.id} 
                      className={`p-4 border rounded-xl flex flex-col gap-2.5 text-[11px] leading-relaxed transition shadow-sm ${getLogColorClass(log.type)}`}
                    >
                      <div className="flex justify-between items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono bg-slate-800 text-slate-100 px-2 py-0.5 rounded text-[9px] font-bold">
                            {log.method}
                          </span>
                          <span className="font-mono font-bold text-slate-700 text-xs">
                            {log.path}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] bg-white/60 text-slate-500 border border-slate-200 px-2 py-0.5 rounded-md select-none font-semibold">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>

                      <div className="text-[11px] font-medium text-slate-700">
                        {log.message}
                      </div>

                      {log.authToken && (
                        <div className="mt-1 font-mono text-[9px] text-indigo-800 break-all bg-indigo-50 border border-indigo-100 p-2 rounded-lg">
                          <span className="text-indigo-600 font-bold">Issued access_token:</span> {log.authToken}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-3.5 mt-4 leading-relaxed font-semibold">
              🔒 <span className="text-slate-500 font-bold">Security Architecture:</span> This trace auditor reports internal Express events. Authorization actions apply <span className="text-indigo-600 underline">Refresh Token Rotation (RTR)</span>, which swaps the client refresh token upon every query to prevent session hijacking.
            </div>
          </div>
        )}

        {/* Tab database: Active Registry */}
        {activeTab === 'database' && (
          <div className="h-full flex flex-col justify-between">
            <div className="space-y-4">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <Database className="w-4.5 h-4.5 text-slate-400" />
                <span>In-Memory Stateful Users Store ({dbUsers.length})</span>
              </div>
              
              <p className="text-xs text-slate-400 leading-normal">
                This table represents the server-side accounts database. You can log in using these preset profiles or register new ones.
              </p>

              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white mt-2 shadow-sm">
                <table className="min-w-full divide-y divide-slate-100 text-xs text-slate-650">
                  <thead className="bg-slate-50 text-slate-500 text-left font-sans">
                    <tr>
                      <th className="px-4 py-2.5 font-bold uppercase tracking-wider text-[10px]">Email / User ID</th>
                      <th className="px-4 py-2.5 font-bold uppercase tracking-wider text-[10px]">System Role</th>
                      <th className="px-4 py-2.5 font-bold uppercase tracking-wider text-[10px]">Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {dbUsers.map((user) => (
                      <tr key={user.id} className="hover:bg-slate-50/50 transition">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800 text-xs">{user.email}</div>
                          <div className="text-[10px] text-slate-400">ID: {user.id}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-sans font-bold inline-flex items-center gap-1 ${
                            user.role === 'admin'
                              ? 'bg-rose-50 text-rose-700 border border-rose-100'
                              : user.role === 'moderator'
                              ? 'bg-amber-50 text-amber-700 border border-amber-100'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                          }`}>
                            <UserCheck className="w-3.5 h-3.5" />
                            {user.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-[10px] font-semibold">
                          {user.email === 'admin@system.com' && 'admin123'}
                          {user.email === 'moderator@system.com' && 'mod123'}
                          {user.email === 'user@system.com' && 'user123'}
                          {!['admin@system.com', 'moderator@system.com', 'user@system.com'].includes(user.email) && (
                            <span className="italic">encrypted (bcrypt)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4.5 text-[10px] text-slate-400 space-y-2 font-semibold">
              <div className="flex items-center gap-1 text-slate-500">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Store type: Stateful Express Application Memory (volatile)</span>
              </div>
              <div className="leading-relaxed">
                Notice: All user authentication password hashes are salted and compiled securely on signup.
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
