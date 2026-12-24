import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import StreakBadge from '../components/StreakBadge';
import UserAvatar from '../components/UserAvatar';
import {
  FiGrid, FiBook, FiUser, FiSettings, FiFileText, FiAward, FiUsers,
  FiBookmark, FiTrendingUp, FiShield, FiLayers, FiUserCheck, FiLogOut,
  FiMenu, FiX, FiHome, FiActivity
} from 'react-icons/fi';

const DashboardLayout = ({ customMenuItems = null, portalLabel = null }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const menuConfig = {
    student: [
      { name: 'Overview',        path: '/student/dashboard',   icon: FiGrid,       match: (loc) => loc.pathname === '/student' || (loc.pathname === '/student/dashboard' && (!loc.search || loc.search.includes('tab=dashboard'))) || loc.search === '?tab=dashboard' },
      { name: 'Practice arena',  path: '/student/practice',    icon: FiBook,       match: (loc) => loc.pathname === '/student/practice' || loc.search.includes('tab=practice') },
      { name: 'Leaderboard',     path: '/student/leaderboard', icon: FiTrendingUp, match: (loc) => loc.pathname === '/student/leaderboard' || loc.search.includes('tab=leaderboard') },
      { name: 'Saved questions', path: '/student/bookmarks',   icon: FiBookmark,   match: (loc) => loc.pathname === '/student/bookmarks' || loc.search.includes('tab=bookmarks') },
      { name: 'Profile',         path: '/student/profile',     icon: FiUser,       match: (loc) => loc.pathname === '/student/profile' || loc.search.includes('tab=profile') },
    ],
    faculty: [
      { name: 'Overview',            path: '/faculty/dashboard', icon: FiGrid },
      { name: 'Question bank',       path: '/faculty/questions', icon: FiBook },
      { name: 'Tests and schedule',  path: '/faculty/tests',     icon: FiFileText },
      { name: 'Student results',     path: '/faculty/results',   icon: FiAward },
    ],
    admin: [
      { name: 'Overview',       path: '/admin?tab=dashboard',          icon: FiGrid,      match: (loc) => !loc.search || loc.search.includes('tab=dashboard') },
      { name: 'All users',      path: '/admin?tab=user-management',    icon: FiUsers,     match: (loc) => loc.search.includes('tab=user-management') },
      { name: 'Faculty',        path: '/admin?tab=faculty-management', icon: FiUserCheck, match: (loc) => loc.search.includes('tab=faculty') },
      { name: 'Students',       path: '/admin?tab=student-management', icon: FiUser,      match: (loc) => loc.search.includes('tab=student') },
      { name: 'HOD directory',  path: '/admin?tab=hod-management',     icon: FiShield,    match: (loc) => loc.search.includes('tab=hod') },
      { name: 'Question bank',  path: '/admin?tab=question-bank',      icon: FiBook,      match: (loc) => loc.search.includes('tab=question') },
      { name: 'Analytics',      path: '/admin?tab=analytics',          icon: FiActivity,  match: (loc) => loc.search.includes('tab=analytics') },
      { name: 'Categories',     path: '/admin?tab=categories',         icon: FiLayers,    match: (loc) => loc.search.includes('tab=categories') },
      { name: 'Settings',       path: '/admin?tab=settings',           icon: FiSettings,  match: (loc) => loc.search.includes('tab=settings') },
      { name: 'Profile',        path: '/admin?tab=profile',            icon: FiUser,      match: (loc) => loc.search.includes('tab=profile') },
    ],
  };

  const menuItems = customMenuItems || (user ? menuConfig[user.role] || [] : []);

  const isItemActive = (item) => {
    if (typeof item.match === 'function') return item.match(location);
    return location.pathname === item.path;
  };

  const activeItem = menuItems.find(isItemActive) || menuItems[0];

  const handleLogout = async () => {
    const role = user?.role;
    if (role !== 'admin') navigate('/');
    await logout();
    if (role === 'admin') navigate('/login');
  };

  const roleBadgeLabel = portalLabel || (
    user?.role === 'faculty' ? 'Faculty workspace'
    : user?.role === 'admin' ? 'System administration'
    : user?.role === 'hod' ? 'Department head'
    : 'Student portal'
  );

  const SidebarContent = ({ onSelect }) => (
    <div className="flex flex-col h-full bg-background">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <Link to="/" aria-label="AptiNexus Home" onClick={onSelect} className="flex items-center space-x-2.5">
          <img src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
          <div className="text-left">
            <span className="block text-sm font-semibold text-slate-900 font-manrope leading-none">
              AptiNexus
            </span>
            <span className="block text-xs text-primary font-medium mt-0.5">
              {roleBadgeLabel}
            </span>
          </div>
        </Link>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item);
          return (
            <Link
              key={item.name}
              to={item.path}
              onClick={onSelect}
              className={`flex items-center space-x-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                active
                  ? 'bg-slate-50 text-primary border-l-2 border-primary font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon aria-hidden="true" className={`w-4 h-4 shrink-0 ${active ? 'text-primary' : 'text-slate-400'}`} />
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 bg-background space-y-2 shrink-0">
        {user && (
          <div className="flex items-center space-x-3 px-2 py-1.5">
            <UserAvatar name={user.name} src={user.avatar} size="sm" />
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
              <p className="text-xs text-slate-500 truncate">{user.department || user.email}</p>
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <Link
            to="/"
            onClick={onSelect}
            className="key text-xs"
          >
            <FiHome aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Home</span>
          </Link>
          <button
            type="button"
            onClick={() => { onSelect?.(); handleLogout(); }}
            className="key text-xs text-danger"
          >
            <FiLogOut aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-slate-900 flex">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-background sticky top-0 h-screen">
        <SidebarContent onSelect={() => {}} />
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-background border-r border-slate-200 h-full z-10 shadow-xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="key absolute top-3.5 right-3 p-1.5"
              aria-label="Close navigation"
            >
              <FiX aria-hidden="true" className="w-4 h-4" />
            </button>
            <SidebarContent onSelect={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col bg-background">
        <header className="h-16 bg-background border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center space-x-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="key lg:hidden p-2"
              aria-label="Open navigation"
            >
              <FiMenu aria-hidden="true" className="w-4 h-4" />
            </button>
            <div className="text-left min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {activeItem?.name || 'Workspace'}
              </p>
              <p className="text-xs text-slate-500 truncate">{roleBadgeLabel}</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {user?.department && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
                {user.department}
              </span>
            )}
            {user?.role === 'student' && <StreakBadge user={user} compact={true} />}
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-semibold text-primary capitalize">
              {user?.role}
            </span>
          </div>
        </header>

        <main className="flex-1 bg-background p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
