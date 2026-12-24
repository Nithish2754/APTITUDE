import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FiMenu, FiX, FiLogOut, FiLayout } from 'react-icons/fi';
import StreakBadge from './StreakBadge';
import UserAvatar from './UserAvatar';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    document.body.classList.remove('dark');
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('theme');
  }, []);

  const handleLogout = async () => {
    try {
      const role = user?.role;
      if (role !== 'admin') navigate('/');
      await logout();
      if (role === 'admin') navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const navLinks = [
    { name: 'Domains', path: '/#domains' },
    { name: 'Workflow', path: '/#workflow' },
    { name: 'Questions', path: '/#faq' },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-background border-b border-slate-200">
      <div className="container">
        <div className="flex items-center justify-between h-16">
          {/* Wordmark */}
          <Link to="/" aria-label="AptiNexus Home" className="flex items-center space-x-2.5">
            <img src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-base font-semibold text-slate-900 font-manrope tracking-tight">
              AptiNexus
            </span>
          </Link>

          {/* Desktop Navigation */}
          {!user && (
            <div className="hidden md:flex items-center space-x-8">
              {navLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.path}
                  className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  {link.name}
                </a>
              ))}
            </div>
          )}

          {/* Right Controls */}
          <div className="hidden md:flex items-center space-x-3">
            {user && user.role === 'student' && <StreakBadge user={user} />}
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  className="key px-3 py-1.5"
                >
                  <UserAvatar name={user.name} src={user.avatar} size="sm" />
                  <span className="text-xs font-semibold text-slate-900">{user.name}</span>
                </button>

                {dropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                    <div className="cut absolute right-0 mt-2 w-56 shadow-lg p-1.5 z-20">
                      <div className="px-3 py-2 border-b border-slate-200 text-left">
                        <p className="text-xs text-slate-500">Signed in</p>
                        <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">{user.email}</p>
                      </div>
                      <Link
                        to={`/${user.role}`}
                        className="flex items-center space-x-2 px-3 py-2 mt-1 text-xs font-medium rounded-md text-slate-700 hover:bg-slate-50 transition-colors"
                        onClick={() => setDropdownOpen(false)}
                      >
                        <FiLayout aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>Open workspace</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => { setDropdownOpen(false); handleLogout(); }}
                        className="w-full flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded-md text-danger hover:bg-slate-50 text-left transition-colors"
                      >
                        <FiLogOut aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center space-x-2.5">
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-md text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="key key--primary px-4 text-sm whitespace-nowrap"
                >
                  Register
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger */}
          <div className="flex items-center md:hidden">
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="key p-2"
            >
              {mobileMenuOpen ? <FiX aria-hidden="true" className="w-5 h-5" /> : <FiMenu aria-hidden="true" className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-background border-t border-slate-200 py-4 px-4 space-y-3">
          {!user && (
            <div className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.path}
                  className="py-2.5 px-3 rounded-md font-medium text-slate-700 hover:bg-slate-50 text-sm text-left"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {link.name}
                </a>
              ))}
            </div>
          )}

          {user ? (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
              <Link
                to={`/${user.role}`}
                className="key text-xs"
                onClick={() => setMobileMenuOpen(false)}
              >
                Workspace
              </Link>
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                className="key text-xs text-danger"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
              <Link
                to="/login"
                className="key text-sm"
                onClick={() => setMobileMenuOpen(false)}
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="key key--primary text-sm"
                onClick={() => setMobileMenuOpen(false)}
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
