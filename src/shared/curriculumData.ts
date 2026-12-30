export type EducationLevel = 'Primary' | 'Lower Secondary' | 'Upper Secondary';
export type SupportedLanguage = 'English' | 'Luganda' | 'Kiswahili';
export type UserRole = 'student' | 'teacher' | 'admin';

export type ConversationMode =
  | 'Teach Me'
  | 'Explain Simply'
  | 'Step-by-Step'
  | 'Test Me'
  | 'Practice Mode'
  | 'Exam Preparation'
  | 'Real-Life Application'
  | 'Challenge Mode'
  | 'Correct My Work'
  | 'Ask My Teacher AI';

export const CLASSES_BY_LEVEL: Record<EducationLevel, string[]> = {
  Primary: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'],
  'Lower Secondary': ['S1', 'S2', 'S3', 'S4'],
  'Upper Secondary': ['S5', 'S6'],
};

export const SUBJECTS_BY_LEVEL: Record<EducationLevel, string[]> = {
  Primary: [
    'Mathematics',
    'English',
    'Integrated Science',
    'Social Studies',
    'Literacy I & II (Thematic)',
    'Religious Education',
    'Creative Arts & Physical Education',
  ],
  'Lower Secondary': [
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'English Language',
    'Geography',
    'History & Political Education',
    'Agriculture',
    'ICT',
    'Entrepreneurship',
    'Luganda',
    'Kiswahili',
    'Christian Religious Education',
    'Islamic Religious Education',
    'Literature in English',
    'Art and Design',
    'Technology and Design',
    'Physical Education',
  ],
  'Upper Secondary': [
    'Mathematics (Principal)',
    'Subsidiary Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'Geography',
    'History',
    'Literature in English',
    'Economics',
    'Agriculture',
    'ICT (Subsidiary)',
    'Entrepreneurship',
    'Technology and Design',
    'General Paper',
  ],
};

export const MATH_TOPICS: string[] = [
  'Number systems',
  'Whole numbers',
  'Fractions',
  'Decimals',
  'Percentages',
  'Ratio and proportion',
  'Algebra',
  'Equations and inequalities',
  'Indices',
  'Logarithms',
  'Sets',
  'Geometry',
  'Mensuration',
  'Statistics',
  'Probability',
  'Graphs',
  'Trigonometry',
  'Coordinate geometry',
  'Sequences and patterns',
  'Vectors',
  'Transformations',
  'Financial mathematics',
  'Mathematical reasoning',
  'Problem-solving',
];

export const CONVERSATION_MODES: Array<{
  id: ConversationMode;
  summary: string;
}> = [
  { id: 'Teach Me', summary: 'Full structured lesson from introduction to assessment.' },
  { id: 'Explain Simply', summary: 'Plain language and everyday Ugandan examples.' },
  { id: 'Step-by-Step', summary: 'Numbered working explaining why each step matters.' },
  { id: 'Test Me', summary: 'Guided check questions waiting for your response.' },
  { id: 'Practice Mode', summary: 'Progressive exercises calibrated to your class.' },
  { id: 'Exam Preparation', summary: 'CBC-aligned revision distinguished from pre-CBC papers.' },
  { id: 'Real-Life Application', summary: 'How the concept applies in homes, farms, and markets.' },
  { id: 'Challenge Mode', summary: 'Higher-order reasoning and multi-step problems.' },
  { id: 'Correct My Work', summary: 'Find mistakes, explain misconceptions, and guide fixes.' },
  { id: 'Ask My Teacher AI', summary: 'Professional pedagogy, CBC alignment, and classroom advice.' },
];

export const GENERIC_SKILLS: string[] = [
  'Critical thinking and problem-solving',
  'Creativity and innovation',
  'Communication',
  'Co-operation and self-directed learning',
  'Mathematical computation and ICT proficiency',
  'Decision-making',
];

export const CROSS_CUTTING_ISSUES: string[] = [
  'Environmental awareness',
  'Health and sanitation',
  'Life skills and values',
  'Financial literacy',
  'Patriotism and citizenship',
  'Gender equity and inclusion',
];

