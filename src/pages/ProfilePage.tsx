import { useEffect, useState } from 'react';
import { AppSelect } from '../components/CustomSelect';
import { Moon, Sun } from 'lucide-react';
import {
  CLASSES_BY_LEVEL,
  SUBJECTS_BY_LEVEL,
  type EducationLevel,
  type SupportedLanguage,
  type UserRole,
} from '../shared/curriculumData';
import { useAuth } from '../lib/authContext';
import { AvatarUploadField } from '../components/AvatarUploadField';
import {
  ensureCommunityProfile,
  getCommunityProfile,
  updateCommunityProfileDetails,
} from '../lib/communityDb';

export function ProfilePage({
  darkMode,
  onToggleDarkMode,
}: {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}) {
  const { user, profile, isAdmin, signInWithGoogle, signOutUser, saveProfile, authError } =
    useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [role, setRole] = useState<UserRole>(profile?.role || 'student');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    profile?.educationLevel || 'Lower Secondary'
  );
  const [classLevel, setClassLevel] = useState(profile?.classLevel || 'S1');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    profile?.preferredLanguage || 'English'
  );
  const [schoolName, setSchoolName] = useState(profile?.schoolName || '');
  const [primarySubject, setPrimarySubject] = useState(profile?.primarySubject || 'Mathematics');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setRole(profile.role);
      setEducationLevel(profile.educationLevel);
      setClassLevel(profile.classLevel);
      setPreferredLanguage(profile.preferredLanguage);
      setSchoolName(profile.schoolName || '');
      setPrimarySubject(profile.primarySubject || 'Mathematics');
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setAvatarUrl('');
      return;
    }
    setAvatarUrl(user.photoURL || '');
    void getCommunityProfile(user.uid)
      .then((community) => {
        if (!active || !community) return;
        setAvatarUrl(community.photoURL || '');
      })
      .catch(() => {
        // Ignore silent read error on initial profile load
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function handleAvatarChange(nextPhoto: string) {
    if (!user) return;
    setSavingAvatar(true);
    setError(null);
    setNotice(null);
    try {
      const ensured = await ensureCommunityProfile({
        uid: user.uid,
        displayName: displayName || profile?.displayName || user.displayName || 'CBC Learner',
        photoURL: nextPhoto || undefined,
        role: isAdmin && role === 'admin' ? 'admin' : role === 'teacher' ? 'teacher' : 'student',
        classLevel,
        isAdmin,
      });
      if ((ensured.photoURL || '') !== nextPhoto) {
        await updateCommunityProfileDetails(user.uid, { photoURL: nextPhoto });
      }
      setAvatarUrl(nextPhoto);
      setNotice(nextPhoto ? 'Profile photo updated!' : 'Profile photo removed.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update profile photo.';
      setError(msg);
      throw err;
    } finally {
      setSavingAvatar(false);
    }
  }

  function handleLevelChange(next: EducationLevel) {
    setEducationLevel(next);
    setClassLevel(CLASSES_BY_LEVEL[next][0]);
    setPrimarySubject(SUBJECTS_BY_LEVEL[next][0]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await saveProfile({
        displayName,
        role: isAdmin && role === 'admin' ? 'admin' : role === 'teacher' ? 'teacher' : 'student',
        educationLevel,
        classLevel,
        preferredLanguage,
        schoolName,
        primarySubject,
      });
      setNotice('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Configure your class, preferred language, account role, and display theme.
        </p>
      </div>

      {/* Appearance Card */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#0b1d36] dark:text-white">Display Theme</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between crisp light mode and low-glare dark mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </section>

      {!user ? (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Sign in to personalise your learning
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Your class level, preferred language, tutor history, lesson plans, and competency tracking are stored securely in your Google-linked account.
          </p>
          {authError && <p className="text-xs text-red-600 dark:text-red-400">{authError}</p>}
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236]"
          >
            Continue with Google
          </button>
        </section>
      ) : (
        <form
          onSubmit={handleSave}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-bold text-[#0b1d36] dark:text-white">
                {user.displayName || profile?.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user.email} · {isAdmin ? 'Administrator' : profile?.role || 'student'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
            >
              Sign out
            </button>
          </div>

          <AvatarUploadField
            value={avatarUrl}
            displayName={displayName || profile?.displayName || user.displayName || 'CBC Learner'}
            onChange={handleAvatarChange}
            saving={savingAvatar}
            label="Profile Photo"
            helperText="Upload directly from your phone gallery or computer (JPG, PNG, WebP, or GIF). Changes save automatically and appear across Community, Chat, and the Leaderboard."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Workspace Role
              </label>
              <AppSelect
                label="Workspace Role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="student">Student / Learner</option>
                <option value="teacher">Teacher / Educator</option>
                {isAdmin && <option value="admin">Administrator</option>}
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Education Level
              </label>
              <AppSelect
                label="Education Level"
                value={educationLevel}
                onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Primary">Primary (P1–P7)</option>
                <option value="Lower Secondary">Lower Secondary CBC (S1–S4)</option>
                <option value="Upper Secondary">Upper Secondary (S5–S6)</option>
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Class
              </label>
              <AppSelect
                label="Select Class"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {CLASSES_BY_LEVEL[educationLevel].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Preferred Teaching Language
              </label>
              <AppSelect
                label="Preferred Language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="English">English</option>
                <option value="Luganda">Luganda + English</option>
                <option value="Kiswahili">Kiswahili + English</option>
              </AppSelect>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Focus Subject
              </label>
              <AppSelect
                label="Focus Subject"
                value={primarySubject}
                onChange={(e) => setPrimarySubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS_BY_LEVEL[educationLevel].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </AppSelect>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              School Name (optional)
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g., Makerere College School"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          {notice && <p className="text-xs text-[#0d6a45] dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      )}
    </div>
  );
}
