import React from 'react';
import DashboardLayout from './DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { getDepartmentFromHODEmail } from '../utils/roleUtils';
import {
  FiGrid, FiUsers, FiBriefcase, FiTrendingUp, FiBook,
  FiFileText, FiAward, FiSettings, FiUser
} from 'react-icons/fi';

const HODLayout = () => {
  const { user } = useAuth();
  const deptName = user?.department?.trim() || getDepartmentFromHODEmail(user?.email || '');

  const hodMenuItems = [
    { name: 'Overview',            path: '/hod/dashboard', icon: FiGrid },
    { name: 'Students',            path: '/hod/students',  icon: FiUsers },
    { name: 'Faculty',             path: '/hod/faculty',   icon: FiBriefcase },
    { name: 'Analytics',           path: '/hod/analytics', icon: FiTrendingUp },
    { name: 'Question Bank',       path: '/hod/questions', icon: FiBook },
    { name: 'Tests & Schedule',    path: '/hod/tests',     icon: FiFileText },
    { name: 'Results Ledger',      path: '/hod/results',   icon: FiAward },
    { name: 'Export Reports',      path: '/hod/reports',   icon: FiFileText },
    { name: 'Department Settings', path: '/hod/settings',  icon: FiSettings },
    { name: 'Profile',             path: '/hod/profile',   icon: FiUser },
  ];

  return (
    <DashboardLayout
      customMenuItems={hodMenuItems}
      portalLabel={`HOD • ${deptName || 'Department'}`}
    />
  );
};

export default HODLayout;
