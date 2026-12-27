import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  apiService,
  getAuthToken,
  setAuthToken,
  clearAuthToken,
} from '../services/api';
import { firebaseService, purgeLegacySampleStorage, createServiceError } from '../services/aptitudeService';
import { validateInstitutionalEmail } from '../utils/validation';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const hydrateSession = async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    setAuthError(null);
    try {
      const res = await apiService.getMe();
      const profile = res?.user || null;
      if (profile && res?.streakUpdated && profile.uid) {
        sessionStorage.setItem(`show_streak_anim_${profile.uid}`, 'true');
      }
      setUser(profile ? { ...profile, emailVerified: true } : null);
    } catch (error) {
      console.error('Auth hydration error:', error);
      if (error?.status === 401) {
        clearAuthToken();
        setUser(null);
      } else if (error?.status === 403) {
        clearAuthToken();
        setAuthError(error.message);
        setUser(null);
      } else {
        setAuthError(
          createServiceError(error, 'Unable to connect to the AptiNexus backend server.').message
        );
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    hydrateSession();
  }, []);

  const retryProfileSync = async () => {
    setLoading(true);
    await hydrateSession();
  };

  const login = async (email, password, selectedRole = null) => {
    setAuthError(null);

    try {
      const res = await apiService.login({
        email: (email || '').trim(),
        password,
        ...(selectedRole ? { selectedRole } : {}),
      });
      if (!res?.token || !res?.user) {
        throw new Error('Invalid login response from server.');
      }
      if (selectedRole === 'student' && res.user.role !== 'student') {
        throw new Error('This account is not a student account. Select Staff and Faculty instead.');
      }
      if (
        (selectedRole === 'faculty' || selectedRole === 'staff') &&
        !['faculty', 'hod', 'admin'].includes(res.user.role)
      ) {
        throw new Error('This account is registered as a Student. Select Student to sign in, or ask Admin to change its role to faculty.');
      }
      setAuthToken(res.token);
      if (res.streakUpdated && res.user.uid) {
        sessionStorage.setItem(`show_streak_anim_${res.user.uid}`, 'true');
      }
      const verifiedProfile = { ...res.user, emailVerified: true };
      setUser(verifiedProfile);
      return verifiedProfile;
    } catch (error) {
      console.error('Login Error:', error);
      throw error;
    }
  };

  const register = async (
    name,
    email,
    password,
    role = 'student',
    department = '',
    rollNo = ''
  ) => {
    const validation = validateInstitutionalEmail(email, role);
    if (!validation.isValid) {
      throw new Error(validation.error);
    }

    setAuthError(null);

    try {
      const res = await apiService.register({
        name: (name || '').trim(),
        email: validation.normalizedEmail,
        password,
        role,
        department,
        rollNo,
      });
      if (!res?.token || !res?.user) {
        throw new Error('Invalid registration response from server.');
      }
      setAuthToken(res.token);
      const sessionProfile = { ...res.user, emailVerified: true };
      setUser(sessionProfile);
      return sessionProfile;
    } catch (error) {
      console.error('Registration Error:', error);
      throw error;
    }
  };

  const resendVerificationEmailDuringLogin = async () => true;

  const checkEmailVerification = async () => true;

  const resendVerificationEmailForCurrent = async () => true;

  const logout = async () => {
    const activeUid = user?.uid;

    clearAuthToken();
    sessionStorage.removeItem('aptinexus_session');
    if (activeUid) {
      sessionStorage.removeItem(`show_streak_anim_${activeUid}`);
    }
    purgeLegacySampleStorage();

    setUser(null);
    setAuthError(null);
  };

  const forgotPassword = async (email, newPassword = '') => {
    if (!newPassword) {
      throw new Error('Please enter a new password to reset your account.');
    }
    return apiService.resetPassword({
      email: (email || '').trim(),
      newPassword,
    });
  };

  const updateProfile = async (updatedData) => {
    if (!user) return;

    const allowedFields = ['name', 'avatar', 'batch', 'rollNo', 'department', 'newPassword'];
    const sanitized = {};
    for (const key of allowedFields) {
      if (updatedData[key] !== undefined) {
        sanitized[key] = updatedData[key];
      }
    }

    const updated = await firebaseService.updateUserProfile(user.uid, sanitized);

    setUser((prev) => ({
      ...prev,
      ...updated,
    }));
  };

  const value = {
    user,
    loading,
    authError,
    retryProfileSync,

    login,
    register,
    logout,
    forgotPassword,
    updateProfile,

    resendVerificationEmailDuringLogin,
    checkEmailVerification,
    resendVerificationEmailForCurrent,
  };

  return (
    <AuthContext.Provider value={value}>
      {loading ? (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <svg aria-hidden="true" className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : authError && !user ? (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
          <div className="cut max-w-md w-full p-8 text-center space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Connection or account error</h2>
            <p className="text-sm text-slate-600">{authError}</p>
            <div className="flex justify-center space-x-3 pt-2">
              <button
                type="button"
                onClick={retryProfileSync}
                className="key key--primary text-xs"
              >
                Retry connection
              </button>
              <button
                type="button"
                onClick={logout}
                className="key text-xs"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
