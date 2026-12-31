/**
 * Bidirectional Topic-to-Item & Item-to-Topic Intelligence Engine
 * Uganda CBC AI (Node.js v22 native strip-types compatible — zero TS enums)
 *
 * Strictly grounds numbered examination item lookups in indexed documents.
 * Never fabricates official UNEB item numbers from memory.
 */

export type ExamItemSourceType =
  | 'official_past_paper'
  | 'sample_assessment_paper'
  | 'verified_assessment_material'
  | 'teacher_mock';

export type ExamItemVerificationStatus =
  | 'Verified'
  | 'Sample (Not Official UNEB)'
  | 'Pending Verification';

export type ItemLookupIntent = 'topic_to_item' | 'item_to_topic' | 'general';

export interface ExamItemMappingSnippet {
  id: string;
  subject: string;
  classLevel: string;
  examType: string;
  paper: string;
  year: number;
  itemNumber: string;
  questionText: string;
  mainTopic: string;
  subtopics: string[];
  competencies: string[];
  commandWords: string[];
  questionFormat: string;
  marks?: number | null;
  expectedApproach: string;
  sourceDocument: string;
  sourcePage?: string;
  sourceType: ExamItemSourceType;
  verificationStatus: ExamItemVerificationStatus;
}

export interface DetectedTopicItemQuery {
  intent: ItemLookupIntent;
  strictItemNumberOnly: boolean;
  wantsOfficialPastPaper: boolean;
  targetItemNumbers: string[];
  targetYear: number | null;
  targetPaper: string | null;
  topicTerms: string[];
}

export interface ExamItemMatchResult {
  intent: ItemLookupIntent;
  queryInfo: DetectedTopicItemQuery;
  matches: ExamItemMappingSnippet[];
  officialMatchesCount: number;
  sampleMatchesCount: number;
  availablePapers: string[];
  hasVerifiedOfficialMatch: boolean;
}

const STOP_WORDS = new Set([
  'which', 'what', 'where', 'when', 'does', 'that', 'this', 'with', 'from', 'about',
  'into', 'have', 'exam', 'exams', 'examination', 'paper', 'papers', 'item', 'items',
  'question', 'questions', 'number', 'numbers', 'section', 'sections', 'part', 'parts',
  'test', 'tests', 'tested', 'testing', 'examine', 'examined', 'examines', 'contain',
  'contains', 'cover', 'covers', 'covered', 'found', 'show', 'give', 'tell', 'please',
  'exact', 'only', 'just', 'uganda', 'uneb', 'ncdc', 'uce', 'uace', 'ple', 'cbc',
  'topic', 'topics', 'subtopic', 'subtopics', 'approach', 'answer', 'answering',
  'structure', 'how', 'should', 'would', 'could', 'there', 'they', 'their', 'been',
  'being', 'more', 'most', 'some', 'such', 'like', 'for', 'and', 'the', 'are', 'was',
  'were', 'will', 'can', 'not', 'but', 'all', 'any', 'our', 'your', 'has', 'had',
  'class', 'level', 'form', 'senior', 'year', 'years', 'past', 'official', 'sample',
  'chemistry', 'biology', 'physics', 'math', 'mathematics', 'history', 'geography',
  'english', 'literature', 'agriculture', 'entrepreneurship', 'economics', 'cre',
  'ire', 'ict', 'physical', 'education', 'technology', 'design', 'political',
  'religious', 'christian', 'islamic', 'chemical', 'biological', 'historical',
  'geographical', 'mathematical',
]);

export function normalizeItemNumber(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const m = cleaned.match(/(?:item|question|q|no\.?)?\s*(\d{1,3}[a-z]?)/i);
  if (m && m[1]) {
    return `Item ${m[1].toUpperCase()}`;
  }
  return cleaned;
}

export function extractCanonicalItemKey(raw: string): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  const m = cleaned.match(/(?:item|question|q|no\.?)?\s*(\d{1,3}[a-z]?)/i);
  return m && m[1] ? m[1] : cleaned;
}

export function normalizePaperLabel(raw: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const m = cleaned.match(/(?:paper|p)\s*(\d+)/i);
  if (m && m[1]) return `Paper ${m[1]}`;
  return cleaned;
}

