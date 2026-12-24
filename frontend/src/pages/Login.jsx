import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FiMail, FiLock, FiEye, FiEyeOff, FiAlertCircle, FiCheckCircle, FiShield, FiArrowLeft } from 'react-icons/fi';

const Login = () => {
  const { login, resendVerificationEmailDuringLogin } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isUnverified, setIsUnverified] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');

  useEffect(() => {
    const rememberedEmail = localStorage.getItem('aptinexus_remember');
    if (rememberedEmail) {
      setEmail(rememberedEmail);
      setRemember(true);
    }
  }, []);

  useEffect(() => {
    if (error && error !== 'Your email is not verified. Please verify your email before logging in.') {
      const timer = setTimeout(() => setError(''), 10000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (resendSuccess) {
      const timer = setTimeout(() => setResendSuccess(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [resendSuccess]);

  const translateError = (err) => {
    if (err?.status === 401) {
      return err.message || 'Invalid email or password.';
    }
    return err?.message || 'Login failed. Please try again.';
  };

  const handleResendVerification = async () => {
    if (!email || !password) return setError('Please enter your email and password first.');
    setResending(true);
    setResendSuccess('');
    setError('');
    try {
      await resendVerificationEmailDuringLogin(email.trim(), password);
      setResendSuccess('Account verified.');
    } catch (err) {
      setError(err.message || 'Action failed.');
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
      const profile = await login(email.trim(), password, role);
      if (role === 'student' && profile.role !== 'student') {
        setError('This account is not a student account. Select Staff instead.');
        setLoading(false);
        return;
      }
      if (role === 'faculty' && !['faculty', 'hod', 'admin'].includes(profile.role)) {
        setError('This account is not a staff account. Select Student instead.');
        setLoading(false);
        return;
      }
      if (remember) localStorage.setItem('aptinexus_remember', email.trim());
      navigate(`/${profile.role}`);
    } catch (err) {
      console.error(err);
      setError(translateError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-900 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Institutional Brief */}
      <div className="hidden lg:flex lg:col-span-5 bg-slate-50 border-r border-slate-200 p-12 flex-col justify-between text-left">
        <Link to="/" className="inline-flex items-center space-x-2.5">
          <img src="/logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
          <span className="text-base font-semibold text-slate-900 font-manrope">AptiNexus</span>
        </Link>

        <div className="space-y-6 max-w-md">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-md bg-background border border-slate-200 text-xs font-medium text-slate-700">
            <FiShield aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
            <span>Sri Sairam Engineering College</span>
          </div>
          <h2 className="text-2xl font-semibold text-slate-900 leading-tight">
            Sign in to department aptitude assessments.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Students attend assigned three-set tests and practice banks. Staff manage curated question sets and batch evaluations.
          </p>
          <dl className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="font-semibold text-slate-900">Instant access</dt>
              <dd className="text-slate-500 mt-0.5">Local SQLite auth with zero read quotas.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-900">Server graded</dt>
              <dd className="text-slate-500 mt-0.5">Protected keys and solution reviews.</dd>
            </div>
          </dl>
        </div>

        <p className="text-xs text-slate-500">
          {new Date().getFullYear()} AptiNexus Departmental Assessment Portal
        </p>
      </div>

      {/* Right Sign-In Form */}
      <div className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-12 bg-background">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex items-center space-x-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors">
              <FiArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Back to home</span>
            </Link>
            <img src="/logo.png" alt="AptiNexus" width={32} height={32} className="h-8 w-8 lg:hidden" />
          </div>

          <div className="text-left">
            <h1 className="text-2xl font-semibold text-slate-900">Sign in</h1>
            <p className="text-sm text-slate-500 mt-1">
              Choose your portal role and enter your credentials.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-md bg-slate-50 border border-danger text-danger text-xs flex items-start justify-between">
              <div className="flex items-start space-x-2">
                <FiAlertCircle aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span>{error}</span>
                  {isUnverified && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resending}
                      className="block mt-1.5 font-semibold text-primary hover:underline"
                    >
                      Verify account
                    </button>
                  )}
                </div>
              </div>
              <button type="button" aria-label="Dismiss error" onClick={() => setError('')} className="text-slate-500 hover:text-slate-900 font-semibold ml-2">&times;</button>
            </div>
          )}

          {resendSuccess && (
            <div className="p-3.5 rounded-md bg-slate-50 border border-success text-success text-xs flex items-center space-x-2">
              <FiCheckCircle aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span>{resendSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5 text-left">
            <fieldset>
              <legend className="block text-xs font-semibold text-slate-800 mb-1.5">Portal account type</legend>
              <div className="grid grid-cols-2 p-1 rounded-md bg-slate-50 border border-slate-200 gap-1">
                <button
                  type="button"
                  onClick={() => { setRole('student'); setEmail(''); }}
                  className={`py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    role === 'student' ? 'bg-background text-slate-900 border border-slate-200' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => { setRole('faculty'); setEmail(''); }}
                  className={`py-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    role === 'faculty' ? 'bg-background text-slate-900 border border-slate-200' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Staff and Faculty
                </button>
              </div>
            </fieldset>

            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-800 mb-1.5">Email address</label>
              <div className="relative">
                <FiMail aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder={role === 'student' ? 'student@sairamtap.edu.in' : 'staff@example.com'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-800">Password</label>
                <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <FiLock aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  name="password"
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPw ? <FiEyeOff aria-hidden="true" className="w-4 h-4" /> : <FiEye aria-hidden="true" className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label htmlFor="login-remember" className="flex items-center space-x-2 cursor-pointer">
              <input
                id="login-remember"
                name="remember"
                type="checkbox"
                checked={remember}
                onChange={e => setRemember(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-primary"
              />
              <span className="text-xs text-slate-600">Remember my email on this device</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="key key--primary w-full py-2.5 text-sm font-semibold"
            >
              {loading ? (
                <svg aria-hidden="true" className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                'Sign in'
              )}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 pt-4 border-t border-slate-200">
            Need an account?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create a new registration
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
