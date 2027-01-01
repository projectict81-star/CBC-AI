/**
 * Complete-item UNEB / CBC Examination Simulator structures and authentic
 * subject-specific blueprints. Every generated item contains a substantial
 * scenario/context plus logically connected subquestions (a), (b), (c), ...
 */

export interface ExamSubquestion {
  label: string; // "a", "b", "c", "d", or "i", "ii"
  prompt: string;
  commandWord: string;
  marks: number;
  expectedGuide: string;
  answerHint?: string;
}

export interface CompleteExamItem {
  itemNumber: string; // "Item 1", "Item 2"
  section: string; // "Section A", "Section B"
  scenarioTitle: string;
  scenarioText: string; // Substantial real-life problem, experiment, case study, passage, or source
  supportMaterial?: string; // Optional data table, observations, values, extract, or ASCII setup
  competencyFocus: string;
  topic: string;
  totalMarks: number;
  subquestions: ExamSubquestion[];
}

export interface CompleteExamPaper {
  paperId: string;
  title: string;
  subject: string;
  educationLevel: string;
  classLevel: string;
  durationMinutes: number;
  totalMarks: number;
  instructions: string[];
  disclaimer: string;
  items: CompleteExamItem[];
}

export interface SubquestionGradeResult {
  itemNumber: string;
  label: string;
  marks: number;
  estimatedScore: number;
  correctPoints: string[];
  missingPoints: string[];
  mistakeExplanation: string;
  workedModelAnswer: string;
  feedback: string;
  topic: string;
}

export interface CompleteItemGradeResult {
  itemNumber: string;
  topic: string;
  scenarioTitle: string;
  totalMarks: number;
  estimatedScore: number;
  itemFeedback: string;
  subquestionResults: SubquestionGradeResult[];
}

export interface CompleteExamGradeResult {
  disclaimer: string;
  totalEstimatedScore: number;
  totalMarks: number;
  percentage: number;
  overallGradeBand: string;
  overallSummary: string;
  weakTopics: string[];
  strongTopics: string[];
  revisionRecommendations: string[];
  itemResults: CompleteItemGradeResult[];
}

export function getSubquestionKey(itemNumber: string, label: string): string {
  return `${itemNumber.trim()}::${label.trim()}`;
}

export function countTotalSubquestions(paper: CompleteExamPaper): number {
  return paper.items.reduce((sum, item) => sum + item.subquestions.length, 0);
}

export interface SubjectItemBlueprint {
  subjectMatch: string;
  paperStyle: string;
  defaultDurationPerItemMinutes: number;
  defaultMarksPerItem: number;
  scenarioGuidance: string;
  subquestionPattern: string[];
}

