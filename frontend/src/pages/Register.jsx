import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMail, FiLock, FiUser, FiEye, FiEyeOff, FiAlertCircle } from 'react-icons/fi';
import { validateInstitutionalEmail } from '../utils/validation';

const Register = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole]             = useState('student');
  const [name, setName]             = useState('');
  const [email, setEmail]           = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword]     = useState('');
  const [confirmPw, setConfirmPw]   = useState('');
  const [showPw, setShowPw]         = useState(false);
  const [error, setError]           = useState('');
  const [loading, setLoading]       = useState(false);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name || !email || !password || !confirmPw)
      return setError('Please fill in all required fields.');

    const validation = validateInstitutionalEmail(email, role);
    if (!validation.isValid) {
      return setError(validation.error);
    }

    if (password !== confirmPw)
      return setError('Passwords do not match.');
    if (password.length < 6)
      return setError('Password must be at least 6 characters.');

    setLoading(true);
    try {
      // Register user and get profile (including role)
      const profile = await register(name, email.trim(), password, role, department);
      // Navigate based on role
      if (profile?.role === 'student') {
        navigate('/email-verification');
      } else if (profile) {
        navigate(`/${profile.role}`);
      } else {
        // Fallback to original role logic
        if (role === 'student') {
          navigate('/email-verification');
        } else {
          navigate('/faculty');
        }
      }
    } catch (err) {
      const code = err.code || '';
      if (code === 'auth/email-already-in-use')
        setError('This email is already registered. Please log in.');
      else if (code === 'auth/invalid-email')
        setError('Please enter a valid email address.');
      else if (code === 'auth/weak-password')
        setError('Password too weak — use at least 6 characters.');
      else {
        console.error(err);
        setError(err.message || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const departments = [
    'Computer Science & Engineering',
    'Information Technology',
    'Electronics & Communication',
    'Electrical & Electronics',
    'Mechanical Engineering',
    'Civil Engineering',
    'Artificial Intelligence & ML',
    'Data Science',
    'Cyber Security',
    'Other'
  ];

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 py-10"
      style={{ background: 'linear-gradient(135deg, #f0f2f8 0%, #e8ecf7 100%)' }}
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
            {/* Logo */}
            <div className="flex flex-col items-center mb-6">
              <img src="/logo.png" alt="AptiNexus" className="h-14 w-14 object-contain mb-3" />
              <h1 className="text-base font-extrabold text-center uppercase tracking-wide" style={{ color: '#1A1F5E' }}>
                New Registration
              </h1>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Sri Sairam Engineering College</p>
            </div>

            {/* Error */}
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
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

              {/* Full Name */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiUser className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input type="text" value={name} onChange={e => setName(e.target.value)}
                  placeholder="Full Name"
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                />
              </div>

              {/* Department */}
              <select
                value={department} onChange={e => setDepartment(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-slate-50 text-slate-700 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all"
              >
                <option value="">Select Department (optional)</option>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>

              {/* Email — plain, no domain suffix */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiMail className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder={role === 'student' ? 'student@sairamtap.edu.in' : 'staff@example.com'}
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                />
              </div>

              {/* Password */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiLock className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="px-3 text-slate-400 hover:text-slate-600 transition-colors">
                  {showPw ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              </div>

              {/* Confirm Password */}
              <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 transition-all overflow-hidden">
                <FiLock className="ml-3 w-4 h-4 text-slate-400 shrink-0" />
                <input type="password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)}
                  placeholder="Confirm Password"
                  className="flex-1 px-3 py-2.5 text-sm bg-transparent text-slate-800 placeholder-slate-400 focus:outline-none"
                  required
                />
              </div>

              {/* Register */}
              <button type="submit" disabled={loading}
                className="w-full py-2.5 rounded-lg text-white font-bold text-sm transition-all disabled:opacity-60 flex items-center justify-center"
                style={{ background: '#C0392B' }}
              >
                {loading
                  ? <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                  : 'Register'
                }
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center space-x-4 text-xs text-slate-400">
              <Link to="/login" className="font-semibold text-primary hover:underline">Back to Login</Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