function extractTargetPaper(text: string): string | null {
  const m = text.match(/\b(?:paper|p)\s*(\d{1,2})\b/i);
  return m && m[1] ? `Paper ${m[1]}` : null;
}

function extractTargetYear(text: string): number | null {
  const m = text.match(/\b(199\d|20[0-3]\d)\b/);
  return m ? Number(m[1]) : null;
}

function extractTargetItemNumbers(text: string): string[] {
  const results = new Set<string>();
  const pattern = /\b(?:item|question|q|no\.)\s*(\d{1,3}[a-z]?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    if (m[1]) {
      results.add(`Item ${m[1].toUpperCase()}`);
    }
  }
  // Also catch "items 1 and 2" or "items 1, 3, 5"
  const listPattern = /\bitems\s+(\d{1,3}(?:\s*(?:,|and|&|\/)\s*\d{1,3})+)/gi;
  while ((m = listPattern.exec(text)) !== null) {
    const nums = m[1].match(/\d{1,3}/g) || [];
    for (const n of nums) results.add(`Item ${n}`);
  }
  return Array.from(results);
}

function extractTopicTerms(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))
    )
  ).slice(0, 14);
}

export function detectTopicItemQueryIntent(queryText: string): DetectedTopicItemQuery {
  const text = String(queryText || '').trim();
  const lower = text.toLowerCase();

  const targetItemNumbers = extractTargetItemNumbers(text);
  const targetYear = extractTargetYear(text);
  const targetPaper = extractTargetPaper(text);
  const topicTerms = extractTopicTerms(text);

  const strictItemNumberOnly =
    /\b(not\s+(?:the\s+)?section|item\s+number\s+only|exact\s+item(?:\s+number)?|just\s+(?:the\s+)?item|don'?t\s+(?:give|tell)\s+(?:me\s+)?(?:the\s+)?section|which\s+item[,\s]+not)\b/i.test(
      lower
    );

  const wantsOfficialPastPaper =
    /\b(uneb|official|past\s+paper|20\d{2}\s+paper|national\s+exam|final\s+exam|uce\s+20\d{2}|uace\s+20\d{2}|ple\s+20\d{2})\b/i.test(
      lower
    );

  const topicToItemSignals =
    /\b(which\s+item|what\s+item|in\s+which\s+(?:item|question)|where\s+is\b[\s\S]{0,60}\b(?:tested|examined|found|asked|covered)|which\s+question\s+(?:number\s+)?(?:tests|covers|asks|contains|is\s+about)|item\s+(?:number|contains|tests|covers|asks)|what\s+number\s+is\b|where\s+does\b[\s\S]{0,50}\bappear)\b/i.test(
      lower
    );

  const itemToTopicSignals =
    targetItemNumbers.length > 0 &&
    /\b(what\s+(?:is|are|topic|topics|was|were)\s+(?:tested|examined|asked|covered|in)|which\s+topic|what\s+does\s+item|what\s+is\s+(?:chemistry|biology|physics|math|mathematics|history|geography|cre|ire|literature|english|agriculture|entrepreneurship|economics|ict)?\s*item|about\s+item|topics?\s+in\s+item|explain\s+item|how\s+(?:do\s+i|should\s+i|to)\s+answer\s+(?:[\w\s]{0,25})?item\s*\d+|structure\s+(?:for|of)\s+(?:[\w\s]{0,25})?item\s*\d+)\b/i.test(
      lower
    );

  let intent: ItemLookupIntent = 'general';
  if (topicToItemSignals && !itemToTopicSignals) {
    intent = 'topic_to_item';
  } else if (itemToTopicSignals) {
    intent = 'item_to_topic';
  } else if (targetItemNumbers.length > 0 && topicTerms.length <= 4) {
    intent = 'item_to_topic';
  } else if (/\bwhich\s+(?:item|question)\b/i.test(lower)) {
    intent = 'topic_to_item';
  }

  return {
    intent,
    strictItemNumberOnly,
    wantsOfficialPastPaper,
    targetItemNumbers,
    targetYear,
    targetPaper,
    topicTerms,
  };
}

