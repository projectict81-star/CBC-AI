/**
 * Shared Uganda Education Intelligence and Curriculum Update System types,
 * authoritative official source registry, version-diff helper, and prompt
 * formatting helpers.
 *
 * Node.js v22 strip-types compatible (no TS enums or parameter properties).
 */

export type EducationVerificationStatus =
  | 'Officially verified'
  | 'Awaiting verification'
  | 'Supplementary teacher guidance'
  | 'Historical information'
  | 'Unverified information';

export type DocumentPurpose =
  | 'Syllabus'
  | 'Assessment Guideline'
  | 'Examination Notice'
  | 'Sample Assessment Item'
  | 'Curriculum Framework'
  | 'Ministry Circular'
  | 'Teaching Resource'
  | 'Administrative Announcement'
  | 'Other';

export type UpdateChangeType =
  | 'Syllabus Change'
  | 'Assessment Format Change'
  | 'Teaching Method Update'
  | 'Examination Notice'
  | 'Administrative Only'
  | 'Unknown / Needs Review';

export type DocumentLifecycleStatus = 'current' | 'superseded' | 'pending' | 'rejected';

export type SourceAccessMode = 'automated' | 'manual_required' | 'portal_limited';

export interface OfficialEducationSource {
  id: string;
  name: string;
  organisation: string;
  url: string;
  allowedHosts: string[];
  sectionType: string;
  priority: 'primary' | 'secondary';
  notes: string;
}

export const OFFICIAL_EDUCATION_SOURCES: OfficialEducationSource[] = [
  {
    id: 'ncdc-main',
    name: 'NCDC Main Portal',
    organisation: 'National Curriculum Development Centre (NCDC)',
    url: 'https://ncdc.go.ug/',
    allowedHosts: ['ncdc.go.ug', 'www.ncdc.go.ug'],
    sectionType: 'Announcements, News & Curriculum Publications',
    priority: 'primary',
    notes: 'Primary authority for Uganda curriculum frameworks and updates.',
  },
  {
    id: 'ncdc-resources',
    name: 'NCDC Resources',
    organisation: 'National Curriculum Development Centre (NCDC)',
    url: 'https://ncdc.go.ug/resource/',
    allowedHosts: ['ncdc.go.ug', 'www.ncdc.go.ug'],
    sectionType: 'Syllabuses, Guides & Downloadable PDFs',
    priority: 'primary',
    notes: 'Primary repository of downloadable CBC syllabuses and subject guides.',
  },
  {
    id: 'ncdc-elearning',
    name: 'NCDC eLearning',
    organisation: 'National Curriculum Development Centre (NCDC)',
    url: 'https://ele.ncdc.go.ug/',
    allowedHosts: ['ele.ncdc.go.ug'],
    sectionType: 'eLearning Portal & Course Notices',
    priority: 'secondary',
    notes: 'Some course materials require portal login; only public notices are monitored.',
  },
  {
    id: 'ncdc-dspace',
    name: 'NCDC Digital Library (DSpace)',
    organisation: 'National Curriculum Development Centre (NCDC)',
    url: 'https://dspace.ncdc.go.ug/',
    allowedHosts: ['dspace.ncdc.go.ug'],
    sectionType: 'Archived & Published Curriculum Documents',
    priority: 'primary',
    notes: 'Checked when reachable; supports manual PDF upload if offline/unreachable.',
  },
  {
    id: 'uneb-main',
    name: 'UNEB Portal',
    organisation: 'Uganda National Examinations Board (UNEB)',
    url: 'https://uneb.ac.ug/',
    allowedHosts: ['uneb.ac.ug', 'www.uneb.ac.ug'],
    sectionType: 'Examination Notices, Sample Items & Guidelines',
    priority: 'primary',
    notes: 'Primary authority for national examination notices and sample assessment items.',
  },
  {
    id: 'moes-main',
    name: 'Ministry of Education & Sports',
    organisation: 'Ministry of Education and Sports (MoES)',
    url: 'https://www.education.go.ug/',
    allowedHosts: ['www.education.go.ug', 'education.go.ug'],
    sectionType: 'National Policy, Directives & Education News',
    priority: 'primary',
    notes: 'Authoritative source for national education policy and announcements.',
  },
  {
    id: 'moes-circulars',
    name: 'MoES Circulars',
    organisation: 'Ministry of Education and Sports (MoES)',
    url: 'https://www.education.go.ug/circulars/',
    allowedHosts: ['www.education.go.ug', 'education.go.ug'],
    sectionType: 'Official Ministry Circulars & Directives',
    priority: 'primary',
    notes: 'Monitors official policy circulars and assessment/calendar directives.',
  },
];

export const ALL_ALLOWED_OFFICIAL_HOSTS: string[] = Array.from(
  new Set(OFFICIAL_EDUCATION_SOURCES.flatMap((s) => s.allowedHosts))
);

export const PRIORITY_SECONDARY_SUBJECTS: string[] = [
  'Chemistry',
  'Biology',
  'Christian Religious Education (CRE)',
  'Geography',
  'History & Political Education',
  'Mathematics',
  'Physics',
  'English Language',
  'Literature in English',
  'Technology and Design',
  'Islamic Religious Education (IRE)',
  'Entrepreneurship Education',
  'Agriculture',
  'Physical Education',
  'ICT / Computer Studies',
  'Art and Design',
];

export interface DiscoveredDocumentCandidate {
  sourceId: string;
  sourceOrganisation: string;
  sourceUrl: string;
  documentUrl: string;
  title: string;
  fileType: 'pdf' | 'html' | 'doc';
  dateHint?: string;
  sectionHint?: string;
}