export const SUBJECT_ITEM_BLUEPRINTS: SubjectItemBlueprint[] = [
  {
    subjectMatch: 'Mathematics',
    paperStyle: 'Uganda CBC Scenario-Based Mathematics Item',
    defaultDurationPerItemMinutes: 22,
    defaultMarksPerItem: 20,
    scenarioGuidance:
      'Build one rich Ugandan everyday scenario (e.g., family business, school construction, market pricing, farm plot geometry, boda-boda/taxi travel, rainwater tank, sports budget, or survey data) containing concrete numerical values that connect across all parts.',
    subquestionPattern: [
      '(a) Formulate or model the situation mathematically (equation, table, diagram description, ratio, or expression) from the scenario data.',
      '(b) Perform step-by-step calculations showing method, substitution, and accurate units.',
      '(c) Interpret the result or compare alternatives using a second calculation grounded in the same scenario.',
      '(d) Make a justified real-life recommendation or decision based on the calculations.',
    ],
  },
  {
    subjectMatch: 'Chemistry',
    paperStyle: 'Uganda CBC Applied Chemistry / Practical-Analysis Item',
    defaultDurationPerItemMinutes: 20,
    defaultMarksPerItem: 16,
    scenarioGuidance:
      'Present a concrete Ugandan chemical context (water purification, soap making, fertilizer/soil pH, charcoal vs biogas, acid-base spillage, salt extraction, rusting of iron sheets, fermentation, or local industrial process) with observable facts, properties, or experimental table data.',
    subquestionPattern: [
      '(a) Identify the substance/category/chemical concept involved and explain the underlying chemistry.',
      '(b) Describe the process/procedure or write a balanced chemical/ionic equation with state symbols where relevant.',
      '(c) Explain observable changes, hazards, or environmental/health impacts tied to the scenario.',
      '(d) Recommend a scientifically justified safe solution, mitigation, or practical improvement.',
    ],
  },
  {
    subjectMatch: 'Biology',
    paperStyle: 'Uganda CBC Scenario-Based Biology Investigation / Health / Ecology Item',
    defaultDurationPerItemMinutes: 20,
    defaultMarksPerItem: 16,
    scenarioGuidance:
      'Create a realistic Ugandan biological situation (crop yield drop, malaria/cholera/nutrition case, pond pollution, athlete fatigue, digestion complaint, plant transport experiment, or soil fertility investigation) with field observations, symptoms, or data table.',
    subquestionPattern: [
      '(a) Identify the biological problem, organ/system, process, or organism involved.',
      '(b) Explain the biological mechanism or cause using accurate scientific terms tied to the data/observations.',
      '(c) Predict the likely consequence if the condition persists or analyse the provided experimental/field evidence.',
      '(d) Propose practical, sustainable health, agricultural, or environmental solutions suited to the community.',
    ],
  },
  {
    subjectMatch: 'Physics',
    paperStyle: 'Uganda CBC Applied Physics Problem-Solving Item',
    defaultDurationPerItemMinutes: 22,
    defaultMarksPerItem: 18,
    scenarioGuidance:
      'Frame a Ugandan physical situation (solar home wiring, borehole pump/pulley, bridge/roof structure, sound in a hall, refraction/mirrors at a clinic, cooking efficiency, vehicle braking, or hydroelectric power) with realistic SI numerical measurements.',
    subquestionPattern: [
      '(a) Identify the physical principle/law and list relevant given quantities in consistent SI units.',
      '(b) Solve a connected numerical calculation showing formula, substitution, working, and correct SI unit.',
      '(c) Explain how a change in one variable affects performance, safety, or energy loss in the same setup.',
      '(d) Recommend an improved design, safety precaution, or energy-efficient choice with physical reasoning.',
    ],
  },
  {
    subjectMatch: 'History',
    paperStyle: 'Uganda CBC History & Political Education Source/Scenario Item',
    defaultDurationPerItemMinutes: 22,
    defaultMarksPerItem: 16,
    scenarioGuidance:
      'Provide a brief historical scenario, community heritage debate, or short primary/secondary source extract about East African/Ugandan history, migration, trade, colonial rule, independence, or governance.',
    subquestionPattern: [
      '(a) Identify the key historical issue, actors, or origin shown in the scenario/source.',
      '(b) Explain the causes or factors behind the historical development using specific historical evidence.',
      '(c) Analyse the impacts, significance, or perspectives (positive and negative) of the event.',
      '(d) Draw a well-justified lesson or link connecting this history to contemporary Uganda.',
    ],
  },
  {
    subjectMatch: 'Geography',
    paperStyle: 'Uganda CBC Applied Geography Case Study / Data Item',
    defaultDurationPerItemMinutes: 20,
    defaultMarksPerItem: 16,
    scenarioGuidance:
      'Use a Ugandan/East African geographical case study (Lake Victoria basin, Rwenzori slopes, Karamoja drylands, urban flooding in Kampala, Mabira/forest conservation, tea/coffee farming, hydropower, or climate data table) with concrete statistics or features.',
    subquestionPattern: [
      '(a) Identify and locate the physical or human geographical features/trends from the scenario/data.',
      '(b) Explain the physical processes and human factors driving the observed pattern.',
      '(c) Assess the socio-economic and environmental effects on local communities.',
      '(d) Suggest realistic, sustainable land-use, conservation, or planning measures for the area.',
    ],
  },
  {
    subjectMatch: 'Christian Religious Education',
    paperStyle: 'Uganda CBC CRE Life-Situation & Scripture-Based Item',
    defaultDurationPerItemMinutes: 20,
    defaultMarksPerItem: 16,
    scenarioGuidance:
      'Write a realistic Ugandan youth, family, school, or community moral dilemma (peer pressure, reconciliation, honesty in business, marriage/family values, leadership/corruption, care for creation, or justice and peace).',
    subquestionPattern: [
      '(a) Identify the moral issue, values at stake, and root causes in the scenario.',
      '(b) Explain relevant Biblical/Christian teachings (citing genuine books/stories/principles without fabricating verses).',
      '(c) Compare Christian teaching with traditional African values or modern Ugandan community perspectives where appropriate.',
      '(d) Propose practical, compassionate Christian actions to resolve the situation.',
    ],
  },
  {
    subjectMatch: 'English',
    paperStyle: 'Uganda CBC English Reading Comprehension / Functional Writing Item',
    defaultDurationPerItemMinutes: 22,
    defaultMarksPerItem: 20,
    scenarioGuidance:
      'Include a well-written, realistic Ugandan passage, article, notice, letter excerpt, or community dialogue (180–260 words) followed by linked comprehension, language-use, and applied writing tasks.',
    subquestionPattern: [
      '(a) Retrieve and interpret key factual details and main ideas from the passage.',
      '(b) Analyse vocabulary, tone, writer intent, or infer meaning supported by evidence from the text.',
      '(c) Apply grammar, sentence transformation, or punctuation accurately using lines from the passage.',
      '(d) Compose a short functional response (letter, memo, report paragraph, or opinion) addressing the scenario audience.',
    ],
  },
];

export function getSubjectItemBlueprint(subject: string): SubjectItemBlueprint {
  const lower = (subject || '').toLowerCase();
  const match = SUBJECT_ITEM_BLUEPRINTS.find((bp) => {
    const key = bp.subjectMatch.toLowerCase();
    if (key.includes('christian') && (lower.includes('cre') || lower.includes('christian'))) return true;
    return lower.includes(key) || key.includes(lower);
  });
  return (
    match || {
      subjectMatch: subject || 'General CBC Subject',
      paperStyle: `Uganda CBC Scenario-Based ${subject || 'Subject'} Item`,
      defaultDurationPerItemMinutes: 20,
      defaultMarksPerItem: 16,
      scenarioGuidance:
        'Create a rich, authentic Ugandan real-life scenario, case study, or evidence table relevant to the topic and class level.',
      subquestionPattern: [
        '(a) Identify the core concept, issue, or element in the scenario.',
        '(b) Explain the underlying principle or process accurately.',
        '(c) Analyse or apply the concept to the specific scenario evidence.',
        '(d) Propose a justified practical solution or recommendation.',
      ],
    }
  );
}
