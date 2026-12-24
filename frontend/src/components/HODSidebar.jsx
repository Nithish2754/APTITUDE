import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  FiChevronLeft, FiChevronRight, FiGrid, FiUsers, FiBriefcase,
  FiTrendingUp, FiBook, FiFileText, FiAward, FiSettings, FiUser, FiLogOut
} from 'react-icons/fi';
import { getDepartmentFromHODEmail } from '../utils/roleUtils';

const HODSidebar = ({ isCollapsed, setIsCollapsed }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const departmentName = getDepartmentFromHODEmail(user?.email || '');

  const menuItems = [
    { name: 'Dashboard',            path: '/hod/dashboard',           icon: FiGrid },
    { name: 'Student Management',   path: '/hod/students',            icon: FiUsers },
    { name: 'Faculty Management',   path: '/hod/faculty',             icon: FiBriefcase },
    { name: 'Department Analytics', path: '/hod/analytics',           icon: FiTrendingUp },
    { name: 'Question Bank',        path: '/hod/questions',           icon: FiBook },
    { name: 'Mock Tests',           path: '/hod/tests',               icon: FiFileText },
    { name: 'Student Results',      path: '/hod/results',             icon: FiAward },
    { name: 'Reports',              path: '/hod/reports',             icon: FiFileText },
    { name: 'Department Settings',  path: '/hod/settings',            icon: FiSettings },
    { name: 'Profile',              path: '/hod/profile',             icon: FiUser }
  ];

  return (
    <aside
      className={`fixed top-20 left-0 h-[calc(100vh-80px)] z-40 bg-white border-r border-slate-200 flex flex-col justify-between transition-all duration-300 shadow-sm ${
        isCollapsed ? 'w-20' : 'w-68'
      }`}
    >
      {/* Collapse toggle */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -right-3.5 top-6 w-7 h-7 rounded-full bg-white border border-slate-200 hover:border-primary hover:bg-primary/5 flex items-center justify-center text-slate-400 hover:text-primary transition-all shadow-sm"
      >
        {isCollapsed
          ? <FiChevronRight className="w-3.5 h-3.5" />
          : <FiChevronLeft  className="w-3.5 h-3.5" />}
      </button>

      {/* Nav items */}
      <div className="flex-1 py-6 px-3 overflow-y-auto">
        {!isCollapsed && (
          <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 px-3 mb-5">
            HOD Portal ({departmentName})
          </p>
        )}

        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 relative ${
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-slate-500 hover:bg-slate-55/40 hover:text-slate-800'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Left accent bar */}
                    <span
                      className={`absolute left-0 w-1 h-8 rounded-r-full transition-all ${
                        isActive ? 'bg-primary opacity-100' : 'opacity-0'
                      }`}
                    />
                    <Icon className="w-5 h-5 shrink-0" />
                    {!isCollapsed && <span className="truncate">{item.name}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* User footer */}
      <div className="p-3 border-t border-slate-100 bg-slate-50">
        {!isCollapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5 min-w-0">
              <img
                src={user?.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(user?.name || '')}`}
                alt={user?.name}
                className="w-9 h-9 rounded-xl object-cover border border-primary/20 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-800 truncate leading-tight">{user?.name}</p>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold capitalize"
                  style={{ background: 'rgba(59,79,232,0.10)', color: '#3B4FE8' }}>
                  HOD
                </span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-2 rounded-xl text-slate-400 hover:text-danger hover:bg-rose-50 transition-all shrink-0 cursor-pointer"
            >
              <FiLogOut className="w-4.5 h-4.5" />
            </button>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-2.5 rounded-xl text-slate-400 hover:text-danger hover:bg-rose-50 transition-all cursor-pointer"
            >
              <FiLogOut className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default HODSidebar;
