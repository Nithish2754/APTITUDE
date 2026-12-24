import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { motion, AnimatePresence } from 'framer-motion';
import { FiLock, FiAlertCircle, FiCheckCircle, FiArrowLeft } from 'react-icons/fi';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!password || !confirmPassword) {
      return setError('Please fill in both fields.');
    }
    if (password !== confirmPassword) {
      return setError('Passwords do not match.');
    }
    if (password.length < 6) {
      return setError('Password must be at least 6 characters.');
    }

    setLoading(true);
    // Simulate API reset delay
    setTimeout(() => {
      setSubmitted(true);
      setLoading(false);
    }, 1200);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-slate-800 transition-colors duration-300">
      <Navbar />

      <div className="flex-1 flex items-center justify-center pt-32 pb-20 px-4 sm:px-6 lg:px-8 grid-pattern relative">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[350px] h-[350px] bg-primary/5 rounded-full blur-[80px] pointer-events-none"></div>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          <div className="glass p-8 sm:p-10 rounded-3xl border border-slate-200/60 shadow-premium text-left">
            <div className="text-center mb-8">
              <img src="/logo.png" alt="AptiNexus" className="h-10 mx-auto mb-4" />
              <h2 className="text-2xl font-extrabold font-manrope text-slate-800">
                Set new password
              </h2>
              <p className="text-xs text-slate-400 mt-2 font-medium">
                Create a strong password to secure your account.
              </p>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-danger text-sm flex items-center justify-between relative"
                >
                  <div className="flex items-center space-x-2.5 pr-6">
                    <FiAlertCircle className="w-5 h-5 shrink-0" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError('')}
                    className="absolute top-2 right-2 text-rose-400 hover:text-rose-600 transition-colors font-bold text-base leading-none focus:outline-none cursor-pointer select-none"
                    aria-label="Close alert"
                  >
                    &times;
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {!submitted ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    New Password
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                      <FiLock className="w-5 h-5" />
                    </span>
                    <input 
                      type="password" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200 bg-white/50 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-200 text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                      <FiLock className="w-5 h-5" />
                    </span>
                    <input 
                      type="password" 
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200 bg-white/50 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-200 text-sm"
                      required
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 rounded-xl bg-primary hover:bg-primary-dark disabled:bg-primary/50 text-white font-semibold shadow-premium hover:shadow-glow flex items-center justify-center transition-all duration-200 mt-4"
                >
                  {loading ? (
                    <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                  ) : 'Reset Password'}
                </button>
              </form>
            ) : (
              <div className="text-center py-4 space-y-4">
                <div className="p-3 bg-success/10 text-success rounded-full w-14 h-14 flex items-center justify-center mx-auto mb-2">
                  <FiCheckCircle className="w-8 h-8" />
                </div>
                <h4 className="text-lg font-bold text-slate-800">Password Configured</h4>
                <p className="text-sm text-slate-400 font-medium">
                  Your password has been updated. You can now access your account using your new credentials.
                </p>
                <Link 
                  to="/login" 
                  className="w-full inline-block text-center py-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold shadow-premium transition-colors"
                >
                  Sign In
                </Link>
              </div>
            )}

            <div className="h-px bg-slate-200 my-6"></div>

            <Link 
              to="/login"
              className="flex items-center justify-center space-x-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
            >
              <FiArrowLeft className="w-4 h-4" />
              <span>Back to Login</span>
            </Link>
          </div>
        </motion.div>
      </div>

      <Footer />
    </div>
  );
};

export default ResetPassword;
