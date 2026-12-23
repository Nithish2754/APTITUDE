import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { FiAlertCircle, FiCheckCircle, FiArrowLeft, FiMail } from 'react-icons/fi';
import { validateInstitutionalEmail } from '../utils/validation';

const ForgotPassword = () => {
  const { forgotPassword } = useAuth();
  const [role, setRole]         = useState('student');
  const [email, setEmail]       = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const translateError = (err) => {
    const code = err.code || '';
    if (code === 'auth/staff-reset-disabled')
      return err.message;
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
      return 'No account found with this email address.';
    if (code === 'auth/invalid-email')
      return 'Please enter a valid email address.';
    if (code === 'auth/too-many-requests')
      return 'Too many attempts. Please try again later.';
    return err.message || 'Failed to send reset link.';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (role === 'faculty') {
      return setError('Password reset is not available for staff accounts. Please contact the administrator.');
    }
    
    if (!email) return setError('Please enter your email address.');
    
    // Validate institutional email
    const validation = validateInstitutionalEmail(email.trim(), role);
    if (!validation.isValid) {
      return setError(validation.error);
    }

    setError('');
    setLoading(true);
    try {
      await forgotPassword(validation.normalizedEmail);
      setSubmitted(true);
    } catch (err) {
      setError(translateError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%233B4FE8\' fill-opacity=\'0.03\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E"), linear-gradient(135deg, #f0f2f8 0%, #e8ecf7 100%)'
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-sm"
      >
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="h-1.5 w-full" style={{ background: 'linear-gradient(90deg, #3B4FE8, #7B3FF2, #00C4CC)' }} />

          <div className="p-8">
            <div className="flex flex-col items-center mb-7">
              <img src="/logo.png" alt="AptiNexus" className="h-14 w-14 object-contain mb-3" />
              <h1 className="text-base font-extrabold text-center tracking-wide uppercase" style={{ color: '#1A1F5E' }}>
                Reset Password
              </h1>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Sri Sairam Engineering College</p>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-start justify-between relative"
                >
                  <div className="flex items-start space-x-2 pr-6">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError('')}
                    className="absolute top-2 right-2 text-rose-400 hover:text-rose-600 transition-colors font-bold text-sm leading-none focus:outline-none cursor-pointer select-none"
                    aria-label="Close alert"
                  >
                    &times;
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {!submitted ? (
              <>
                <p className="text-xs text-slate-500 mb-4 text-center">
                  Enter your registered institutional email address and we'll send you a password reset link.
                </p>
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

                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                    <FiMail className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder={role === 'student' ? 'student@sairamtap.edu.in' : 'staff@example.com'}
                      className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                      required
                    />
                  </div>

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
                      : 'Send Reset Link'
                    }
                  </button>
                </form>
              </>
            ) : (
              <div className="text-center py-2 space-y-3">
                <div className="w-12 h-12 rounded-full bg-green-50 border border-green-200 flex items-center justify-center mx-auto">
                  <FiCheckCircle className="w-6 h-6 text-green-500" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Reset Link Sent!</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  We've sent a password reset link to <strong>{email.trim().toLowerCase()}</strong>. Check your inbox.
                </p>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 text-center">
              <Link to="/login" className="inline-flex items-center space-x-1.5 text-xs text-slate-400 hover:text-primary hover:underline transition-colors">
                <FiArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default ForgotPassword;
