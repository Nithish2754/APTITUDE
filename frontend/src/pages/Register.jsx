import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FiMail, FiLock, FiUser, FiEye, FiEyeOff, FiAlertCircle, FiArrowLeft, FiCheckCircle } from 'react-icons/fi';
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
      const timer = setTimeout(() => setError(''), 5000);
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
      const profile = await register(name, email.trim(), password, role, department);
      if (profile?.role) {
        navigate(`/${profile.role}`);
      } else {
        navigate(`/${role}`);
      }
    } catch (err) {
      if (err.status === 409) {
        setError('This email is already registered. Please log in.');
      } else {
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
    <div className="min-h-screen bg-background text-slate-900 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Institutional Brief */}
      <div className="hidden lg:flex lg:col-span-5 bg-slate-50 border-r border-slate-200 p-12 flex-col justify-between text-left">
        <Link to="/" className="inline-flex items-center space-x-2.5">
          <img src="/logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
          <span className="text-base font-semibold text-slate-900 font-manrope">AptiNexus</span>
        </Link>

        <div className="space-y-6 max-w-md">
          <h2 className="text-2xl font-semibold text-slate-900 leading-tight">
            Create your department aptitude account.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            New accounts activate immediately so students enter the assessment workspace right after registration.
          </p>
          <ul className="space-y-3 text-xs text-slate-600 pt-2">
            <li className="flex items-center space-x-2.5">
              <FiCheckCircle aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
              <span>Student accounts use <code className="font-mono text-slate-900">@sairamtap.edu.in</code></span>
            </li>
            <li className="flex items-center space-x-2.5">
              <FiCheckCircle aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
              <span>Department selection links your account to batch tests</span>
            </li>
            <li className="flex items-center space-x-2.5">
              <FiCheckCircle aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
              <span>Full practice arena and timed proctored assessments</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">Sri Sairam Engineering College</p>
      </div>

      {/* Right Registration Form */}
      <div className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10 bg-background">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex items-center space-x-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors">
              <FiArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Back to home</span>
            </Link>
            <img src="/logo.png" alt="AptiNexus" width={32} height={32} className="h-8 w-8 lg:hidden" />
          </div>

          <div className="text-left">
            <h1 className="text-2xl font-semibold text-slate-900">New registration</h1>
            <p className="text-sm text-slate-500 mt-1">Register your student or staff account.</p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-md bg-slate-50 border border-danger text-danger text-xs flex items-start justify-between">
              <div className="flex items-start space-x-2">
                <FiAlertCircle aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button type="button" aria-label="Dismiss error" onClick={() => setError('')} className="text-slate-500 hover:text-slate-900 font-semibold ml-2">&times;</button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            <fieldset>
              <legend className="block text-xs font-semibold text-slate-800 mb-1.5">Account type</legend>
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
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-800 mb-1.5">Full name</label>
              <div className="relative">
                <FiUser aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                  required
                  autoComplete="name"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-dept" className="block text-xs font-semibold text-slate-800 mb-1.5">Department</label>
              <select
                id="reg-dept"
                name="department"
                value={department}
                onChange={e => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-800"
              >
                <option value="">Select department (optional)</option>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-800 mb-1.5">Email address</label>
              <div className="relative">
                <FiMail aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder={role === 'student' ? 'student@sairamtap.edu.in' : 'faculty@sairam.edu.in or staff email'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                  required
                  autoComplete="email"
                />
              </div>
              {role === 'faculty' && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Use your <code className="font-mono">@sairam.edu.in</code> or staff email (not student <code className="font-mono">@sairamtap.edu.in</code>).
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-800 mb-1.5">Password</label>
                <div className="relative">
                  <FiLock aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-9 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                    required
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPw ? <FiEyeOff aria-hidden="true" className="w-4 h-4" /> : <FiEye aria-hidden="true" className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reg-confirm" className="block text-xs font-semibold text-slate-800 mb-1.5">Confirm password</label>
                <div className="relative">
                  <FiLock aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-confirm"
                    name="confirmPassword"
                    type="password"
                    value={confirmPw}
                    onChange={e => setConfirmPw(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900 placeholder-slate-400"
                    required
                    autoComplete="new-password"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="key key--primary w-full py-2.5 text-sm font-semibold mt-2"
            >
              {loading ? (
                <svg aria-hidden="true" className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                'Create account'
              )}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 pt-4 border-t border-slate-200">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;
