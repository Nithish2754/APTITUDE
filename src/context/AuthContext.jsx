import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { auth, db, isFirebaseConfigured } from '../firebase/config';

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  sendEmailVerification,
} from 'firebase/auth';

import { doc, getDoc } from 'firebase/firestore';

import { firebaseService, purgeLegacySampleStorage, createServiceError } from '../firebase/firebaseService';
import { validateInstitutionalEmail } from '../utils/validation';
import { getRoleFromEmail, getDepartmentFromHODEmail } from '../utils/roleUtils';
import { getTodayDateIST } from '../utils/streakUtils';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const inflightProfilesRef = useRef(new Map());

  // Fetch Firestore profile or create one on first authenticated session (deduplicated per UID)
  const resolveProfile = async (firebaseUser) => {
    if (!firebaseUser) return null;

    const uid = firebaseUser.uid;
    if (inflightProfilesRef.current.has(uid)) {
      return inflightProfilesRef.current.get(uid);
    }

    const promise = (async () => {
      const snap = await getDoc(doc(db, 'users', uid));
    const email = firebaseUser.email || '';
    const emailDerivedRole = getRoleFromEmail(email);

    let profile = null;

    if (snap.exists()) {
      const data = snap.data();
      let storedRole = data.role === 'staff' ? 'faculty' : data.role;
      const effectiveRole = storedRole || emailDerivedRole;
      const department =
        data.department ||
        (effectiveRole === 'hod' ? getDepartmentFromHODEmail(email) : '');

      profile = {
        uid: snap.id,
        ...data,
        role: effectiveRole,
        department,
      };
    } else {
      const initialDept = emailDerivedRole === 'hod' ? getDepartmentFromHODEmail(email) : '';
      const newProfile = await firebaseService.addUserProfile(
        firebaseUser.uid,
        {
          name: firebaseUser.displayName || email.split('@')[0],
          email,
          role: emailDerivedRole,
          ...(initialDept ? { department: initialDept } : {}),
          avatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
            email
          )}`,
        }
      );
      profile = {
        ...newProfile,
        role: emailDerivedRole,
      };
    }

    if (profile.status === 'Suspended') {
      const err = new Error('Your account has been suspended. Please contact your administrator.');
      err.code = 'auth/account-suspended';
      throw err;
    }

    // Daily streak check for verified students using Firestore transaction
    if (profile && profile.role === 'student' && firebaseUser.emailVerified) {
      try {
        const today = getTodayDateIST();
        const streakResult = await firebaseService.updateLoginStreak(profile.uid, today);
        if (streakResult) {
          if (streakResult.updated) {
            sessionStorage.setItem(`show_streak_anim_${profile.uid}`, 'true');
          }
          profile = {
            ...profile,
            currentStreak: streakResult.currentStreak,
            longestStreak: streakResult.longestStreak,
            lastLoginDate: streakResult.lastLoginDate,
          };
        }
      } catch (streakErr) {
        // Do not synthesize a fake streak; log and surface existing persisted streak fields
        console.error('Streak update error in resolveProfile:', streakErr);
      }
    }

      return profile;
    })();

    inflightProfilesRef.current.set(uid, promise);
    try {
      return await promise;
    } finally {
      inflightProfilesRef.current.delete(uid);
    }
  };

  // Synchronize Auth State with Live Firebase Auth
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      setUser(null);
      return undefined;
    }

    let latestUid = null;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setAuthError(null);
      try {
        if (firebaseUser) {
          const currentUid = firebaseUser.uid;
          latestUid = currentUid;

          const profile = await resolveProfile(firebaseUser);

          if (latestUid === currentUid) {
            const isVerified =
              profile?.role === 'student' ? firebaseUser.emailVerified : true;

            setUser(
              profile
                ? {
                    ...profile,
                    emailVerified: isVerified,
                  }
                : null
            );
          }
        } else {
          latestUid = null;
          setUser(null);
        }
      } catch (error) {
        console.error('Auth state error:', error);
        if (error?.code === 'auth/account-suspended') {
          await signOut(auth).catch(() => {});
          setAuthError(error.message);
        } else {
          setAuthError(createServiceError(error, 'Unable to load your account profile from Firestore.').message);
        }
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const retryProfileSync = async () => {
    if (!auth.currentUser) {
      setAuthError(null);
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const profile = await resolveProfile(auth.currentUser);
      const isVerified = profile?.role === 'student' ? auth.currentUser.emailVerified : true;
      setUser(profile ? { ...profile, emailVerified: isVerified } : null);
    } catch (err) {
      setAuthError(createServiceError(err, 'Unable to connect to the server. Please try again.').message);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  // Login Function
  const login = async (email, password) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env and restart Vite.');
    }
    setLoading(true);
    setAuthError(null);

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);

      let profile;
      try {
        profile = await resolveProfile(userCredential.user);
      } catch (profileErr) {
        if (profileErr?.code === 'auth/account-suspended') {
          await signOut(auth).catch(() => {});
          throw profileErr;
        }
        throw createServiceError(profileErr, 'Unable to load your profile from the server.');
      }

      if (!profile) {
        throw new Error('Failed to load user profile.');
      }

      const isStudent = profile.role === 'student';

      if (isStudent && !userCredential.user.emailVerified) {
        await signOut(auth);

        const error = new Error(
          'Your email is not verified. Please verify your email before logging in.'
        );
        error.code = 'auth/email-not-verified';
        throw error;
      }

      const verifiedProfile = {
        ...profile,
        emailVerified: isStudent ? userCredential.user.emailVerified : true,
      };

      setUser(verifiedProfile);
      return verifiedProfile;
    } catch (error) {
      console.error('Login Error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Register Function
  const register = async (
    name,
    email,
    password,
    role = 'student',
    department = ''
  ) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env and restart Vite.');
    }
    const validation = validateInstitutionalEmail(email, role);

    if (!validation.isValid) {
      throw new Error(validation.error);
    }

    setLoading(true);
    setAuthError(null);

    try {
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        validation.normalizedEmail,
        password
      );

      const resolvedRole = getRoleFromEmail(validation.normalizedEmail);
      const isStudent = resolvedRole === 'student';

      if (isStudent) {
        await sendEmailVerification(userCredential.user);
      }

      const resolvedDept =
        department || (resolvedRole === 'hod' ? getDepartmentFromHODEmail(validation.normalizedEmail) : '');

      const profileData = {
        name,
        email: validation.normalizedEmail,
        role: resolvedRole,
        avatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(name)}`,
      };

      if (resolvedDept) {
        profileData.department = resolvedDept;
      }

      const profile = await firebaseService.addUserProfile(
        userCredential.user.uid,
        profileData
      );

      const sessionProfile = {
        ...profile,
        role: resolvedRole,
        emailVerified: !isStudent,
      };

      setUser(sessionProfile);
      return sessionProfile;
    } catch (error) {
      console.error('Registration Error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Resend verification email from login page
  const resendVerificationEmailDuringLogin = async (email, password) => {
    setLoading(true);

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(userCredential.user);
      await signOut(auth);
    } catch (error) {
      console.error('Resend Verification Error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Check whether email is verified
  const checkEmailVerification = async () => {
    if (!auth.currentUser) {
      return false;
    }

    await auth.currentUser.reload();
    const isVerified = auth.currentUser.emailVerified;

    if (isVerified) {
      const profile = await resolveProfile(auth.currentUser);
      setUser(profile ? { ...profile, emailVerified: true } : null);
      return true;
    }

    return false;
  };

  // Resend verification email for current logged-in user
  const resendVerificationEmailForCurrent = async () => {
    if (!auth.currentUser) {
      throw new Error('No authenticated user found.');
    }
    await sendEmailVerification(auth.currentUser);
  };

  // Logout Function — clear session-scoped items & legacy unscoped caches without wiping valid exam recovery
  const logout = async () => {
    setLoading(true);
    const activeUid = user?.uid || auth.currentUser?.uid;

    try {
      await signOut(auth);
      sessionStorage.removeItem('aptinexus_session');
      if (activeUid) {
        sessionStorage.removeItem(`show_streak_anim_${activeUid}`);
      }
      purgeLegacySampleStorage();

      setUser(null);
      setAuthError(null);
    } catch (error) {
      console.error('Logout Error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Forgot Password (uses Firebase Auth directly without unauthenticated directory reads)
  const forgotPassword = async (email) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env and restart Vite.');
    }
    await sendPasswordResetEmail(auth, (email || '').trim());
  };

  // Update User Profile (sanitized to editable non-privilege fields)
  const updateProfile = async (updatedData) => {
    if (!user) return;

    const allowedFields = ['name', 'avatar', 'batch', 'rollNo', 'department'];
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
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : authError && !user ? (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 p-8 shadow-xl text-center space-y-4">
            <h2 className="text-lg font-extrabold text-slate-800">Connection or Account Error</h2>
            <p className="text-sm text-slate-600">{authError}</p>
            <div className="flex justify-center space-x-3 pt-2">
              <button
                onClick={retryProfileSync}
                className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-colors"
              >
                Retry Connection
              </button>
              <button
                onClick={logout}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
              >
                Sign Out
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
