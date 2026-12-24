import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiMail, FiLock, FiArrowLeft, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';

export default function ForgotPassword() {
  const { forgotPassword } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState('idle');
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setMsg('Please enter your registered email address.');
      setStatus('error');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setMsg('New password must be at least 6 characters long.');
      setStatus('error');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg('Passwords do not match.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    setMsg('');
    try {
      await forgotPassword(email.trim(), newPassword);
      setStatus('sent');
    } catch (err) {
      setStatus('error');
      setMsg(err.message || 'Could not update password. Please check your email.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-900 flex items-center justify-center p-6">
      <div className="cut w-full max-w-md p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/login"
            className="inline-flex items-center space-x-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <FiArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Back to sign in</span>
          </Link>
          <img src="/logo.png" alt="AptiNexus" width={32} height={32} className="h-8 w-8 object-contain" />
        </div>

        <div className="text-left">
          <h1 className="text-2xl font-semibold text-slate-900">Reset password</h1>
          <p className="text-sm text-slate-500 mt-1">
            Enter your registered email address and set a new password.
          </p>
        </div>

        {status === 'sent' ? (
          <div className="text-left space-y-5 pt-2">
            <div className="p-4 rounded-md bg-slate-50 border border-success text-slate-800 flex items-start space-x-3">
              <FiCheckCircle aria-hidden="true" className="w-5 h-5 text-success shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold text-sm text-slate-900">Password updated</p>
                <p className="mt-1">
                  Your password for <strong>{email}</strong> has been updated.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="key key--primary w-full py-2.5 text-sm font-semibold"
            >
              Sign in now
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            {status === 'error' && (
              <div role="alert" className="flex items-center space-x-2 p-3 rounded-md bg-slate-50 border border-danger text-danger text-xs font-medium">
                <FiAlertCircle aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>{msg}</span>
              </div>
            )}

            <div>
              <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-800 mb-1.5">Registered email</label>
              <div className="relative">
                <FiMail aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="your.email@sairamtap.edu.in"
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label htmlFor="forgot-new-password" className="block text-xs font-semibold text-slate-800 mb-1.5">New password</label>
              <div className="relative">
                <FiLock aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-new-password"
                  name="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900"
                  required
                  autoComplete="new-password"
                />
              </div>
            </div>

            <div>
              <label htmlFor="forgot-confirm" className="block text-xs font-semibold text-slate-800 mb-1.5">Confirm new password</label>
              <div className="relative">
                <FiLock aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-confirm"
                  name="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-md border border-slate-300 bg-background text-sm text-slate-900"
                  required
                  autoComplete="new-password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={status === 'loading'}
              className="key key--primary w-full py-2.5 text-sm font-semibold"
            >
              {status === 'loading' ? 'Updating…' : 'Reset password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
