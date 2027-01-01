import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  createOrUpdateUserProfile,
  getLearningProfile,
  getUserProfile,
  listApprovedResearchedResources,
  listCurriculumDocs,
  listEducationSourceStatuses,
  listExamItemMappings,
  listPublicEducationUpdates,
  mergeExamItemIndex,
  type CurriculumDocRecord,
  type EducationUpdateRecord,
  type ExamItemMappingRecord,
  type UserProfileRecord,
} from './db';
import type { ExamItemMappingSnippet } from '../shared/examItemIndex';
import type { StudentLearningProfile } from '../shared/learningProfile';
import type { ResearchedResourceRecord } from '../shared/educationalResources';
import { readOffline } from './offlineStore';
import type { EducationLevel, SupportedLanguage, UserRole } from '../shared/curriculumData';
import { formatAuthError } from './security';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_PLATFORM_CUSTOMIZATION,
  hasAdminPermission,
  type AdminPermission,
  type AdminRoleId,
  type FeatureFlagsMap,
  type PlatformCustomizationConfig,
} from '../shared/adminControlTypes';
import { fetchAdminMe, fetchPublicPlatformConfig } from './adminControlApi';
import { getAccountStatus, getMyAdminRoleDoc, getPlatformConfigDoc } from './adminControlDb';

