import React, { useState } from 'react';
import { X, Mail, Lock, User, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface Props {
  onClose: () => void;
  onGoogleLogin: () => void;
  onContinueAsGuest?: () => void;
  fullPage?: boolean;
}

type Mode = 'signin' | 'signup' | 'reset';

export const AuthModal: React.FC<Props> = ({
  onClose,
  onGoogleLogin,
  onContinueAsGuest,
  fullPage = false,
}) => {
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onClose();
      } else if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name.trim() || email.split('@')[0] },
          },
        });
        if (err) throw err;
        if (data.session) {
          onClose();
        } else {
          setSuccess('Account created! Check your email inbox to confirm your account, then sign in.');
        }
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (err) throw err;
        setSuccess('Password reset link sent! Check your email inbox.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const card = (
    <div className="w-full max-w-sm rounded-lg bg-[#171717] border border-[#2e2e2e] p-6 space-y-4 shadow-xl shadow-black/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="Kilo" className="w-7 h-7 rounded-md" />
          <div>
            <h2 className="text-sm font-semibold text-[#ededed]">
              {mode === 'signin' ? 'Sign in to Kilo' : mode === 'signup' ? 'Create Kilo Account' : 'Reset Password'}
            </h2>
            {fullPage && (
              <p className="text-[11px] text-[#707070]">Strength & Yoga tracker with cloud sync</p>
            )}
          </div>
        </div>
        {!fullPage && (
          <button onClick={onClose} className="p-1 rounded-md text-[#707070] hover:text-[#ededed] hover:bg-[#262626]">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

        {/* Mode Switcher */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 bg-[#121212] p-1 rounded-md border border-[#2e2e2e]">
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(''); setSuccess(''); }}
              className={`h-8 rounded text-xs font-medium transition-colors ${
                mode === 'signin' ? 'bg-[#232323] text-[#ededed] border border-[#363636]' : 'text-[#8f8f8f] hover:text-[#ededed]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); setSuccess(''); }}
              className={`h-8 rounded text-xs font-medium transition-colors ${
                mode === 'signup' ? 'bg-[#232323] text-[#ededed] border border-[#363636]' : 'text-[#8f8f8f] hover:text-[#ededed]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {/* Google OAuth Button */}
        {mode !== 'reset' && (
          <>
            <button
              type="button"
              onClick={onGoogleLogin}
              className="w-full h-9 rounded-md bg-[#ededed] hover:bg-white text-[#121212] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-2.5 text-[11px] text-[#707070]">
              <div className="h-px flex-1 bg-[#2e2e2e]" />
              <span>or with email</span>
              <div className="h-px flex-1 bg-[#2e2e2e]" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-[11px] font-medium text-[#8f8f8f] mb-1">Full Name</label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-[#707070] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-9 pl-9 pr-3 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs text-[#ededed] placeholder-[#606060] focus:border-[#3ecf8e] outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#8f8f8f] mb-1">Email</label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-[#707070] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-9 pl-9 pr-3 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs text-[#ededed] placeholder-[#606060] focus:border-[#3ecf8e] outline-none"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-[#8f8f8f]">Password</label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => { setMode('reset'); setError(''); setSuccess(''); }}
                    className="text-[11px] text-[#3ecf8e] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#707070] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full h-9 pl-9 pr-3 rounded-md bg-[#121212] border border-[#2e2e2e] text-xs text-[#ededed] placeholder-[#606060] focus:border-[#3ecf8e] outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-md bg-red-500/10 border border-red-500/25 text-xs text-red-400 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-2.5 rounded-md bg-[#3ecf8e]/10 border border-[#3ecf8e]/30 text-xs text-[#3ecf8e] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-9 rounded-md bg-[#006239] hover:bg-[#057a49] border border-[#3ecf8e]/45 disabled:opacity-50 text-[#ededed] text-xs font-medium transition-colors"
          >
            {loading
              ? 'Please wait...'
              : mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Create Account'
              : 'Send Reset Link'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(''); setSuccess(''); }}
              className="w-full text-center text-xs text-[#8f8f8f] hover:text-[#ededed] pt-1"
            >
              Back to Sign In
            </button>
          )}
        </form>

        {fullPage && onContinueAsGuest && (
          <div className="pt-2 border-t border-[#262626]">
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full h-9 rounded-md bg-[#1c1c1c] hover:bg-[#232323] border border-[#2e2e2e] text-xs font-medium text-[#b4b4b4] hover:text-[#ededed] transition-colors"
            >
              Continue as Guest
            </button>
          </div>
        )}
      </div>
  );

  if (fullPage) {
    return (
      <div className="min-h-screen bg-[#121212] text-[#ededed] flex flex-col items-center justify-center p-4">
        {card}
        <p className="text-[11px] text-[#606060] mt-5 font-mono">
          Your workouts, routines & yoga flows sync securely across devices.
        </p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      {card}
    </div>
  );
};