function subjectMatches(itemSubject: string, querySubject: string): boolean {
  const a = itemSubject.toLowerCase().trim();
  const b = querySubject.toLowerCase().trim();
  if (!a || !b || b === 'all' || b === 'auto-detect' || b === 'general') return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  // Common Uganda subject aliases
  if ((a.includes('math') && b.includes('math')) || (a.includes('hist') && b.includes('hist'))) return true;
  if (a.includes('christian religious') && (b === 'cre' || b.includes('cre'))) return true;
  if (a.includes('islamic religious') && (b === 'ire' || b.includes('ire'))) return true;
  if (a.includes('english') && b.includes('english')) return true;
  if (a.includes('literature') && b.includes('lit')) return true;
  if (a.includes('technology') && b.includes('design')) return true;
  if ((a.includes('ict') || a.includes('computer')) && (b.includes('ict') || b.includes('computer'))) return true;
  return false;
}

function buildPaperLabel(item: ExamItemMappingSnippet): string {
  const statusTag =
    item.sourceType === 'official_past_paper' && item.verificationStatus === 'Verified'
      ? 'Verified Official'
      : item.sourceType === 'verified_assessment_material' && item.verificationStatus === 'Verified'
        ? 'Verified Material'
        : 'Sample — Not Official UNEB';
  return `${item.year} ${item.examType} ${item.subject} ${item.paper} (${statusTag})`;
}

export function matchExamItemMappings(
  items: ExamItemMappingSnippet[],
  opts: {
    subject?: string;
    classLevel?: string;
    paper?: string;
    year?: number | null;
    queryText: string;
    limit?: number;
  }
): ExamItemMatchResult {
  const queryInfo = detectTopicItemQueryIntent(opts.queryText);
  const subj = (opts.subject || '').trim();
  const paperHint = opts.paper ? normalizePaperLabel(opts.paper) : queryInfo.targetPaper;
  const yearHint = opts.year ?? queryInfo.targetYear;
  const maxResults = opts.limit ?? 8;

  const subjectScoped = items.filter((item) => subjectMatches(item.subject, subj));
  const availablePapers = Array.from(new Set(subjectScoped.map(buildPaperLabel))).sort();

  const targetItemKeys = new Set(queryInfo.targetItemNumbers.map(extractCanonicalItemKey));
  const rawQueryLower = opts.queryText.toLowerCase();

  const scored = subjectScoped
    .map((item) => {
      let score = 0;

      if (item.sourceType === 'official_past_paper' && item.verificationStatus === 'Verified') {
        score += 4;
      } else if (item.verificationStatus === 'Verified') {
        score += 2;
      }

      if (opts.classLevel && opts.classLevel !== 'All') {
        if (item.classLevel.toLowerCase() === opts.classLevel.toLowerCase()) score += 3;
      }

      if (yearHint) {
        if (item.year === yearHint) {
          score += 6;
        } else if (queryInfo.intent === 'topic_to_item' || queryInfo.intent === 'item_to_topic') {
          // Never return a different year's item as the answer to an explicitly dated paper query
          return { item, score: 0 };
        }
      }

      if (paperHint) {
        const itemPaper = normalizePaperLabel(item.paper).toLowerCase();
        if (itemPaper === paperHint.toLowerCase() || item.paper.toLowerCase().includes(paperHint.toLowerCase())) {
          score += 5;
        }
      }

      const itemKey = extractCanonicalItemKey(item.itemNumber);
      const exactItemHit = targetItemKeys.size > 0 && targetItemKeys.has(itemKey);

      if (queryInfo.intent === 'item_to_topic') {
        if (exactItemHit) {
          score += 25;
        } else if (targetItemKeys.size > 0) {
          // Strict miss on explicit item number lookup
          return { item, score: 0 };
        }
      } else if (exactItemHit) {
        score += 12;
      }

      const mainTopicLower = item.mainTopic.toLowerCase();
      const subtopicsBlob = item.subtopics.join(' ').toLowerCase();
      const compBlob = item.competencies.join(' ').toLowerCase();
      const qBlob = `${item.questionText} ${item.commandWords.join(' ')} ${item.expectedApproach}`.toLowerCase();

      // Exact phrase match bonus
      if (mainTopicLower.length >= 4 && rawQueryLower.includes(mainTopicLower)) {
        score += 16;
      }

      let topicTokenHits = 0;
      for (const term of queryInfo.topicTerms) {
        if (mainTopicLower.includes(term)) {
          score += 8;
          topicTokenHits += 1;
        } else if (subtopicsBlob.includes(term)) {
          score += 6;
          topicTokenHits += 1;
        } else if (compBlob.includes(term)) {
          score += 3;
          topicTokenHits += 1;
        } else if (qBlob.includes(term)) {
          score += 2;
          topicTokenHits += 1;
        }
      }

      if (queryInfo.intent === 'topic_to_item' && topicTokenHits === 0) {
        return { item, score: 0 };
      }

      if (queryInfo.intent === 'general' && topicTokenHits === 0 && !exactItemHit) {
        return { item, score: 0 };
      }

      return { item, score };
    })
    .filter((entry) => entry.score >= (queryInfo.intent === 'item_to_topic' ? 20 : 6))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.item.year !== a.item.year) return b.item.year - a.item.year;
      return a.item.paper.localeCompare(b.item.paper);
    })
    .slice(0, maxResults);

  const matches = scored.map((entry) => entry.item);
  const officialMatchesCount = matches.filter(
    (m) =>
      (m.sourceType === 'official_past_paper' || m.sourceType === 'verified_assessment_material') &&
      m.verificationStatus === 'Verified'
  ).length;
  const sampleMatchesCount = matches.length - officialMatchesCount;

  return {
    intent: queryInfo.intent,
    queryInfo,
    matches,
    officialMatchesCount,
    sampleMatchesCount,
    availablePapers,
    hasVerifiedOfficialMatch: officialMatchesCount > 0,
  };
}

