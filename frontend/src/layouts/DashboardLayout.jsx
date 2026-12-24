import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import {
  FiGrid, FiBook, FiUser, FiSettings, FiFileText, FiAward, FiUsers
} from 'react-icons/fi';

const DashboardLayout = () => {
  const { user } = useAuth();

  const menuConfig = {
    admin: [
      { name: 'Dashboard Overview', path: '/admin/dashboard', icon: FiGrid },
      { name: 'Manage Faculty',     path: '/admin?tab=faculty',   icon: FiUsers },
      { name: 'Manage Students',    path: '/admin?tab=students',  icon: FiUser },
      { name: 'Global Settings',    path: '/admin?tab=settings',  icon: FiSettings }
    ],
    faculty: [
      { name: 'Faculty Dashboard',    path: '/faculty/dashboard', icon: FiGrid },
      { name: 'Question Bank',        path: '/faculty/questions', icon: FiBook },
      { name: 'Tests & Assignments',  path: '/faculty/tests',     icon: FiFileText },
      { name: 'Student Results',      path: '/faculty/results',   icon: FiAward }
    ]
  };

  const menuItems = user && user.role !== 'student' ? menuConfig[user.role] || [] : [];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="flex flex-col">
        
        {/* Horizontal Navigation for Faculty/Admin (Students use their own internal tabs) */}
        {menuItems.length > 0 && (
          <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <nav className="flex space-x-6 overflow-x-auto scrollbar-thin py-3">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      end={!item.path.includes('?')}
                      className={({ isActive }) =>
                        `flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                          isActive
                            ? 'bg-primary/10 text-primary'
                            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                        }`
                      }
                    >
                      <Icon className="w-4.5 h-4.5 shrink-0" />
                      <span>{item.name}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        <main className="flex-1 w-full min-h-[calc(100vh-80px)] p-5 md:p-8 transition-all duration-300">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