const BOOTSTRAPPED_ADMIN_EMAIL = BOOTSTRAPPED_SUPER_ADMIN_EMAIL;

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  authReady: boolean;
  signingIn: boolean;
  isAdmin: boolean;
  adminRole: AdminRoleId | null;
  hasPermission: (permission: AdminPermission) => boolean;
  featureFlags: FeatureFlagsMap;
  customization: PlatformCustomizationConfig;
  accountSuspended: boolean;
  suspendedReason: string | null;
  refreshPlatformConfig: () => Promise<void>;
  curriculumDocs: CurriculumDocRecord[];
  refreshCurriculumDocs: () => Promise<void>;
  educationUpdates: EducationUpdateRecord[];
  lastCurriculumSyncDate: string | null;
  refreshEducationUpdates: () => Promise<void>;
  examItemMappings: ExamItemMappingSnippet[];
  cloudExamItemRecords: ExamItemMappingRecord[];
  refreshExamItemMappings: () => Promise<void>;
  researchedResources: ResearchedResourceRecord[];
  refreshResearchedResources: () => Promise<void>;
  learningProfile: StudentLearningProfile | null;
  setLearningProfileState: (next: StudentLearningProfile | null) => void;
  refreshLearningProfile: () => Promise<void>;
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
  const [educationUpdates, setEducationUpdates] = useState<EducationUpdateRecord[]>([]);
  const [cloudExamItemRecords, setCloudExamItemRecords] = useState<ExamItemMappingRecord[]>([]);
  const [examItemMappings, setExamItemMappings] = useState<ExamItemMappingSnippet[]>(() =>
    mergeExamItemIndex([])
  );
  const [researchedResources, setResearchedResources] = useState<ResearchedResourceRecord[]>(() =>
    readOffline<ResearchedResourceRecord[]>('researched_resources', [])
  );
  const [learningProfile, setLearningProfile] = useState<StudentLearningProfile | null>(() =>
    readOffline<StudentLearningProfile | null>('learning_profile', null)
  );
  const [lastCurriculumSyncDate, setLastCurriculumSyncDate] = useState<string | null>(() => {
    const meta = readOffline<{ lastSuccessfulCheck?: string } | null>('education_sync_meta', null);
    return meta?.lastSuccessfulCheck || null;
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRoleId | null>(null);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagsMap>(DEFAULT_FEATURE_FLAGS);
  const [customization, setCustomization] = useState<PlatformCustomizationConfig>(
    DEFAULT_PLATFORM_CUSTOMIZATION
  );
  const [accountSuspended, setAccountSuspended] = useState(false);
  const [suspendedReason, setSuspendedReason] = useState<string | null>(null);
  const signInInFlightRef = useRef(false);

  const isLegacySuperAdmin = Boolean(
    user?.emailVerified &&
      (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL || profile?.role === 'admin')
  );
  const resolvedAdminRole: AdminRoleId | null = isLegacySuperAdmin
    ? 'super_admin'
    : adminRole;
  const isAdmin = Boolean(resolvedAdminRole);

  const hasPermission = useCallback(
    (permission: AdminPermission) => hasAdminPermission(resolvedAdminRole, permission),
    [resolvedAdminRole]
  );

  const refreshPlatformConfig = useCallback(async () => {
    const [dbFeatures, dbCustom, srvConfig] = await Promise.all([
      getPlatformConfigDoc<FeatureFlagsMap>('features'),
      getPlatformConfigDoc<PlatformCustomizationConfig>('customization'),
      fetchPublicPlatformConfig(),
    ]);
    if (dbFeatures) {
      setFeatureFlags({ ...DEFAULT_FEATURE_FLAGS, ...dbFeatures });
    } else if (srvConfig?.features) {
      setFeatureFlags({ ...DEFAULT_FEATURE_FLAGS, ...srvConfig.features });
    }
    if (dbCustom) {
      setCustomization({ ...DEFAULT_PLATFORM_CUSTOMIZATION, ...dbCustom });
    } else if (srvConfig?.customization) {
      setCustomization({ ...DEFAULT_PLATFORM_CUSTOMIZATION, ...srvConfig.customization });
    }
  }, []);

  useEffect(() => {
    void refreshPlatformConfig();
  }, [refreshPlatformConfig]);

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

  const refreshEducationUpdates = useCallback(async () => {
    try {
      const [updates, statuses] = await Promise.all([
        listPublicEducationUpdates(),
        auth.currentUser ? listEducationSourceStatuses() : Promise.resolve([]),
      ]);
      setEducationUpdates(updates);
      const latestOk = statuses
        .map((s) => s.lastSuccessAt || '')
        .filter(Boolean)
        .sort()
        .reverse()[0];
      if (latestOk) {
        setLastCurriculumSyncDate(latestOk);
      } else {
        const meta = readOffline<{ lastSuccessfulCheck?: string } | null>('education_sync_meta', null);
        if (meta?.lastSuccessfulCheck) setLastCurriculumSyncDate(meta.lastSuccessfulCheck);
      }
    } catch {
      const meta = readOffline<{ lastSuccessfulCheck?: string } | null>('education_sync_meta', null);
      if (meta?.lastSuccessfulCheck) setLastCurriculumSyncDate(meta.lastSuccessfulCheck);
    }
  }, []);

  const refreshExamItemMappings = useCallback(async () => {
    try {
      const docs = await listExamItemMappings();
      setCloudExamItemRecords(docs);
      setExamItemMappings(mergeExamItemIndex(docs));
    } catch {
      setExamItemMappings(mergeExamItemIndex([]));
    }
  }, []);

  const refreshResearchedResources = useCallback(async () => {
    if (!auth.currentUser) {
      setResearchedResources(readOffline<ResearchedResourceRecord[]>('researched_resources', []));
      return;
    }
    try {
      const docs = await listApprovedResearchedResources();
      setResearchedResources(docs);
    } catch {
      // Keep cached items
    }
  }, []);

  const refreshLearningProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setLearningProfile(null);
      return;
    }
    try {
      const lp = await getLearningProfile(auth.currentUser.uid);
      setLearningProfile(lp);
    } catch {
      // Keep cached profile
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
          const [, , , , , roleDoc, serverMe, acctStatus] = await Promise.all([
            refreshCurriculumDocs(),
            refreshEducationUpdates(),
            refreshExamItemMappings(),
            refreshResearchedResources(),
            refreshLearningProfile(),
            getMyAdminRoleDoc(firebaseUser.uid),
            fetchAdminMe().catch(() => null),
            getAccountStatus(firebaseUser.uid),
          ]);
          if (serverMe?.role) {
            setAdminRole(serverMe.role);
          } else if (roleDoc && roleDoc.active !== false) {
            setAdminRole(roleDoc.role);
          } else if (firebaseUser.emailVerified && firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
            setAdminRole('super_admin');
          } else {
            setAdminRole(null);
          }
          if (acctStatus && acctStatus.status === 'suspended') {
            setAccountSuspended(true);
            setSuspendedReason(acctStatus.reason || 'Your account has been temporarily suspended by an administrator.');
          } else {
            setAccountSuspended(false);
            setSuspendedReason(null);
          }
        } catch (err) {
          setAuthError(
            err instanceof Error && !err.message.includes('{')
              ? err.message
              : 'Signed in, but could not load your saved profile right now. Please refresh.'
          );
        }
      } else {
        setProfile(null);
        setAdminRole(null);
        setAccountSuspended(false);
        setSuspendedReason(null);
        setCurriculumDocs([]);
        setCloudExamItemRecords([]);
        setExamItemMappings(mergeExamItemIndex([]));
        setLearningProfile(null);
        void refreshEducationUpdates();
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [
    refreshCurriculumDocs,
    refreshEducationUpdates,
    refreshExamItemMappings,
    refreshResearchedResources,
    refreshLearningProfile,
  ]);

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
        adminRole: resolvedAdminRole,
        hasPermission,
        featureFlags,
        customization,
        accountSuspended,
        suspendedReason,
        refreshPlatformConfig,
        curriculumDocs,
        refreshCurriculumDocs,
        educationUpdates,
        lastCurriculumSyncDate,
        refreshEducationUpdates,
        examItemMappings,
        cloudExamItemRecords,
        refreshExamItemMappings,
        researchedResources,
        refreshResearchedResources,
        learningProfile,
        setLearningProfileState: setLearningProfile,
        refreshLearningProfile,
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
