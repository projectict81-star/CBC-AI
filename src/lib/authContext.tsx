import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  createOrUpdateUserProfile,
  getUserProfile,
  listCurriculumDocs,
  type CurriculumDocRecord,
  type UserProfileRecord,
} from './db';
import type { EducationLevel, SupportedLanguage, UserRole } from '../shared/curriculumData';
import { formatAuthError } from './security';

const BOOTSTRAPPED_ADMIN_EMAIL = 'projectict81@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  authReady: boolean;
  signingIn: boolean;
  isAdmin: boolean;
  curriculumDocs: CurriculumDocRecord[];
  refreshCurriculumDocs: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  saveProfile: (patch: {
    displayName: string;
    role: UserRole;
    educationLevel: EducationLevel;
    classLevel: string;
    preferredLanguage: SupportedLanguage;
    schoolName?: string;
    primarySubject?: string;
  }) => Promise<void>;
  authError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [curriculumDocs, setCurriculumDocs] = useState<CurriculumDocRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const signInInFlightRef = useRef(false);

  const isAdmin = Boolean(
    user?.emailVerified &&
      (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL || profile?.role === 'admin')
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const refreshCurriculumDocs = useCallback(async () => {
    if (!auth.currentUser) {
      setCurriculumDocs([]);
      return;
    }
    try {
      const docs = await listCurriculumDocs();
      setCurriculumDocs(docs);
    } catch {
      // Keep existing docs if transient error
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          if (!firebaseUser.emailVerified) {
            setAuthError('Please verify your Google account email address to unlock saving and cloud sync.');
          } else {
            setAuthError(null);
          }
          let existing = await getUserProfile(firebaseUser.uid);
          if (!existing && firebaseUser.emailVerified) {
            const isBootstrap =
              firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
            existing = await createOrUpdateUserProfile(
              firebaseUser.uid,
              firebaseUser.email || '',
              {
                displayName: firebaseUser.displayName || 'Uganda CBC Learner',
                role: isBootstrap ? 'admin' : 'student',
                educationLevel: 'Lower Secondary',
                classLevel: 'S1',
                preferredLanguage: 'English',
              },
              false,
              isBootstrap
            );
          }
          setProfile(existing);
          await refreshCurriculumDocs();
        } catch (err) {
          setAuthError(
            err instanceof Error && !err.message.includes('{')
              ? err.message
              : 'Signed in, but could not load your saved profile right now. Please refresh.'
          );
        }
      } else {
        setProfile(null);
        setCurriculumDocs([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [refreshCurriculumDocs]);

  const signInWithGoogle = useCallback(async () => {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await cred.user.getIdToken(true);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      signInInFlightRef.current = false;
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const saveProfile = useCallback(
    async (patch: {
      displayName: string;
      role: UserRole;
      educationLevel: EducationLevel;
      classLevel: string;
      preferredLanguage: SupportedLanguage;
      schoolName?: string;
      primarySubject?: string;
    }) => {
      if (!user) throw new Error('Please sign in first.');
      const allowAdmin =
        Boolean(user.emailVerified && user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) ||
        profile?.role === 'admin';
      const updated = await createOrUpdateUserProfile(
        user.uid,
        user.email || '',
        patch,
        Boolean(profile),
        allowAdmin
      );
      setProfile(updated);
    },
    [user, profile]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        isAdmin,
        curriculumDocs,
        refreshCurriculumDocs,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
        saveProfile,
        authError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
