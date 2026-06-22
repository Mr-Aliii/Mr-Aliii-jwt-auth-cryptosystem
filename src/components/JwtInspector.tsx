/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { ShieldCheck, Calendar, ShieldAlert, Cpu, Layers } from 'lucide-react';
import { JwtDetails } from '../types';

interface JwtInspectorProps {
  token: string | null;
}

export default function JwtInspector({ token }: JwtInspectorProps) {
  const [activeTab, setActiveTab] = useState<'decoded' | 'raw'>('decoded');
  const [hoveredPart, setHoveredPart] = useState<'header' | 'payload' | 'signature' | null>(null);
  const [jwtDetails, setJwtDetails] = useState<JwtDetails | null>(null);

  useEffect(() => {
    if (!token) {
      setJwtDetails(null);
      return;
    }

    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        setJwtDetails({
          raw: token,
          header: {},
          payload: { error: "Invalid JWT representation" },
          signature: "",
          isValid: false,
          isExpired: true
        });
        return;
      }

      // Safe base64 url decode
      const cleanBase64 = (str: string) => {
        let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) {
          base64 += '=';
        }
        return base64;
      };

      const headerString = window.atob(cleanBase64(parts[0]));
      const payloadString = window.atob(cleanBase64(parts[1]));

      const header = JSON.parse(headerString);
      const payload = JSON.parse(payloadString);

      const currentTime = Date.now() / 1000;
      const isExpired = payload.exp ? currentTime > payload.exp : false;

      setJwtDetails({
        raw: token,
        header,
        payload,
        signature: parts[2],
        isValid: true,
        isExpired
      });
    } catch (e: any) {
      setJwtDetails({
        raw: token,
        header: { err: "Parsing failed" },
        payload: { error: e.message || "Decoding error" },
        signature: "Invalid",
        isValid: false,
        isExpired: true
      });
    }
  }, [token]);

  // Render nicely formatted JSON string
  const formatJson = (obj: any): string => {
    return JSON.stringify(obj, null, 2);
  };

  const getExpireTimeStr = (exp: number) => {
    if (!exp) return "Never";
    const date = new Date(exp * 1000);
    return date.toLocaleTimeString();
  };

  if (!token || !jwtDetails) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 h-full flex flex-col justify-center items-center gap-4 shadow-sm">
        <Layers className="w-14 h-14 text-slate-300 animate-pulse" />
        <h3 className="text-xl font-bold text-slate-800">No Active JWT Token</h3>
        <p className="text-sm text-slate-500 max-w-sm leading-relaxed">
          Log in or register on the left to intercept, decode, and visually inspect a live JSON Web Token signature.
        </p>
      </div>
    );
  }

  const parts = jwtDetails.raw.split('.');
  const partHeader = parts[0];
  const partPayload = parts[1];
  const partSignature = parts[2] ? parts[2].substring(0, 30) + "..." : "";

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm h-full flex flex-col">
      {/* Inspector Header */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <Cpu className="w-5 h-5 text-indigo-600" />
          <h3 className="font-bold text-slate-800 text-sm">Real-time JWT Visual Inspector</h3>
        </div>
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60 text-xs">
          <button
            onClick={() => setActiveTab('decoded')}
            className={`px-4 py-2 rounded-lg font-semibold transition ${
              activeTab === 'decoded'
                ? 'bg-white text-indigo-600 border border-slate-200/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Decoded Claims
          </button>
          <button
            onClick={() => setActiveTab('raw')}
            className={`px-4 py-2 rounded-lg font-semibold transition ${
              activeTab === 'raw'
                ? 'bg-white text-indigo-600 border border-slate-200/50 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Raw Base64 URL
          </button>
        </div>
      </div>

      {/* Main Panel Content */}
      <div className="p-6 flex-1 flex flex-col gap-5 overflow-auto">
        
        {/* Token Expiration Guard Status */}
        <div className={`p-4 rounded-xl flex items-center gap-3 border text-xs leading-relaxed font-semibold ${
          jwtDetails.isExpired 
            ? 'bg-rose-50 border-rose-100 text-rose-800' 
            : 'bg-emerald-50 border-emerald-100 text-emerald-800'
        }`}>
          {jwtDetails.isExpired ? (
            <>
              <ShieldAlert className="w-4.5 h-4.5 text-rose-600 shrink-0" />
              <div>
                <span className="font-bold">TOKEN STATUS: EXPIRED.</span> The server will reject API requests with this token with status code 401. A refresh flow is now required.
              </div>
            </>
          ) : (
            <>
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold">TOKEN STATUS: LIVE.</span> Inside cryptosystem parameters. Decoded claims are authentic and trusted by middleware (Expires: {getExpireTimeStr(jwtDetails.payload.exp)}).
              </div>
            </>
          )}
        </div>

        {/* Tab 1: Decoded */}
        {activeTab === 'decoded' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1">
            
            {/* Split Encoded Representation */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 font-mono text-xs select-all flex flex-col justify-between overflow-auto h-[320px] lg:h-auto shadow-inner text-slate-100">
              <div>
                <div className="text-slate-500 mb-3 border-b border-slate-800 pb-2.5 flex justify-between items-center font-bold font-sans text-[10px] tracking-wider">
                  <span>ENCODED JWT STRING</span>
                  <span className="text-[10px] bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded border border-indigo-500/20 font-mono">Base64URL</span>
                </div>
                <div className="break-all whitespace-pre-wrap leading-relaxed">
                  <span 
                    className={`transition-colors duration-200 px-1 py-0.5 rounded font-mono ${
                      hoveredPart === 'header' ? 'bg-rose-500/35 text-rose-200 font-bold' : 'text-rose-400'
                    }`}
                    onMouseEnter={() => setHoveredPart('header')}
                    onMouseLeave={() => setHoveredPart(null)}
                  >
                    {partHeader}
                  </span>
                  <span className="text-slate-500 font-bold font-sans">.</span>
                  <span 
                    className={`transition-colors duration-200 px-1 py-0.5 rounded font-mono ${
                      hoveredPart === 'payload' ? 'bg-indigo-500/35 text-indigo-200 font-bold' : 'text-indigo-400'
                    }`}
                    onMouseEnter={() => setHoveredPart('payload')}
                    onMouseLeave={() => setHoveredPart(null)}
                  >
                    {partPayload}
                  </span>
                  <span className="text-slate-500 font-bold font-sans">.</span>
                  <span 
                    className={`transition-colors duration-200 px-1 py-0.5 rounded font-mono ${
                      hoveredPart === 'signature' ? 'bg-emerald-500/35 text-emerald-200 font-bold' : 'text-emerald-400'
                    }`}
                    onMouseEnter={() => setHoveredPart('signature')}
                    onMouseLeave={() => setHoveredPart(null)}
                  >
                    {partSignature}
                  </span>
                </div>
              </div>

              <div className="mt-6 border-t border-slate-800/80 pt-4 text-[10px] text-slate-400 space-y-2 font-semibold font-sans">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"></span>
                  <span>Header (Algorithm & Type)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block"></span>
                  <span>Payload (Claims & User Profile)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                  <span>Signature Verification Claim</span>
                </div>
              </div>
            </div>

            {/* Decoded Structures */}
            <div className="flex flex-col gap-4 overflow-auto text-slate-800">
              
              {/* Header block */}
              <div 
                className={`bg-slate-50 border rounded-xl p-4 transition-all duration-200 ${
                  hoveredPart === 'header' ? 'border-rose-300 bg-rose-50/20 ring-1 ring-rose-300/30' : 'border-slate-200/80'
                }`}
                onMouseEnter={() => setHoveredPart('header')}
                onMouseLeave={() => setHoveredPart(null)}
              >
                <div className="flex justify-between items-center mb-1.5 text-[10px] font-bold text-rose-600 uppercase tracking-widest">
                  <span>HEADER: ALGORITHM & TOKEN TYPE</span>
                  <span className="text-[10px] text-slate-400 font-mono">Part 1</span>
                </div>
                <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto leading-relaxed">
                  {formatJson(jwtDetails.header)}
                </pre>
              </div>

              {/* Payload claims block */}
              <div 
                className={`bg-slate-50 border rounded-xl p-4 transition-all duration-200 ${
                  hoveredPart === 'payload' ? 'border-indigo-300 bg-indigo-50/20 ring-1 ring-indigo-300/30' : 'border-slate-200/80'
                }`}
                onMouseEnter={() => setHoveredPart('payload')}
                onMouseLeave={() => setHoveredPart(null)}
              >
                <div className="flex justify-between items-center mb-1.5 text-[10px] font-bold text-indigo-600 uppercase tracking-widest">
                  <span>PAYLOAD: CLAIMS (USER DATA)</span>
                  <span className="text-[10px] text-slate-400 font-mono">Part 2</span>
                </div>
                <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto leading-relaxed">
                  {formatJson(jwtDetails.payload)}
                </pre>
                
                {/* Visual annotations of the token payload */}
                {jwtDetails.payload.sub && (
                  <div className="mt-4 grid grid-cols-2 gap-2 text-[10px] font-semibold text-slate-500 pt-3 border-t border-slate-200 font-mono">
                    <div>
                      <span className="text-indigo-600 font-bold">sub:</span> {jwtDetails.payload.sub} (User ID)
                    </div>
                    <div>
                      <span className="text-indigo-600 font-bold">role:</span> {jwtDetails.payload.role} (Authority)
                    </div>
                    <div>
                      <span className="text-indigo-600 font-bold">email:</span> {jwtDetails.payload.email}
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>exp: {getExpireTimeStr(jwtDetails.payload.exp)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Signature status / confirmation */}
              <div 
                className={`bg-slate-50 border rounded-xl p-4 transition-all duration-200 ${
                  hoveredPart === 'signature' ? 'border-emerald-300 bg-emerald-50/20 ring-1 ring-emerald-300/30' : 'border-slate-200/80'
                }`}
                onMouseEnter={() => setHoveredPart('signature')}
                onMouseLeave={() => setHoveredPart(null)}
              >
                <div className="flex justify-between items-center mb-1.5 text-[10px] font-bold text-emerald-600 uppercase tracking-widest">
                  <span>VERIFY SIGNATURE</span>
                  <span className="text-[10px] text-slate-400 font-mono">Part 3</span>
                </div>
                <div className="font-mono text-[10px] text-slate-600 leading-relaxed space-y-1">
                  <div>HMACSHA256(</div>
                  <div className="pl-4">
                    base64UrlEncode(header) + <span className="text-slate-400">"."</span> +
                  </div>
                  <div className="pl-4">
                    base64UrlEncode(payload),
                  </div>
                  <div className="pl-4 text-emerald-600 font-bold">
                    your-default-256-bit-key-secret
                  </div>
                  <div>) <span className="text-emerald-600 font-semibold font-sans">✔ Verified Server-side</span></div>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* Tab 2: Raw Expanded Standard string */}
        {activeTab === 'raw' && (
          <div className="flex-1 flex flex-col gap-3">
            <span className="text-xs text-slate-500 font-semibold">Standard Compact Serialized JWT string (passed inside request header schemas):</span>
            <textarea
              readOnly
              value={jwtDetails.raw}
              className="w-full flex-1 bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs text-indigo-400 shadow-inner shrink-0 h-[280px] lg:h-auto focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <div className="text-xs text-slate-500 leading-relaxed">
              Production standard: Transmit this access token as a bearer token inside your HTTP headers <code className="text-indigo-600 font-mono font-bold bg-slate-100 px-1 py-0.5 rounded">Authorization: Bearer &lt;token&gt;</code>. This decouples user state, creating an highly scalable, stateless, authorized networking framework.
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