export const CBC_SCENARIO_SEEDS: Array<{
  id: string;
  title: string;
  level: EducationLevel;
  classLevel: string;
  subject: string;
  topic: string;
  context: string;
  skills: string[];
}> = [
  {
    id: 'garden-area',
    title: 'School Garden Area & Fencing',
    level: 'Lower Secondary',
    classLevel: 'S1',
    subject: 'Mathematics',
    topic: 'Mensuration',
    context:
      'A school in Mbale plans to fence and plant beans in an L-shaped demonstration garden. Learners measure dimensions, calculate perimeter, area, seed rate, and fencing cost in UGX.',
    skills: ['Problem-solving', 'Mathematical reasoning', 'Decision-making'],
  },
  {
    id: 'shop-profit',
    title: 'Trading Centre Profit & Loss',
    level: 'Primary',
    classLevel: 'P6',
    subject: 'Mathematics',
    topic: 'Financial mathematics',
    context:
      'A shopkeeper in Gulu buys sacks of posho and sugar wholesale, accounts for boda-boda transport costs, sets retail prices, and calculates net profit or loss.',
    skills: ['Critical thinking', 'Financial literacy', 'Self-directed learning'],
  },
  {
    id: 'household-budget',
    title: 'Family Monthly Household Budget',
    level: 'Lower Secondary',
    classLevel: 'S2',
    subject: 'Mathematics',
    topic: 'Ratio and proportion',
    context:
      'A family allocates monthly income across food, school fees, utilities, transport, and emergency savings using ratios, percentages, and pie-chart data.',
    skills: ['Decision-making', 'Communication', 'Mathematical reasoning'],
  },
  {
    id: 'water-supply',
    title: 'Community Clean Water Investigation',
    level: 'Lower Secondary',
    classLevel: 'S3',
    subject: 'Biology',
    topic: 'Health, water quality, and ecology',
    context:
      'Residents near a trading centre notice seasonal borehole turbidity. Learners propose water-testing steps, identify contamination pathways, and design a community action plan.',
    skills: ['Critical thinking', 'Collaboration', 'Environmental awareness'],
  },
  {
    id: 'classroom-measure',
    title: 'Classroom Renovation & Paint Estimation',
    level: 'Primary',
    classLevel: 'P7',
    subject: 'Mathematics',
    topic: 'Geometry',
    context:
      'The school committee wants to repaint a classroom excluding two windows and a door. Learners measure wall heights, subtract openings, and estimate paint tins required.',
    skills: ['Practical application', 'Problem-solving', 'Collaboration'],
  },
  {
    id: 'plastic-pollution',
    title: 'Investigating Plastic Pollution at School',
    level: 'Lower Secondary',
    classLevel: 'S2',
    subject: 'Chemistry',
    topic: 'Materials, plastics, and environmental chemistry',
    context:
      'A student club audits single-use plastics disposed of on school grounds across one week, tallies mass by category, and pitches biodegradable alternatives to school leaders.',
    skills: ['Creativity and innovation', 'Communication', 'Environmental awareness'],
  },
];

export const TEACHER_RESOURCE_TYPES = [
  'Lesson Plan',
  'Scheme of Work',
  'Classroom Notes',
  'Worksheet',
  'Practical Activity',
  'Assessment Rubric',
  'Differentiated Guide',
  'Marking Guide',
] as const;

export type TeacherResourceType = (typeof TEACHER_RESOURCE_TYPES)[number];

export const QUESTION_FORMATS = [
  'Scenario-based',
  'Multiple-choice',
  'Structured',
  'Short-answer',
  'Long-answer',
  'Practical assignment',
  'Investigation',
  'Mathematical word problems',
] as const;

export const NCDC_REFERENCE_URL = 'https://ncdc.go.ug/';

export function getEducationLevelForClass(classLevel: string): EducationLevel {
  if (classLevel.startsWith('P')) return 'Primary';
  if (classLevel === 'S5' || classLevel === 'S6') return 'Upper Secondary';
  return 'Lower Secondary';
}

