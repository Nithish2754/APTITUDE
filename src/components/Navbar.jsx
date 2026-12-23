import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FiMenu, FiX, FiLogOut, FiLayout } from 'react-icons/fi';
import StreakBadge from './StreakBadge';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Always enforce light mode — no dark class ever added
  useEffect(() => {
    document.body.classList.remove('dark');
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('theme');
  }, []);

  const handleLogout = async () => {
    try {
      const role = user?.role;
      
      // Navigate to public landing page BEFORE clearing auth state
      // This prevents ProtectedRoute from intercepting the null user and redirecting to /login
      if (role !== 'admin') {
        navigate('/');
      }
      
      await logout();
      
      if (role === 'admin') {
        navigate('/login');
      }
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'About', path: '/#about' },
    { name: 'Features', path: '/#features' },
    { name: 'Dashboard', path: user ? `/${user.role}` : '/login', authRequired: true }
  ];

  return (
    <nav className={user ? "relative bg-white z-50" : "fixed top-0 left-0 right-0 z-50 glass-nav"}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">

          {/* Logo */}
          <Link to="/" className="flex items-center space-x-3">
            <img src="/logo.png" alt="AptiNexus" className="h-10 w-auto object-contain" />
          </Link>

          {/* Desktop Nav Links */}
          {!user && (
            <div className="hidden md:flex items-center space-x-8">
            {navLinks.map((link) => {
              if (link.authRequired && !user) return null;
              if (link.studentOnly && (!user || user.role !== 'student')) return null;
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  className="font-semibold text-slate-600 hover:text-primary transition-colors duration-200 text-sm"
                >
                  {link.name}
                </Link>
              );
            })}
          </div>
          )}

          {/* Right Side */}
          <div className="hidden md:flex items-center space-x-4">
            {user && user.role === 'student' && (
              <StreakBadge user={user} />
            )}
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                  className="flex items-center space-x-3 p-1.5 pr-4 rounded-2xl bg-white border border-slate-200 shadow-premium hover:shadow-md hover:border-primary/30 transition-all duration-200"
                >
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(user.name)}`}
                    alt={user.name}
                    className="w-9 h-9 rounded-xl object-cover bg-primary/10 border border-primary/20"
                  />
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-800 leading-tight">{user.name}</p>
                    <p className="text-[10px] text-primary font-semibold capitalize">{user.role}</p>
                  </div>
                </button>

                {dropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                    <div className="absolute right-0 mt-3 w-56 rounded-2xl bg-white border border-slate-200 shadow-premium p-2 z-20">
                      <div className="px-3 py-2.5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Signed in as</p>
                        <p className="text-sm font-semibold text-slate-800 truncate mt-0.5">{user.email}</p>
                      </div>
                      <div className="h-px bg-slate-100 my-1" />
                      <Link
                        to={`/${user.role}`}
                        className="flex items-center space-x-2.5 px-3.5 py-2.5 text-sm rounded-xl text-slate-600 hover:bg-primary/5 hover:text-primary transition-all duration-150"
                        onClick={() => setDropdownOpen(false)}
                      >
                        <FiLayout className="w-4 h-4" />
                        <span>Go to Dashboard</span>
                      </Link>
                      <button
                        onClick={() => { setDropdownOpen(false); handleLogout(); }}
                        className="w-full flex items-center space-x-2.5 px-3.5 py-2.5 text-sm rounded-xl text-danger hover:bg-rose-50 transition-all duration-150 text-left"
                      >
                        <FiLogOut className="w-4 h-4" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center space-x-3">
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:text-primary transition-all duration-200 text-sm"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-premium hover:shadow-glow transition-all duration-200"
                  style={{ background: 'linear-gradient(135deg, #3B4FE8, #7B3FF2)' }}
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger */}
          <div className="flex items-center md:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-primary/10 hover:text-primary transition-all"
            >
              {mobileMenuOpen ? <FiX className="w-5 h-5" /> : <FiMenu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-t border-slate-100 py-4 px-6 space-y-4 shadow-xl">
          {!user && (
            <div className="flex flex-col space-y-1">
            {navLinks.map((link) => {
              if (link.authRequired && !user) return null;
              if (link.studentOnly && (!user || user.role !== 'student')) return null;
              return (
                <Link
                  key={link.name}
                  to={link.path}
                  className="py-2.5 px-3 rounded-xl font-semibold text-slate-600 hover:bg-primary/5 hover:text-primary transition-all text-sm"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {link.name}
                </Link>
              );
            })}
          </div>
          )}

          {!user && <div className="h-px bg-slate-100" />}

          {user ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-2">
                <div className="flex items-center space-x-3">
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(user.name)}`}
                    alt={user.name}
                    className="w-10 h-10 rounded-xl border border-primary/20"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-800">{user.name}</p>
                    <p className="text-xs text-primary font-semibold capitalize">{user.role}</p>
                  </div>
                </div>
                {user.role === 'student' && (
                  <StreakBadge user={user} compact={true} />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to={`/${user.role}`}
                  className="flex items-center justify-center space-x-1.5 p-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:border-primary hover:text-primary transition-all"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <FiLayout className="w-4 h-4" />
                  <span>Dashboard</span>
                </Link>
                <button
                  onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                  className="flex items-center justify-center space-x-1.5 p-2.5 rounded-xl bg-danger text-white text-sm font-semibold hover:bg-red-600 transition-all"
                >
                  <FiLogOut className="w-4 h-4" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col space-y-2">
              <Link
                to="/login"
                className="w-full text-center py-2.5 rounded-xl font-semibold border border-slate-200 text-slate-600 hover:border-primary hover:text-primary transition-all text-sm"
                onClick={() => setMobileMenuOpen(false)}
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="w-full text-center py-2.5 rounded-xl font-bold text-white shadow-premium text-sm"
                style={{ background: 'linear-gradient(135deg, #3B4FE8, #7B3FF2)' }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Sign Up Free
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