/**
 * Search helper for the bidirectional UI panel (both Topic -> Item and Item -> Topic).
 */
export function searchExamItemIndex(
  items: ExamItemMappingSnippet[],
  opts: {
    direction: 'topic_to_item' | 'item_to_topic';
    queryText: string;
    subject?: string;
    classLevel?: string;
    paper?: string;
    year?: string;
    examType?: string;
    commandWord?: string;
  }
): ExamItemMappingSnippet[] {
  const q = opts.queryText.trim().toLowerCase();
  const cmdFilter = (opts.commandWord || '').trim().toUpperCase();
  const targetItemKey = q ? extractCanonicalItemKey(q) : '';

  return items
    .filter((item) => {
      if (opts.subject && opts.subject !== 'All' && !subjectMatches(item.subject, opts.subject)) return false;
      if (opts.classLevel && opts.classLevel !== 'All' && item.classLevel !== opts.classLevel) return false;
      if (opts.paper && opts.paper !== 'All' && normalizePaperLabel(item.paper) !== normalizePaperLabel(opts.paper)) {
        return false;
      }
      if (opts.year && opts.year !== 'All' && String(item.year) !== String(opts.year)) return false;
      if (opts.examType && opts.examType !== 'All' && item.examType !== opts.examType) return false;
      if (cmdFilter && cmdFilter !== 'ALL' && !item.commandWords.some((c) => c.toUpperCase() === cmdFilter)) {
        return false;
      }
      if (!q) return true;

      if (opts.direction === 'item_to_topic') {
        const itemKey = extractCanonicalItemKey(item.itemNumber);
        const itemNumLower = item.itemNumber.toLowerCase();
        const paperLower = item.paper.toLowerCase();
        if (targetItemKey && /^\d+[a-z]?$/.test(targetItemKey) && itemKey === targetItemKey) return true;
        return (
          itemNumLower.includes(q) ||
          `${item.subject} ${item.paper} ${item.itemNumber}`.toLowerCase().includes(q) ||
          `${paperLower} ${itemNumLower}`.includes(q)
        );
      }

      const hay = [
        item.subject,
        item.classLevel,
        item.examType,
        item.paper,
        String(item.year),
        item.itemNumber,
        item.mainTopic,
        item.subtopics.join(' '),
        item.competencies.join(' '),
        item.commandWords.join(' '),
        item.questionText,
        item.sourceDocument,
      ]
        .join(' ')
        .toLowerCase();

      const terms = q.split(/\s+/).filter(Boolean);
      return terms.every((t) => hay.includes(t));
    })
    .sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      if (a.subject !== b.subject) return a.subject.localeCompare(b.subject);
      if (a.paper !== b.paper) return a.paper.localeCompare(b.paper);
      const numA = parseInt(extractCanonicalItemKey(a.itemNumber), 10) || 999;
      const numB = parseInt(extractCanonicalItemKey(b.itemNumber), 10) || 999;
      return numA - numB;
    });
}

