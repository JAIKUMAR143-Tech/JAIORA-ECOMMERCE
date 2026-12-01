import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';

type AuthMode = 'login' | 'register' | 'verify-otp' | 'forgot' | 'reset';

export function AuthPage() {
  const { navigate, signInWithGoogle, setJwtSession, toast } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/');
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        user: { fullName: string };
      }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuth: true,
      });
      await setJwtSession(res.accessToken, res.refreshToken);
      toast(`Welcome back, ${res.user.fullName}.`, 'success');
      navigate('/');
    } catch (err: any) {
      if (err?.data?.requiresOtp) {
        setMode('verify-otp');
        toast('Please verify your 6-digit email OTP first.', 'info');
      } else {
        setError(err?.message || 'Invalid email or password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        devOtpPreview?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: { fullName, email, phone, password },
        skipAuth: true,
      });
      setDevOtpHint(res.devOtpPreview || null);
      toast(res.message, 'success');
      setMode('verify-otp');
    } catch (err: any) {
      setError(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        message: string;
      }>('/api/auth/verify-otp', {
        method: 'POST',
        body: { email, otp },
        skipAuth: true,
      });
      await setJwtSession(res.accessToken, res.refreshToken);
      toast(res.message, 'success');
      navigate('/');
    } catch (err: any) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (purpose: 'REGISTER' | 'RESET_PASSWORD') => {
    setError(null);
    try {
      const res = await apiRequest<{ message: string; devOtpPreview?: string }>(
        '/api/auth/resend-otp',
        {
          method: 'POST',
          body: { email, purpose },
          skipAuth: true,
        }
      );
      setDevOtpHint(res.devOtpPreview || null);
      toast(res.message, 'success');
    } catch (err: any) {
      setError(err?.message || 'Could not resend OTP.');
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; devOtpPreview?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: { email },
          skipAuth: true,
        }
      );
      setDevOtpHint(res.devOtpPreview || null);
      toast(res.message, 'success');
      setMode('reset');
    } catch (err: any) {
      setError(err?.message || 'Failed to send reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: { email, otp, newPassword },
        skipAuth: true,
      });
      toast(res.message, 'success');
      setMode('login');
      setOtp('');
      setNewPassword('');
    } catch (err: any) {
      setError(err?.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#111318] mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Storefront
      </button>

      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="mb-6">
          <p className="font-display text-xs font-bold tracking-wide text-[#1E40AF]">JAIORA</p>
          <h1 className="font-display text-2xl font-bold text-[#111318] mt-1">
            {mode === 'login' && 'Sign in to your account'}
            {mode === 'register' && 'Create your JAIORA account'}
            {mode === 'verify-otp' && 'Verify your email address'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Enter OTP and new password'}
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            {mode === 'login' && 'Shop across verified Indian sellers, track orders, or manage your store.'}
            {mode === 'register' && 'We will send a 6-digit verification OTP to activate your account.'}
            {mode === 'verify-otp' && `Enter the 6-digit code sent to ${email}.`}
            {mode === 'forgot' && 'Enter your registered email to receive a 6-digit reset OTP.'}
            {mode === 'reset' && `Confirm the 6-digit OTP sent to ${email} and choose a new password.`}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full h-11 px-4 bg-white border border-[#D1D5DB] hover:border-[#111318] rounded-lg text-sm font-medium text-[#111318] flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>
            <p className="text-[11px] text-[#6B7280] text-center mt-2">
              Google sign-in verifies your email automatically without extra OTP.
            </p>

            <div className="my-6 flex items-center gap-3 text-xs text-[#6B7280]">
              <div className="h-px bg-[#E5E7EB] flex-1" />
              <span>or continue with email</span>
              <div className="h-px bg-[#E5E7EB] flex-1" />
            </div>
          </>
        )}

        {error && (
          <div className="mb-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {devOtpHint && (mode === 'verify-otp' || mode === 'reset') && (
          <div className="mb-4 p-3.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg text-xs text-[#1E3A8A]">
            <p className="font-semibold flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Development Email Preview (SMTP unconfigured)
            </p>
            <p className="mt-1">
              Your JAIORA 6-digit verification code is:{' '}
              <span className="font-mono font-bold text-sm">{devOtpHint}</span>
            </p>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.in"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#525866]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('forgot');
                  }}
                  className="text-xs text-[#1E40AF] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <p className="text-xs text-center text-[#525866] pt-2">
              New to JAIORA?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
                className="font-semibold text-[#1E40AF] hover:underline"
              >
                Create an account
              </button>
            </p>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Mehta"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.in"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Mobile Number (Optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                Password (min. 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg disabled:opacity-50"
            >
              {loading ? 'Sending OTP...' : 'Register & Send Email OTP'}
            </button>
            <p className="text-xs text-center text-[#525866] pt-2">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
                className="font-semibold text-[#1E40AF] hover:underline"
              >
                Sign in
              </button>
            </p>
          </form>
        )}

        {mode === 'verify-otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">
                6-Digit Verification OTP
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full h-11 px-3 text-center tracking-[0.4em] font-mono text-lg border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Verifying...' : 'Verify & Activate Account'}
            </button>
            <div className="flex items-center justify-between text-xs pt-2">
              <button
                type="button"
                onClick={() => handleResendOtp('REGISTER')}
                className="text-[#1E40AF] hover:underline font-medium"
              >
                Resend OTP
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-[#525866] hover:text-[#111318]"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.in"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
            >
              {loading ? 'Sending Reset OTP...' : 'Send 6-Digit Reset OTP'}
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-[#525866] hover:text-[#111318]"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">6-Digit OTP</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full h-10 px-3 font-mono text-center tracking-[0.3em] border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525866] mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 text-sm font-medium bg-[#1E40AF] text-white rounded-lg inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              {loading ? 'Updating Password...' : 'Reset Password'}
            </button>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => handleResendOtp('RESET_PASSWORD')}
                className="text-[#1E40AF] hover:underline"
              >
                Resend OTP
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-[#525866]"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
