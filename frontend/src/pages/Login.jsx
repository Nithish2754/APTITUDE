import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMail, FiLock, FiEye, FiEyeOff, FiAlertCircle, FiCheckCircle } from 'react-icons/fi';

const Login = () => {
  const { login, resendVerificationEmailDuringLogin } = useAuth();
  const navigate  = useNavigate();

  const [role, setRole]         = useState('student');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [isUnverified, setIsUnverified]   = useState(false);
  const [resending, setResending]         = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');

  useEffect(() => {
    if (error && error !== 'Your email is not verified. Please verify your email before logging in.') {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (resendSuccess) {
      const timer = setTimeout(() => {
        setResendSuccess('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [resendSuccess]);

  const translateError = (err) => {
    const code = err.code || '';
    const isEmulator = import.meta.env.VITE_USE_EMULATORS === 'true';
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      return isEmulator
        ? 'Account not found in the local Auth Emulator (http://127.0.0.1:4000/auth). Live Firebase accounts are separate — create this user in the Emulator UI or register first.'
        : 'Invalid email or password, or no account found with this email.';
    }
    if (code === 'auth/wrong-password')    return 'Incorrect password. Please try again.';
    if (code === 'auth/invalid-email')     return 'Please enter a valid email address.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a moment.';
    if (code === 'auth/email-not-verified') return 'Your email is not verified. Please verify your email before logging in.';
    return err.message || 'Login failed. Please try again.';
  };

  const handleResendVerification = async () => {
    if (!email || !password) return setError('Please enter your email and password to resend verification email.');
    setResending(true);
    setResendSuccess('');
    setError('');
    try {
      await resendVerificationEmailDuringLogin(email.trim(), password);
      setResendSuccess('Verification email resent successfully! Please check your inbox.');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return setError('Please enter email and password.');
    setError('');
    setIsUnverified(false);
    setResendSuccess('');
    setLoading(true);
    try {
      const profile = await login(email.trim(), password);
      // Role validation
      if (role === 'student' && profile.role !== 'student') {
        setError('This account is not a student account. Select the correct role.');
        setLoading(false);
        return;
      }
      if (role === 'faculty' && profile.role !== 'faculty' && profile.role !== 'hod' && profile.role !== 'admin') {
        setError('This account is not a staff account. Select the correct role.');
        setLoading(false);
        return;
      }
      if (remember) localStorage.setItem('aptinexus_remember', email.trim());
      navigate(`/${profile.role}`);
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/email-not-verified') {
        setIsUnverified(true);
      }
      setError(translateError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: 'linear-gradient(135deg, #f0f2f8 0%, #e8ecf7 100%)' }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-sm"
      >
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          {/* Brand bar */}
          <div className="h-1.5 w-full" style={{ background: 'linear-gradient(90deg, #3B4FE8, #7B3FF2, #00C4CC)' }} />

          <div className="p-8">
            {/* Logo + title */}
            <div className="flex flex-col items-center mb-7">
              <img src="/logo.png" alt="AptiNexus" className="h-16 w-16 object-contain mb-3" />
              <h1 className="text-base font-extrabold text-center uppercase tracking-wide" style={{ color: '#1A1F5E' }}>
                AptiNexus Portal
              </h1>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Sri Sairam Engineering College</p>
              {import.meta.env.VITE_USE_EMULATORS === 'true' && (
                <span className="mt-2 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                  Local Emulator Mode Active (127.0.0.1:9099)
                </span>
              )}
            </div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs flex flex-col space-y-2 relative"
                >
                  <button
                    type="button"
                    onClick={() => setError('')}
                    className="absolute top-2 right-2 text-rose-400 hover:text-rose-600 transition-colors font-bold text-sm leading-none focus:outline-none cursor-pointer select-none"
                    aria-label="Close alert"
                  >
                    &times;
                  </button>
                  <div className="flex items-start space-x-2 pr-6">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  {isUnverified && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resending}
                      className="self-start text-[11px] font-bold text-primary hover:underline flex items-center mt-1 disabled:opacity-60 cursor-pointer"
                    >
                      {resending && (
                        <svg className="animate-spin h-3 w-3 text-primary mr-1 shrink-0" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                        </svg>
                      )}
                      <span>Resend Verification Email</span>
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Success message */}
            <AnimatePresence>
              {resendSuccess && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-green-600 text-xs flex items-start justify-between relative"
                >
                  <div className="flex items-start space-x-2 pr-6">
                    <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5 text-green-500" />
                    <span>{resendSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResendSuccess('')}
                    className="absolute top-2 right-2 text-green-400 hover:text-green-600 transition-colors font-bold text-sm leading-none focus:outline-none cursor-pointer select-none"
                    aria-label="Close alert"
                  >
                    &times;
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Role Radio */}
              <div className="flex items-center space-x-8">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input type="radio" name="role" value="faculty"
                    checked={role === 'faculty'}
                    onChange={() => { setRole('faculty'); setEmail(''); }}
                    className="w-4 h-4 accent-primary"
                  />
                  <span className="text-sm font-bold text-slate-700">Staff</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input type="radio" name="role" value="student"
                    checked={role === 'student'}
                    onChange={() => { setRole('student'); setEmail(''); }}
                    className="w-4 h-4 accent-primary"
                  />
                  <span className="text-sm font-bold text-slate-700">Student</span>
                </label>
              </div>

              {/* Email — plain, no domain suffix */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiMail className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder={role === 'student' ? 'student@sairamtap.edu.in' : 'staff@example.com'}
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                  autoComplete="email"
                />
              </div>

              {/* Password */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiLock className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Password"
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                  autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="px-3 text-slate-400 hover:text-slate-600 transition-colors">
                  {showPw ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              </div>

              {/* Login button */}
              <button
                type="submit" disabled={loading}
                className="w-full py-2.5 rounded-lg text-white font-bold text-sm transition-all disabled:opacity-60 flex items-center justify-center"
                style={{ background: '#C0392B' }}
              >
                {loading
                  ? <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                  : 'Login'
                }
              </button>

              {/* Remember me */}
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
                  className="w-3.5 h-3.5 accent-primary" />
                <span className="text-xs text-slate-500">Remember?</span>
              </label>
            </form>

            {/* Footer links */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col items-center space-y-2">
              <div className="flex items-center space-x-4 text-xs">
                <Link to="/register" className="font-semibold text-primary hover:underline">
                  New Registration
                </Link>
                <span className="text-slate-300">·</span>
                <Link to="/forgot-password" className="text-slate-400 hover:text-slate-600 hover:underline">
                  Forgot Password?
                </Link>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