/**
 * Formats indexed examination item mappings + strict anti-hallucination rules
 * into the AI system instruction for /api/tutor, /api/answering, and /api/uneb-master.
 */
export function buildTopicItemIntelligenceBlock(opts: {
  queryText: string;
  subjectHint?: string;
  classLevel?: string;
  examItemMappings?: ExamItemMappingSnippet[];
  availablePaperLabels?: string[];
  intentOverride?: ItemLookupIntent;
}): string {
  const queryInfo = detectTopicItemQueryIntent(opts.queryText);
  const intent = opts.intentOverride || queryInfo.intent;
  const mappings = opts.examItemMappings || [];
  const availablePapers = opts.availablePaperLabels || [];

  // Only inject detailed lookup directives when query is Topic<->Item related OR verified mappings matched
  if (intent === 'general' && mappings.length === 0) {
    return `
EXAMINATION ITEM NUMBER ANTI-HALLUCINATION RULE:
- Never guess or invent an official UNEB past-paper item number from general knowledge.
- Only cite exact item numbers if they appear in verified indexed documents provided below.`;
  }

  const officialCount = mappings.filter(
    (m) =>
      (m.sourceType === 'official_past_paper' || m.sourceType === 'verified_assessment_material') &&
      m.verificationStatus === 'Verified'
  ).length;

  const lines: string[] = [
    '',
    '====================================================================',
    'TOPIC-TO-ITEM & ITEM-TO-TOPIC INTELLIGENCE (STRICT SOURCE GROUNDING)',
    '====================================================================',
    `Detected lookup direction: ${intent === 'topic_to_item' ? 'TOPIC → EXACT ITEM NUMBER(S)' : intent === 'item_to_topic' ? 'ITEM NUMBER → TOPICS, COMPETENCIES & APPROACH' : 'CONTEXTUAL ITEM MAPPING'}`,
    queryInfo.strictItemNumberOnly
      ? 'PRECISION REQUIREMENT: The student asked specifically for the EXACT ITEM NUMBER (NOT a section name or general exam arrangement lecture). Lead immediately in your very first sentence with the verified item number(s) + year/paper (or state honestly that it is not yet verified). Keep it concise and direct.'
      : 'RESPONSE PRECISION: Answer with exact item numbers, paper, and year whenever verified in the indexed records below. Separate results by year and paper — never merge different years or papers together.',
    '',
    'STRICT ANTI-HALLUCINATION RULES:',
    '1. NEVER invent, guess, or recall an official UNEB examination item number from general subject knowledge.',
    '2. NEVER assume item numbers stay identical across all years, papers, subjects, or formats — AND never assume they always change. Report ONLY what the indexed records below actually show.',
    '3. If the student asks about an official UNEB past paper item number that is NOT verified in the indexed records below, state clearly: "Not yet verified in the indexed examination papers." Then name which indexed papers/sets ARE available below (if any) and ask the student/teacher to upload the PDF or paste the paper in the Exam Item Index.',
    '4. Always distinguish clearly between Verified Official Past Papers and Sample Assessment Sets (Original — Not Official UNEB).',
    '5. When an item IS matched, connect it directly to its expected answering approach, command word(s), question format, and subject-specific structure.',
  ];

  if (mappings.length === 0) {
    lines.push('');
    lines.push('INDEXED MATCH RESULT: NO MATCHING EXAMINATION ITEM FOUND IN DATABASE.');
    if (availablePapers.length > 0) {
      lines.push(`Currently indexed paper(s)/set(s) for ${opts.subjectHint || 'this subject'}:`);
      for (const p of availablePapers.slice(0, 12)) {
        lines.push(`- ${p}`);
      }
    } else {
      lines.push(`Currently indexed paper(s)/set(s) for ${opts.subjectHint || 'this subject'}: None yet.`);
    }
    lines.push(
      'ACTION: Tell the learner honestly that no exact item number for this query is yet verified in the indexed papers. Do NOT guess an item number. You may briefly explain the topic or general answering technique AFTER clearly stating the item number is not yet verified — UNLESS the student asked strictly for the exact item number only, in which case keep the answer concise and ask for the paper to be uploaded.'
    );
  } else {
    // Group matches by Year + Exam Type + Paper + Source Document so years/papers stay clearly separated
    const groups = new Map<string, ExamItemMappingSnippet[]>();
    for (const m of mappings) {
      const key = `${m.year} | ${m.examType} | ${m.subject} | ${m.paper} | ${m.sourceDocument} [${m.verificationStatus}]`;
      const list = groups.get(key) || [];
      list.push(m);
      groups.set(key, list);
    }

    if (queryInfo.wantsOfficialPastPaper && officialCount === 0) {
      lines.push('');
      lines.push(
        'IMPORTANT NOTICE: No verified OFFICIAL UNEB past paper matched this query. The matches below are clearly labelled SAMPLE assessment items (NOT official UNEB past papers). State honestly that the official UNEB item number is NOT YET VERIFIED before presenting any matching sample item.'
      );
    }

    lines.push('');
    lines.push(`INDEXED MATCH RESULTS (${mappings.length} item record(s) found — grouped by Year & Paper):`);
    for (const [groupKey, groupItems] of groups.entries()) {
      lines.push(`\nPaper Group: ${groupKey}`);
      for (const item of groupItems) {
        lines.push(`- ${item.itemNumber} (${item.classLevel}${item.marks ? ` · ${item.marks} marks` : ''}${item.sourcePage ? ` · p. ${item.sourcePage}` : ''})`);
        lines.push(`  Main Topic: ${item.mainTopic}`);
        if (item.subtopics.length > 0) lines.push(`  Subtopics: ${item.subtopics.join(', ')}`);
        if (item.competencies.length > 0) lines.push(`  Competencies Assessed: ${item.competencies.join('; ')}`);
        if (item.commandWords.length > 0) lines.push(`  Command Word(s): ${item.commandWords.join(', ')}`);
        lines.push(`  Question Format: ${item.questionFormat}`);
        lines.push(`  Question Text: ${item.questionText.slice(0, 600)}`);
        lines.push(`  Expected Answering Approach: ${item.expectedApproach.slice(0, 700)}`);
      }
    }

    if (availablePapers.length > 0) {
      lines.push(`\nOther indexed papers/sets for reference: ${availablePapers.slice(0, 8).join('; ')}`);
    }
  }

  lines.push('====================================================================');
  return lines.join('\n');
}