export interface CurriculumSnippet {
  title: string;
  sourceType: string;
  classLevel: string;
  subject: string;
  topic: string;
  learningOutcome?: string;
  competency?: string;
  sectionRef?: string;
  officialUrl?: string;
  isRevisedCbc: boolean;
  contentExcerpt: string;
}

export const STARTER_REFERENCE_NOTES: Array<Omit<CurriculumSnippet, 'contentExcerpt'> & { contentExcerpt: string; educationLevel: EducationLevel; learningActivity: string; assessmentStandard: string }> = [
  {
    title: 'NCDC Lower Secondary Curriculum Framework — Core Structure',
    sourceType: 'Learning Framework',
    educationLevel: 'Lower Secondary',
    classLevel: 'S1',
    subject: 'Mathematics',
    topic: 'Number systems',
    learningOutcome: 'Framework orientation: Learners work across number bases, integers, fractions, and ratios using practical investigation.',
    competency: 'Generic skills include critical thinking, problem-solving, communication, co-operation, and mathematical computation.',
    learningActivity: 'Group inquiry tasks grounded in everyday Ugandan markets, agriculture, and household measurements.',
    assessmentStandard: 'Continuous formative observation plus end-of-cycle scenario-based items assessing competence rather than rote recall.',
    sectionRef: 'NCDC Portal Reference',
    officialUrl: 'https://ncdc.go.ug/',
    isRevisedCbc: true,
    contentExcerpt:
      'Uganda’s revised Lower Secondary Competence-Based Curriculum (implemented from S1–S4) emphasizes learner-centered discovery, generic skills, values and attitudes, cross-cutting issues, and real-life problem-solving. It must not be confused with the legacy knowledge-heavy O-Level syllabus. Refer directly to the official NCDC syllabus booklet at ncdc.go.ug for exact statutory phrasing of individual learning outcomes.',
  },
  {
    title: 'Uganda Primary Thematic Curriculum Reference (P1–P3)',
    sourceType: 'Learning Framework',
    educationLevel: 'Primary',
    classLevel: 'P2',
    subject: 'Literacy I & II (Thematic)',
    topic: 'Thematic learning areas',
    learningOutcome: 'Early primary learning integrates literacy, numeracy, and life skills around familiar community themes.',
    competency: 'Communication, numeracy foundations, listening, speaking, reading, and writing in familiar language transitioning to English.',
    learningActivity: 'Stories, songs, counting real objects, drawing, and local environment observation walks.',
    assessmentStandard: 'Ongoing oral, practical, and observation checks suitable for young learners.',
    sectionRef: 'NCDC Primary Thematic Reference',
    officialUrl: 'https://ncdc.go.ug/',
    isRevisedCbc: true,
    contentExcerpt:
      'In P1–P3, Uganda uses the Thematic Curriculum organized around everyday themes familiar to the child (home, school, community, weather, transport, food). P4 is the transition year toward subject-based learning (P5–P7). Consult ncdc.go.ug for full official thematic matrices.',
  },
  {
    title: 'Distinguishing Revised CBC vs Legacy Pre-CBC O-Level',
    sourceType: 'Assessment Guideline',
    educationLevel: 'Lower Secondary',
    classLevel: 'S4',
    subject: 'English Language',
    topic: 'Assessment standards and scenario items',
    learningOutcome: 'Learners and teachers clearly differentiate scenario-based competence assessment from pre-CBC recall papers.',
    competency: 'Critical thinking, contextual writing, evaluation of real-life evidence, and clear communication.',
    learningActivity: 'Comparing a recall-style historical question with a realistic scenario-based task requiring application and justification.',
    assessmentStandard: 'CBC marks evidence of reasoning, accuracy, relevance, and coherence rather than verbatim memorization.',
    sectionRef: 'Curriculum Alignment Guide',
    officialUrl: 'https://ncdc.go.ug/',
    isRevisedCbc: true,
    contentExcerpt:
      'Historical UNEB pre-CBC papers may be consulted purely for foundational concept practice, and MUST always be labelled "Historical (Pre-CBC)". Current revised Lower Secondary CBC items use realistic Ugandan scenarios where learners apply competencies to solve problems.',
  },
];