export interface SourceCheckResult {
  sourceId: string;
  sourceName: string;
  organisation: string;
  url: string;
  status: 'ok' | 'partial' | 'failed' | 'blocked_by_robots';
  httpStatus: number | null;
  checkedAt: string;
  lastSuccessAt: string | null;
  discoveredCount: number;
  pdfCount: number;
  robotsAllowed: boolean;
  accessMode: SourceAccessMode;
  errorMessage?: string;
  candidates: DiscoveredDocumentCandidate[];
}

export interface EducationUpdatePromptSnippet {
  id: string;
  title: string;
  sourceOrganisation: string;
  sourceUrl: string;
  publicationDate: string;
  curriculumVersion: string;
  educationLevel: string;
  subjects: string[];
  applicableAssessmentPeriod: string;
  documentPurpose: DocumentPurpose;
  changeType: UpdateChangeType;
  verificationStatus: EducationVerificationStatus;
  documentStatus: DocumentLifecycleStatus;
  extractedSummary: string;
  answeringMethodNotes?: string;
}

export interface EducationDiffRow {
  field: string;
  previousValue: string;
  currentValue: string;
  changed: boolean;
}

/**
 * Compares two versions of an education update record field-by-field so admins
 * can inspect meaningful differences before approving or reviewing.
 */
export function computeEducationVersionDiff(
  previous: Partial<{
    title: string;
    publicationDate: string;
    curriculumVersion: string;
    educationLevel: string;
    subjects: string[];
    applicableAssessmentPeriod: string;
    documentPurpose: string;
    changeType: string;
    extractedSummary: string;
    answeringMethodNotes: string;
  }>,
  current: Partial<{
    title: string;
    publicationDate: string;
    curriculumVersion: string;
    educationLevel: string;
    subjects: string[];
    applicableAssessmentPeriod: string;
    documentPurpose: string;
    changeType: string;
    extractedSummary: string;
    answeringMethodNotes: string;
  }>
): EducationDiffRow[] {
  const fields: Array<{ key: keyof typeof current; label: string }> = [
    { key: 'title', label: 'Document Title' },
    { key: 'publicationDate', label: 'Publication Date' },
    { key: 'curriculumVersion', label: 'Curriculum Version' },
    { key: 'educationLevel', label: 'Education Level' },
    { key: 'subjects', label: 'Affected Subjects' },
    { key: 'applicableAssessmentPeriod', label: 'Assessment Period' },
    { key: 'documentPurpose', label: 'Document Purpose' },
    { key: 'changeType', label: 'Change Classification' },
    { key: 'extractedSummary', label: 'Key Summary' },
    { key: 'answeringMethodNotes', label: 'Answering Method Guidance' },
  ];

  const format = (v: unknown) => {
    if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
    if (typeof v === 'string' && v.trim()) return v.trim();
    return '—';
  };

  return fields.map(({ key, label }) => {
    const previousValue = format(previous[key]);
    const currentValue = format(current[key]);
    return {
      field: label,
      previousValue,
      currentValue,
      changed: previousValue !== currentValue,
    };
  });
}

/**
 * Formats retrieved verified/supplementary/historical education update records
 * into a concise RAG prompt block for /api/tutor and /api/answering.
 */
export function buildEducationUpdatesPromptBlock(
  updates: EducationUpdatePromptSnippet[] | undefined,
  lastSuccessfulSyncDate?: string | null
): string {
  const syncNote = lastSuccessfulSyncDate
    ? `Last successful official source check: ${lastSuccessfulSyncDate}.`
    : 'Official source sync date unavailable — do not claim these records reflect unverified breaking announcements.';

  if (!updates || updates.length === 0) {
    return `UGANDA EDUCATION INTELLIGENCE CONTEXT:\n${syncNote}\nNo custom verified update bulletins matched this specific query; follow verified built-in curriculum guidance and remain honest about uncertain official rules.`;
  }

  const lines = updates.slice(0, 5).map((u, idx) => {
    const label =
      u.verificationStatus === 'Officially verified'
        ? '[OFFICIALLY VERIFIED — AUTHORITATIVE]'
        : u.verificationStatus === 'Historical information'
          ? '[HISTORICAL / PRE-CURRENT VERSION — USE ONLY WHEN ASKED ABOUT OLDER CURRICULUM]'
          : '[SUPPLEMENTARY TEACHER GUIDANCE — NOT AN OFFICIAL UNEB/NCDC MANDATE]';

    return `${idx + 1}. ${label} ${u.title}
   Source: ${u.sourceOrganisation} (${u.sourceUrl}) | Published: ${u.publicationDate || 'Unspecified'} | Version: ${u.curriculumVersion || 'Unspecified'}
   Level: ${u.educationLevel} | Subjects: ${u.subjects.join(', ') || 'General'} | Period: ${u.applicableAssessmentPeriod || 'Current'} | Type: ${u.documentPurpose} / ${u.changeType}
   Summary: ${u.extractedSummary}${u.answeringMethodNotes ? `\n   Answering Guidance: ${u.answeringMethodNotes}` : ''}`;
  });

  return `UGANDA EDUCATION INTELLIGENCE & VERIFIED UPDATES (RAG CONTEXT):
${syncNote}
AUTHORITY RULES:
- Prioritize [OFFICIALLY VERIFIED] records matching the student's class, subject, and assessment period.
- If the student asks about an older syllabus, pre-CBC format, or past exam, use [HISTORICAL] records clearly labeled as historical rather than forcing the newest publication.
- Always label [SUPPLEMENTARY TEACHER GUIDANCE] as helpful teacher guidance — NEVER claim it is an official UNEB/NCDC requirement.
- Cite the issuing organisation and document title honestly where used.

${lines.join('\n\n')}`;
}
