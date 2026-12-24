import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMail, FiCheckCircle, FiRefreshCw, FiAlertCircle } from 'react-icons/fi';

const EmailVerification = () => {
  const { user, checkEmailVerification, resendVerificationEmailForCurrent } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resent, setResent]   = useState(false);
  const [error, setError]     = useState('');

  // Redirect verified users or non-student users to their respective dashboards automatically
  useEffect(() => {
    if (user) {
      if (user.role !== 'student' || user.emailVerified) {
        navigate(`/${user.role}`, { replace: true });
      }
    }
  }, [user, navigate]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (resent) {
      const timer = setTimeout(() => {
        setResent(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [resent]);

  const handleResend = async () => {
    setLoading(true);
    setResent(false);
    setError('');
    try {
      await resendVerificationEmailForCurrent();
      setResent(true);
    } catch (err) {
      setError(err.message || 'Failed to resend verification email.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async () => {
    setVerifying(true);
    setError('');
    try {
      const isVerified = await checkEmailVerification();
      if (isVerified) {
        navigate(user ? `/${user.role}` : '/login');
      } else {
        setError('Your email is still not verified. Please check your inbox and click the verification link.');
      }
    } catch (err) {
      setError(err.message || 'Failed to check verification status.');
    } finally {
      setVerifying(false);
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

          <div className="p-8 text-center">
            <img src="/logo.png" alt="AptiNexus" className="h-14 w-14 object-contain mx-auto mb-4" />

            {/* Animated mail icon */}
            <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center mx-auto mb-4">
              <FiMail className="w-8 h-8 text-primary animate-bounce" />
            </div>

            <h2 className="text-base font-extrabold uppercase tracking-wide mb-1" style={{ color: '#1A1F5E' }}>
              Verify Your Email
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              A verification link has been sent to{' '}
              <strong className="text-slate-700">{user?.email || 'your email'}</strong>.
              Please click the link to activate your account.
            </p>

            <AnimatePresence>
              {resent && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-green-600 text-xs flex items-start justify-between relative"
                >
                  <div className="flex items-start space-x-2 pr-6">
                    <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5 text-green-500" />
                    <span>Verification email resent successfully.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResent(false)}
                    className="absolute top-2 right-2 text-green-400 hover:text-green-600 transition-colors font-bold text-sm leading-none focus:outline-none cursor-pointer select-none"
                    aria-label="Close alert"
                  >
                    &times;
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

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

            <div className="space-y-3">
              <button
                onClick={handleContinue}
                disabled={verifying}
                className="w-full py-2.5 rounded-lg text-white font-bold text-sm flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-60"
                style={{ background: '#C0392B' }}
              >
                {verifying ? (
                  <svg className="animate-spin h-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                ) : (
                  <FiCheckCircle className="w-4 h-4" />
                )}
                <span>{verifying ? 'Checking...' : "I've Verified — Continue"}</span>
              </button>

              <button
                onClick={handleResend}
                disabled={loading}
                className="w-full py-2.5 rounded-lg text-sm font-semibold border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 flex items-center justify-center space-x-2 transition-all disabled:opacity-60 cursor-pointer"
              >
                <FiRefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'Sending...' : 'Resend Email'}</span>
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100">
              <Link to="/login" className="text-xs text-slate-400 hover:text-primary hover:underline transition-colors">
                Back to Login
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default EmailVerification;
