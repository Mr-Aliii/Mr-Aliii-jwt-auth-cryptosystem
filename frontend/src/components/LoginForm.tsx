/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from 'react';
import { LogIn, UserPlus, ShieldPlus, Bolt, Info, UserCheck } from 'lucide-react';
import { UserRole } from '../types';

interface LoginFormProps {
  onAuthSuccess: (accessToken: string, user: any) => void;
  devMode: boolean;
  setDevMode: (val: boolean) => void;
  onServerActionOccurred: () => void;
}

export default function LoginForm({
  onAuthSuccess,
  devMode,
  setDevMode,
  onServerActionOccurred
}: LoginFormProps) {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('user');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Quick Login filler
  const handleQuickLogin = async (userType: 'admin' | 'moderator' | 'user') => {
    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    const emailMap = {
      admin: 'admin@system.com',
      moderator: 'moderator@system.com',
      user: 'user@system.com',
    };

    const passwordMap = {
      admin: 'admin123',
      moderator: 'mod123',
      user: 'user123',
    };

    const targetEmail = emailMap[userType];
    const targetPassword = passwordMap[userType];

    setEmail(targetEmail);
    setPassword(targetPassword);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          password: targetPassword,
          devMode
        }),
      });

      const text = await response.text();
      let data: any = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (e) {
        data = {};
      }

      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      setSuccessMsg(`Logged in successfully as predefined ${userType}!`);
      setTimeout(() => {
        onAuthSuccess(data.accessToken, data.user);
        onServerActionOccurred();
      }, 500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setError('Please fill out all credential inputs.');
      setIsLoading(false);
      return;
    }

    const endpoint = activeTab === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payloadFields: any = {
      email,
      password,
      devMode
    };

    if (activeTab === 'register') {
      payloadFields.role = selectedRole;
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFields),
      });

      const text = await response.text();
      let data: any = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (e) {
        data = {};
      }

      if (!response.ok) {
        throw new Error(data.error || 'Authentication process encountered an error');
      }

      setSuccessMsg(activeTab === 'login' 
        ? 'Successfully logged in to session.' 
        : 'User account registered and initialized.'
      );

      setEmail('');
      setPassword('');

      setTimeout(() => {
        onAuthSuccess(data.accessToken, data.user);
        onServerActionOccurred();
      }, 500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-5">
      
      {/* Switch Form Action Type tabs */}
      <div className="flex border-b border-slate-100 pb-2 gap-6">
        <button
          onClick={() => {
            setActiveTab('login');
            setError(null);
            setSuccessMsg(null);
          }}
          className={`flex items-center gap-2 pb-2 text-sm font-semibold border-b-2 transition relative -bottom-[10px] ${
            activeTab === 'login'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <LogIn className="w-4 h-4" />
          <span>Login Session</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('register');
            setError(null);
            setSuccessMsg(null);
          }}
          className={`flex items-center gap-2 pb-2 text-sm font-semibold border-b-2 transition relative -bottom-[10px] ${
            activeTab === 'register'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>Register User</span>
        </button>
      </div>

      {/* Description explanation info box */}
      <div className="bg-indigo-50/40 border border-indigo-100/60 p-4 rounded-xl flex gap-3 items-start text-xs text-indigo-950">
        <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {activeTab === 'login' 
            ? "Provide valid credentials to securely fetch cryptographic tokens from the REST server, storing short-lived Access credentials in react state memory and active Refresh tokens inside HTTPOnly cookie channels."
            : "Registering standard roles dynamically inserts user configurations inside our cryptosystem. Select permissions directly for demonstration checking purposes."
          }
        </p>
      </div>

      {/* Presets Filler (Only for log-in module) */}
      {activeTab === 'login' && (
        <div className="bg-slate-50 p-4 border border-slate-200/60 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldPlus className="w-3.5 h-3.5 text-indigo-600" />
              <span>Sandbox Action Presets</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => handleQuickLogin('admin')}
              disabled={!!isLoading}
              className="bg-rose-50 hover:bg-rose-100/80 border border-rose-200 text-rose-700 rounded-lg p-2 text-xs transition flex flex-col items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
            >
              <span className="font-bold">Admin Preset</span>
              <span className="text-[10px] text-rose-500 font-mono">admin123</span>
            </button>
            <button
              onClick={() => handleQuickLogin('moderator')}
              disabled={isLoading}
              className="bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-amber-700 rounded-lg p-2 text-xs transition flex flex-col items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
            >
              <span className="font-bold">Moderator</span>
              <span className="text-[10px] text-amber-500 font-mono">mod123</span>
            </button>
            <button
              onClick={() => handleQuickLogin('user')}
              disabled={isLoading}
              className="bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 text-indigo-700 rounded-lg p-2 text-xs transition flex flex-col items-center gap-1 font-semibold cursor-pointer disabled:opacity-50"
            >
              <span className="font-bold">Standard User</span>
              <span className="text-[10px] text-indigo-500 font-mono">user123</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Form Fields */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-xs text-rose-700 font-semibold leading-relaxed">
            Error: {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-800 font-semibold leading-relaxed">
            {successMsg}
          </div>
        )}

        {/* Inputs */}
        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Email Address / Account Name
            </label>
            <input
              type="email"
              required
              disabled={isLoading}
              placeholder="e.g. employee@system.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 transition disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Security Account Password
            </label>
            <input
              type="password"
              required
              disabled={isLoading}
              placeholder={activeTab === 'login' ? "password (try preset)" : "At least 6 characters"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-50 hover:bg-slate-100/50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 transition disabled:opacity-50"
            />
          </div>

          {/* Role selector (If Register) */}
          {activeTab === 'register' && (
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Requested Security Role Authority
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['user', 'moderator', 'admin'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs border transition cursor-pointer font-semibold ${
                      selectedRole === role
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-100'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span className="capitalize">{role}</span>
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 block leading-normal pt-1_">
                Demo configuration feature: Permitting customizable credential authorizations specifically to showcase role-based API response checks.
              </span>
            </div>
          )}
        </div>

        {/* Configurations Toggle Section */}
        <div className="pt-4 border-t border-slate-100">
          <label className="flex items-start gap-3 cursor-pointer text-slate-700 select-none">
            <input
              type="checkbox"
              checked={devMode}
              onChange={(e) => setDevMode(e.target.checked)}
              className="rounded bg-slate-50 border-slate-300 text-indigo-600 focus:ring-indigo-500/10 w-4.5 h-4.5 cursor-pointer mt-0.5"
            />
            <div className="text-xs">
              <span className="font-bold block text-slate-800 flex items-center gap-1.5">
                <Bolt className="w-3.5 h-3.5 text-indigo-600" />
                Dev Mode: Fast Token Expire (30s)
              </span>
              <span className="text-[10px] text-slate-400 leading-normal block mt-0.5">Normal JWT expires in 15m. Fast mode expires sub-1 minute to showcase dynamic refresh triggers immediately.</span>
            </div>
          </label>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm py-3 px-4 rounded-xl cursor-pointer transition flex items-center justify-center gap-2 shadow-md shadow-indigo-100 active:translate-y-[1px] disabled:opacity-50"
        >
          {isLoading ? (
            <span className="flex items-center gap-2 select-none">
              <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
              Synchronizing cryptosystem...
            </span>
          ) : (
            <>
              {activeTab === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Authenticate Credentials</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Register & Auto-Login</span>
                </>
              )}
            </>
          )}
        </button>
      </form>
    </div>
  );
}