/**
 * Built-in ORIGINAL sample examination item mappings for immediate bidirectional
 * Topic <-> Item demonstration and offline lookup.
 * Every record is strictly labelled `sample_assessment_paper` and
 * `Sample (Not Official UNEB)` — never claimed to be an official UNEB past paper.
 */
export const BUNDLED_SAMPLE_EXAM_ITEMS: ExamItemMappingSnippet[] = [
  {
    id: 'idx_sample_bio_s4_item1',
    subject: 'Biology',
    classLevel: 'S4',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 1',
    questionText:
      'A brewery in Jinja notices that fermentation slows drastically when the mash temperature rises above 50°C and also when the mixture becomes overly acidic. Explain why both conditions reduce fermentation efficiency and suggest one practical control measure.',
    mainTopic: 'Nutrition & Enzymes',
    subtopics: ['Enzyme denaturation', 'Factors affecting enzyme activity', 'Fermentation'],
    competencies: ['Apply biological catalyst principles to industrial problems', 'Propose scientifically valid controls'],
    commandWords: ['EXPLAIN', 'SUGGEST'],
    questionFormat: 'Scenario-Based',
    marks: 6,
    expectedApproach:
      'Identify the biological catalyst (yeast zymase), explain heat denaturation changing active site shape above 50°C, explain how extreme acidity alters ionic charges and substrate binding, then state a measurable control measure (temperature water bath and pH buffer).',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_bio_s2_item2',
    subject: 'Biology',
    classLevel: 'S2',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 2',
    questionText:
      'What happens to a raw peeled potato strip placed in distilled water for 45 minutes? Explain the osmotic mechanism.',
    mainTopic: 'Transport Across Membranes',
    subtopics: ['Osmosis', 'Turgidity', 'Water potential'],
    competencies: ['Predict cell behaviour in hypotonic solutions'],
    commandWords: ['IDENTIFY', 'EXPLAIN'],
    questionFormat: 'MCQ',
    marks: 1,
    expectedApproach:
      'Select the outcome (gains water and becomes turgid) and justify using water potential gradient across the selectively permeable membrane.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '2',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_bio_s5_item1',
    subject: 'Biology',
    classLevel: 'S5',
    examType: 'UACE Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 1',
    questionText:
      'Compare aerobic respiration and anaerobic respiration in human skeletal muscle cells using three clear biological criteria.',
    mainTopic: 'Cellular Respiration',
    subtopics: ['Aerobic respiration', 'Anaerobic respiration', 'ATP yield', 'Glycolysis'],
    competencies: ['Compare biochemical pathways using paired criteria'],
    commandWords: ['COMPARE'],
    questionFormat: 'Structured',
    marks: 6,
    expectedApproach:
      'State at least one similarity (both begin with glycolysis in cytoplasm producing pyruvate and ATP) and three paired differences (oxygen requirement, end products, ATP yield) using comparative words such as "whereas" and "similarly".',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '3',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_chem_s3_item1',
    subject: 'Chemistry',
    classLevel: 'S3',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 1',
    questionText:
      'Farmers in Kabale test their garden soil and obtain a pH of 4.8. Crops such as beans show poor yields. Identify the nature of the soil, explain why applying slaked lime (calcium hydroxide) improves crop growth with a word equation, and suggest one safety precaution.',
    mainTopic: 'Acids, Bases and Salts',
    subtopics: ['Soil acidity', 'Neutralisation', 'pH scale', 'Calcium hydroxide'],
    competencies: ['Interpret pH measurements in agriculture', 'Write chemical equations and apply lab/field safety'],
    commandWords: ['IDENTIFY', 'EXPLAIN', 'SUGGEST'],
    questionFormat: 'Scenario-Based',
    marks: 5,
    expectedApproach:
      'Classify pH 4.8 as strongly acidic; explain neutralisation of excess acid by calcium hydroxide base to improve nutrient availability; write Acid + Calcium hydroxide → Salt + Water; state one practical protective precaution against corrosive dust.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_phy_s4_item1',
    subject: 'Physics',
    classLevel: 'S4',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2026,
    itemNumber: 'Item 1',
    questionText:
      'A construction worker in Mbarara lifts a 40 kg bag of cement vertically through 3.0 m in 5.0 s using a pulley system requiring 1,500 J of input work (g = 10 m/s²). Calculate useful work, useful power output, efficiency, and explain why efficiency is less than 100%.',
    mainTopic: 'Work, Energy and Power',
    subtopics: ['Useful work', 'Power output', 'Efficiency of machines', 'Energy losses'],
    competencies: ['Apply mechanical formulae with SI units', 'Account for real-world friction losses'],
    commandWords: ['CALCULATE', 'EXPLAIN'],
    questionFormat: 'Mathematics',
    marks: 6,
    expectedApproach:
      'Show each formula before substitution: W = mgh (1,200 J), P = W/t (240 W), Efficiency = (Useful/Input)×100% (80%), then link the missing 300 J to friction/heat/sound or mass of the moving pulley.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_math_s2_item1',
    subject: 'Mathematics',
    classLevel: 'S2',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 1',
    questionText:
      'Amina, Kato, and Okello share a monthly poultry profit of UGX 720,000 in the ratio 2:3:4. Calculate how much more Okello receives than Amina.',
    mainTopic: 'Ratio and Proportion',
    subtopics: ['Profit sharing', 'Difference of ratio shares'],
    competencies: ['Solve everyday financial sharing problems accurately'],
    commandWords: ['CALCULATE'],
    questionFormat: 'Mathematics',
    marks: 4,
    expectedApproach:
      'Sum total ratio parts (2+3+4=9), determine value of 1 part (UGX 80,000), find the part difference (4-2=2), and compute final difference (UGX 160,000) with clear UGX units.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_geo_s4_item2',
    subject: 'Geography',
    classLevel: 'S4',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 2',
    questionText:
      'Discuss the socio-economic challenges resulting from rapid urban growth in Ugandan cities such as Kampala and Gulu, and evaluate two realistic strategies urban authorities can use to manage them.',
    mainTopic: 'Urbanisation & Settlement',
    subtopics: ['Informal settlements', 'Traffic congestion', 'Urban management strategies'],
    competencies: ['Evaluate urban planning solutions with local Ugandan evidence'],
    commandWords: ['DISCUSS', 'EVALUATE'],
    questionFormat: 'Structured',
    marks: 8,
    expectedApproach:
      'Link each challenge directly to specific Ugandan urban examples (e.g. Kisenyi, Bwaise), evaluate two strategies stating BOTH benefits and limitations, and conclude with a balanced judgement.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '2',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_hist_s3_item1',
    subject: 'History & Political Education',
    classLevel: 'S3',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2024,
    itemNumber: 'Item 1',
    questionText:
      'Evaluate the impact of British indirect rule on indigenous political systems in Uganda between 1900 and 1962.',
    mainTopic: 'Colonial Administration in Uganda',
    subtopics: ['Indirect rule', 'Buganda agents', 'Indigenous kingdoms'],
    competencies: ['Construct balanced historical arguments using specific evidence'],
    commandWords: ['EVALUATE'],
    questionFormat: 'Essay',
    marks: 10,
    expectedApproach:
      'Use POINT → EXPLANATION → HISTORICAL EVIDENCE → SIGNIFICANCE. Present both stabilizing effects and erosions of indigenous autonomy with Uganda-specific examples (Buganda, Toro, Semei Kakungulu) and close with an evaluative verdict.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_cre_s1_item1',
    subject: 'Christian Religious Education',
    classLevel: 'S1',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2025,
    itemNumber: 'Item 1',
    questionText:
      'Explain two ways Christian teachings on stewardship guide students in Uganda to protect wetlands and forests around their schools.',
    mainTopic: 'Creation & Stewardship',
    subtopics: ['Care for the environment', 'Genesis 2:15', 'Christian responsibility'],
    competencies: ['Apply Christian biblical teachings to environmental conservation'],
    commandWords: ['EXPLAIN'],
    questionFormat: 'Short Answer',
    marks: 4,
    expectedApproach:
      'Anchor each developed point in an accurate biblical teaching (e.g. Genesis 2:15, love for neighbour) and connect it directly to a concrete Ugandan school conservation action.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
  {
    id: 'idx_sample_ent_s4_item1',
    subject: 'Entrepreneurship',
    classLevel: 'S4',
    examType: 'CBC Sample Set',
    paper: 'Paper 1 (Sample)',
    year: 2026,
    itemNumber: 'Item 1',
    questionText:
      'A youth carpentry cooperative in Lira receives large school orders on 60-day credit terms, yet struggles to pay timber suppliers every Friday. Outline three practical cash-flow strategies and explain how each solves the problem.',
    mainTopic: 'Financial Planning & Record Keeping',
    subtopics: ['Cash flow management', 'Trade credit', 'Working capital'],
    competencies: ['Solve small-business liquidity mismatches'],
    commandWords: ['OUTLINE', 'EXPLAIN'],
    questionFormat: 'Scenario-Based',
    marks: 6,
    expectedApproach:
      'Distinguish profit from cash on hand. Present three concrete liquidity strategies (upfront deposit, staggered supplier credit, weekly cash-flow budget) and explicitly connect each to solving the Friday payment gap.',
    sourceDocument: 'Uganda CBC AI Sample Set (Original — Not Official UNEB)',
    sourcePage: '1',
    sourceType: 'sample_assessment_paper',
    verificationStatus: 'Sample (Not Official UNEB)',
  },
];
