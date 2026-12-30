export type AnsweringTeachingMode =
  | 'LEARN THE METHOD'
  | 'GUIDED ANSWERING'
  | 'MODEL ANSWER'
  | 'IMPROVE MY ANSWER'
  | 'EXAMINER MODE'
  | 'POINT DEVELOPMENT'
  | 'PRACTICE MODE';

export const ANSWERING_TEACHING_MODES: Array<{
  id: AnsweringTeachingMode;
  label: string;
  summary: string;
}> = [
  { id: 'LEARN THE METHOD', label: 'Learn the Method', summary: 'Break down what the command word demands and how this subject expects you to answer.' },
  { id: 'GUIDED ANSWERING', label: 'Guided Answering', summary: 'Build your answer step by step with targeted prompts before revealing a model response.' },
  { id: 'MODEL ANSWER', label: 'Model Answer', summary: 'Inspect a well-developed example calibrated to the class, subject, and marks allocated.' },
  { id: 'IMPROVE MY ANSWER', label: 'Improve My Answer', summary: 'Check relevance, terminology, development, evidence, and clarity on your own draft.' },
  { id: 'EXAMINER MODE', label: 'Examiner Mode', summary: 'Assess your response strictly against a supplied marking guide or suggested rubric.' },
  { id: 'POINT DEVELOPMENT', label: 'Point Development', summary: 'Transform short, undeveloped bullet points into full academic explanations.' },
  { id: 'PRACTICE MODE', label: 'Practice Mode', summary: 'Generate a fresh scenario or structured question to practise answering independently.' },
];

export interface CommandWordSpec {
  word: string;
  requires: string;
  detailLevel: 'Brief' | 'Moderate' | 'Detailed' | 'Extended & Balanced';
  needsExamples: string;
  needsConclusion: boolean;
  structureHint: string;
}

export const COMMAND_WORDS: CommandWordSpec[] = [
  { word: 'STATE', requires: 'Give a clear, concise fact, rule, or answer without long elaboration.', detailLevel: 'Brief', needsExamples: 'Only if asked', needsConclusion: false, structureHint: 'Direct factual statement using exact subject terminology.' },
  { word: 'IDENTIFY', requires: 'Recognise and name the correct factor, structure, event, or feature accurately.', detailLevel: 'Brief', needsExamples: 'Rarely', needsConclusion: false, structureHint: 'Accurate name/term, briefly anchored to the prompt.' },
  { word: 'NAME', requires: 'Provide the exact name of an item, organ, place, person, compound, or law.', detailLevel: 'Brief', needsExamples: 'No', needsConclusion: false, structureHint: 'Exact naming without filler phrases.' },
  { word: 'LIST', requires: 'Present required distinct points cleanly without repeating ideas.', detailLevel: 'Brief', needsExamples: 'No', needsConclusion: false, structureHint: 'Distinct numbered or bulleted items.' },
  { word: 'DEFINE', requires: 'Give the exact, concise, syllabus-accurate meaning of a term or concept.', detailLevel: 'Brief', needsExamples: 'Only if asked', needsConclusion: false, structureHint: 'Core meaning + defining condition/property using exact subject terms.' },
  { word: 'OUTLINE', requires: 'Summarize the main features, steps, or points clearly and concisely.', detailLevel: 'Moderate', needsExamples: 'Optional', needsConclusion: false, structureHint: 'Point + brief clarifying phrase.' },
  { word: 'DESCRIBE', requires: 'Give an account of characteristics, sequence of events, patterns, or what is observed.', detailLevel: 'Moderate', needsExamples: 'Helpful (data/features)', needsConclusion: false, structureHint: 'Ordered sequence or visible characteristics (no causes unless asked).' },
  { word: 'EXPLAIN', requires: 'State the point and show HOW or WHY it happens using cause-and-effect reasoning.', detailLevel: 'Detailed', needsExamples: 'Strongly recommended', needsConclusion: false, structureHint: 'Point → Mechanism / Reason → Effect / Evidence.' },
  { word: 'DISCUSS', requires: 'Examine multiple sides, arguments, or viewpoints with supporting evidence.', detailLevel: 'Extended & Balanced', needsExamples: 'Required', needsConclusion: true, structureHint: 'Arguments for + Arguments against + Evidence + Focused conclusion.' },
  { word: 'COMPARE', requires: 'Identify both similarities AND differences explicitly using paired criteria.', detailLevel: 'Detailed', needsExamples: 'Required', needsConclusion: false, structureHint: 'Point-by-point paired comparison (whereas / similarly).' },
  { word: 'CONTRAST', requires: 'Focus strictly on clear differences between two items, processes, or events.', detailLevel: 'Detailed', needsExamples: 'Recommended', needsConclusion: false, structureHint: 'Feature A vs Feature B on the same criterion.' },
  { word: 'DISTINGUISH', requires: 'Show clearly how two easily confused terms or concepts differ in meaning or role.', detailLevel: 'Moderate', needsExamples: 'Helpful', needsConclusion: false, structureHint: 'Define X in relation to Y using the same basis of contrast.' },
  { word: 'ANALYSE', requires: 'Break an issue, source, or data set into parts and explain relationships between them.', detailLevel: 'Extended & Balanced', needsExamples: 'Required (evidence/data)', needsConclusion: true, structureHint: 'Component → Relationship / Cause → Evidence → Implication.' },
  { word: 'EXAMINE', requires: 'Investigate carefully from multiple angles, unpacking underlying reasons and impacts.', detailLevel: 'Extended & Balanced', needsExamples: 'Required', needsConclusion: true, structureHint: 'Multiple developed dimensions + evidence + summary.' },
  { word: 'EVALUATE', requires: 'Weigh strengths against weaknesses or evidence against criteria to reach a reasoned judgement.', detailLevel: 'Extended & Balanced', needsExamples: 'Required', needsConclusion: true, structureHint: 'Strengths + Limitations + Evidence + Defended judgement.' },
  { word: 'ASSESS', requires: 'Judge the importance, value, success, or impact of something using evidence.', detailLevel: 'Extended & Balanced', needsExamples: 'Required', needsConclusion: true, structureHint: 'Positive impact + Limitations + Clear verdict.' },
  { word: 'JUSTIFY', requires: 'Defend a choice, conclusion, or decision with convincing facts, evidence, or principles.', detailLevel: 'Detailed', needsExamples: 'Required', needsConclusion: true, structureHint: 'Position → Supporting reasons & evidence → Why it holds.' },
  { word: 'SUGGEST', requires: 'Propose practical, realistic solutions or hypotheses tied to the given context.', detailLevel: 'Moderate', needsExamples: 'Context-linked', needsConclusion: false, structureHint: 'Actionable proposal → Why it fits the context → Expected outcome.' },
  { word: 'ILLUSTRATE', requires: 'Clarify an idea using concrete examples, case evidence, or labeled diagrams.', detailLevel: 'Detailed', needsExamples: 'Required', needsConclusion: false, structureHint: 'Concept → Specific example/diagram → Link back to concept.' },
  { word: 'ACCOUNT FOR', requires: 'Give clear reasons and evidence explaining why a situation or outcome occurred.', detailLevel: 'Detailed', needsExamples: 'Required', needsConclusion: false, structureHint: 'Reason → How it operated → Resulting outcome.' },
  { word: 'GIVE REASONS', requires: 'Provide clear, distinct causes or justifications directly explaining why something happens.', detailLevel: 'Moderate', needsExamples: 'Helpful', needsConclusion: false, structureHint: 'Distinct reason → Brief causal link to the outcome.' },
  { word: 'TO WHAT EXTENT', requires: 'Measure the degree of agreement or impact by weighing supporting and opposing factors.', detailLevel: 'Extended & Balanced', needsExamples: 'Required', needsConclusion: true, structureHint: 'Degree stated + Supporting evidence + Counter-factors + Final judgement.' },
];

export interface SubjectAnsweringModule {
  id: string;
  name: string;
  group: 'Humanities & Social' | 'Religious Studies' | 'Sciences' | 'Business & Practical';
  coreStructure: string;
  alternativeNote: string;
  questionTypes: string[];
  keyGuidance: string[];
  sentenceStarters: string[];
  weakExample: { prompt: string; weak: string; improved: string };
}

/**
 * Specialized answering intelligence modules for all Ugandan CBC subjects
 * EXCEPT Mathematics and Languages (which have dedicated teaching engines).
 */
export const SUBJECT_ANSWERING_MODULES: SubjectAnsweringModule[] = [
  {
    id: 'history',
    name: 'History & Political Education',
    group: 'Humanities & Social',
    coreStructure: 'POINT → EXPLANATION → HISTORICAL EVIDENCE / EXAMPLE → SIGNIFICANCE',
    alternativeNote: 'For comparison items, paired thematic paragraphs may also be used instead of separate blocks.',
    questionTypes: [
      'Causes & effects',
      'Reasons & contributions',
      'Achievements & challenges',
      'Importance & significance',
      'Similarities & differences',
      'Historical & political developments',
      'Historical interpretations',
    ],
    keyGuidance: [
      'Open each paragraph with one clear, distinct historical point.',
      'Develop the idea instead of repeating the topic sentence in new words.',
      'Anchor claims with accurate names, places, treaties, dates, or events.',
      'Maintain chronological accuracy and do not mix causes with effects.',
      'Avoid irrelevant narrative; write a focused conclusion when weighing significance.',
    ],
    sentenceStarters: [
      'One of the major causes was…',
      'This contributed to…',
      'Consequently…',
      'This marked an important development because…',
    ],
    weakExample: {
      prompt: 'Explain one factor that weakened traditional political systems during colonial rule. (2 marks)',
      weak: 'Indirect rule.',
      improved:
        'Use of indirect rule weakened traditional authority because colonial administrators placed local chiefs under European supervision and replaced leaders who resisted policies. Consequently, chiefs became accountable to colonial officials rather than their own subjects, eroding indigenous legitimacy.',
    },
  },
  {
    id: 'geography',
    name: 'Geography',
    group: 'Humanities & Social',
    coreStructure: 'IDENTIFY FACTOR → EXPLAIN HOW IT OPERATES → SHOW ITS EFFECT → PROVIDE EXAMPLE',
    alternativeNote: 'Mapwork and photograph interpretation begin with compass/grid reference or foreground/middleground/background evidence.',
    questionTypes: [
      'Causes, factors & effects',
      'Importance, problems & solutions',
      'Processes & relationships',
      'Distribution & comparisons',
      'Environmental issues',
      'Map, graph & photograph interpretation',
    ],
    keyGuidance: [
      'Distinguish clearly between physical, human, and economic geography.',
      'Use accurate geographical terminology (e.g. relief, drainage, altitude, leaching, agglomeration).',
      'Support distribution and process claims with real Ugandan or regional examples.',
      'Quote figures, grid references, directions, or visual features for map, graph, and photo items.',
    ],
    sentenceStarters: [
      'One of the factors responsible was…',
      'This occurs because…',
      'As a result…',
      'This affects the environment by…',
    ],
    weakExample: {
      prompt: 'Explain one human problem facing urban areas in Uganda. (2 marks)',
      weak: 'Unemployment.',
      improved:
        'Unemployment: Rapid rural-to-urban migration increases the labour force faster than industries and services can create jobs. As a result, many residents lack regular income, making it difficult to meet basic needs such as housing, food, and healthcare—for example in expanding informal settlements around Kampala.',
    },
  },
  {
    id: 'cre',
    name: 'Christian Religious Education (CRE)',
    group: 'Religious Studies',
    coreStructure: 'RELIGIOUS POINT → EXPLANATION → BIBLICAL SUPPORT → CONTEMPORARY APPLICATION',
    alternativeNote: 'Pure knowledge questions focus on accurate scripture accounts, while evaluation items weigh moral reasoning.',
    questionTypes: [
      'Biblical teachings & beliefs',
      'Christian values & biblical events',
      'Moral questions',
      'Contemporary Christian challenges',
      'Lessons from biblical characters',
      'Application of Christian teachings',
    ],
    keyGuidance: [
      'Use accurate biblical book, chapter, and verse references — never invent quotations.',
      'Distinguish factual biblical recall from contemporary moral application and evaluation.',
      'Explain how the teaching guides attitudes, choices, or community life in Uganda today.',
    ],
    sentenceStarters: [
      'Christians are taught to…',
      'According to the biblical account…',
      'This teaching encourages believers to…',
      'In contemporary Ugandan society, this implies that…',
    ],
    weakExample: {
      prompt: 'Explain one Christian teaching about forgiveness. (2 marks)',
      weak: 'Christians should forgive.',
      improved:
        'Christians are taught to forgive others unconditionally even after repeated wrongdoing. In Matthew 18:21–22, Jesus teaches Peter to forgive "seventy-seven times," showing mercy should not be limited. In Ugandan communities today, this guides believers to choose reconciliation over revenge during family or neighbourly disputes.',
    },
  },
  {
    id: 'ire',
    name: 'Islamic Religious Education (IRE)',
    group: 'Religious Studies',
    coreStructure: 'ISLAMIC PRINCIPLE → EXPLANATION → QURAN / HADITH REFERENCE → DAILY APPLICATION',
    alternativeNote: 'Distinguish established Islamic texts (verify exact Surah/Ayah before quoting) from practical moral reasoning.',
    questionTypes: [
      'Pillars of Islam & Iman',
      'Teachings of the Quran & Sunnah',
      'Moral & social ethics',
      'Contemporary challenges',
      'Lessons from prophets & companions',
    ],
    keyGuidance: [
      'Use accurate Islamic terminology (e.g. Zakah, Tawhid, Sadaqah, Ummah, Taqwa) and clearly explain its meaning.',
      'Never fabricate Quranic verses or Hadith citations; state the principle clearly if exact numbering is uncertain.',
      'Connect teachings to ethical conduct, social justice, and harmony in Ugandan society.',
    ],
    sentenceStarters: [
      'Islam teaches believers to…',
      'This principle promotes…',
      'In everyday community life, a Muslim applies this by…',
    ],
    weakExample: {
      prompt: 'Explain one social importance of Zakah. (2 marks)',
      weak: 'Zakah helps poor people.',
      improved:
        'Zakah promotes social justice and poverty reduction by requiring eligible Muslims to share a fixed portion of qualifying wealth with those in need. This reduces economic hardship, fosters gratitude and brotherhood within the Ummah, and helps vulnerable community members meet essential needs.',
    },
  },
  {
    id: 'biology',
    name: 'Biology',
    group: 'Sciences',
    coreStructure: 'BIOLOGICAL FEATURE → EXPLANATION → FUNCTION → RESULT',
    alternativeNote: 'For processes, write steps in exact physiological sequence. For practicals, separate Observation, Result, Interpretation, and Conclusion.',
    questionTypes: [
      'Functions & adaptations',
      'Processes & sequences',
      'Causes, effects & comparisons',
      'Classification & relationships',
      'Experiments & investigations',
    ],
    keyGuidance: [
      'For adaptations: state the structural feature AND explain clearly how it aids survival in that habitat.',
      'For processes: maintain exact chronological order (e.g. ingestion → digestion → absorption).',
      'For practical investigations: keep raw observations distinct from interpretations and conclusions.',
      'Use precise biological vocabulary (e.g. osmosis, enzyme substrate, surface-area-to-volume ratio).',
    ],
    sentenceStarters: [
      'This structure is adapted to…',
      'This process occurs when…',
      'Consequently, the organism…',
      'The observed result indicates that…',
    ],
    weakExample: {
      prompt: 'Explain how a leaf is adapted for photosynthesis. (2 marks)',
      weak: 'Leaves are green and broad.',
      improved:
        'A leaf has a broad, thin lamina containing abundant chlorophyll in its palisade cells. The broad surface maximizes light absorption while thinness shortens the diffusion distance for carbon dioxide, increasing the rate of photosynthesis.',
    },
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    group: 'Sciences',
    coreStructure: 'OBSERVATION → INFERENCE → CHEMICAL EXPLANATION → CONCLUSION',
    alternativeNote: 'For stoichiometry and quantitative calculations, show mole ratios, equations, working, and units cleanly.',
    questionTypes: [
      'Chemical reactions & equations',
      'Observations vs inferences',
      'Calculations & moles',
      'Properties & bonding',
      'Laboratory procedures & resource-based questions',
      'Experimental investigations',
    ],
    keyGuidance: [
      'Never confuse what is directly seen/smelled/heard (observation) with what it means chemically (inference).',
      'Use balanced chemical equations, correct formulae, and state symbols (s), (l), (g), (aq) when required.',
      'In calculations, show formula, substitution, intermediate steps, and final unit.',
    ],
    sentenceStarters: [
      'The observation indicates that…',
      'This reaction occurs because…',
      'The resulting substance is…',
      'From the balanced equation…',
    ],
    weakExample: {
      prompt: 'State what is observed and inferred when dilute HCl reacts with calcium carbonate. (2 marks)',
      weak: 'Carbon dioxide is made.',
      improved:
        'Observation: Effervescence (bubbles of a colourless gas) occurs and the white solid gradually dissolves. Inference: A gas (carbon dioxide, confirmed by turning limewater milky) is evolved during an acid–carbonate reaction.',
    },
  },
  {
    id: 'physics',
    name: 'Physics',
    group: 'Sciences',
    coreStructure: 'Theory: PRINCIPLE → EXPLANATION → APPLICATION → RESULT | Calculations: GIVEN → REQUIRED → FORMULA → SUBSTITUTION → WORKING → ANSWER WITH UNIT',
    alternativeNote: 'Graphical questions should cite axis quantities, gradient meaning, units, and trend intervals.',
    questionTypes: [
      'Scientific principles & physical laws',
      'Applications & explanations',
      'Experiments, graphs & diagrams',
      'Measurements & calculations',
    ],
    keyGuidance: [
      'Name the exact physical law or principle before applying it.',
      'For every calculation, list given quantities with converted SI units, state the formula, substitute, compute, and include the unit.',
      'Ensure force/ray/circuit diagrams use clean labels and directional arrows.',
    ],
    sentenceStarters: [
      'According to the principle of…',
      'This happens because…',
      'Applying the relationship…',
      'Therefore, the object…',
    ],
    weakExample: {
      prompt: 'Explain why a ship made of steel floats on water. (2 marks)',
      weak: 'Because of upthrust.',
      improved:
        'According to Archimedes’ principle, a floating body displaces its own weight of liquid. A steel ship is shaped with a large hollow volume so its average density (total mass divided by total enclosed volume) is less than that of water, allowing it to displace enough water to generate an upthrust equal to its weight.',
    },
  },
  {
    id: 'entrepreneurship',
    name: 'Entrepreneurship Education',
    group: 'Business & Practical',
    coreStructure: 'IDENTIFY ISSUE → EXPLAIN → PROPOSE SOLUTION → JUSTIFY EXPECTED BENEFIT',
    alternativeNote: 'Financial and business-plan items should show clear tables, costings in UGX, or realistic market evidence.',
    questionTypes: [
      'Business opportunities & challenges',
      'Advantages & disadvantages',
      'Business planning & market research',
      'Financial management & record-keeping',
      'Business decisions & evaluation',
    ],
    keyGuidance: [
      'Frame solutions practically around Ugandan small- and medium-enterprise realities.',
      'Distinguish revenue, gross profit, operating expenses, and net profit clearly.',
      'Always justify how a recommendation benefits sales, cash flow, sustainability, or customers.',
    ],
    sentenceStarters: [
      'One key business challenge is…',
      'To address this, the entrepreneur should…',
      'This decision is beneficial because…',
    ],
    weakExample: {
      prompt: 'Suggest one way a school canteen can retain customers. (2 marks)',
      weak: 'Good customer care.',
      improved:
        'Maintaining reliable hygiene and prompt service during break time: ensuring clean food handling and pre-packaged popular snacks reduces queues for learners with short breaks. This builds customer trust, encourages repeat daily purchases, and increases steady sales revenue.',
    },
  },
  {
    id: 'physical-education',
    name: 'Physical Education',
    group: 'Business & Practical',
    coreStructure: 'SKILL / RULE → PREPARATION & EXECUTION SEQUENCE → SAFETY / FITNESS → PERFORMANCE BENEFIT',
    alternativeNote: 'Separate written rules and biomechanical reasoning clearly from practical demonstration cues.',
    questionTypes: [
      'Sports skills & techniques',
      'Rules & officiating',
      'Fitness & health benefits',
      'Safety & injury prevention',
      'Practical demonstrations',
    ],
    keyGuidance: [
      'Present physical techniques in chronological order: stance/preparation → execution → follow-through.',
      'Highlight warm-up, hydration, equipment safety, and fair play rules where relevant.',
      'Distinguish theoretical knowledge of a rule from observable practical execution.',
    ],
    sentenceStarters: [
      'First, the performer assumes…',
      'During execution, attention should be placed on…',
      'This technique improves performance and safety by…',
    ],
    weakExample: {
      prompt: 'Describe how to execute a safe chest pass in netball. (2 marks)',
      weak: 'Throw the ball with two hands.',
      improved:
        'Stand balanced with feet shoulder-width apart and elbows tucked close while holding the ball with both hands at chest height. Step forward into the pass, extend the arms smoothly pushing with the fingers toward the teammate’s chest, and follow through with wrists flicked outward for accuracy and control.',
    },
  },
  {
    id: 'agriculture',
    name: 'Agriculture',
    group: 'Business & Practical',
    coreStructure: 'PRACTICE / FACTOR → HOW IT WORKS → EFFECT ON CROP/LIVESTOCK → LOCAL EXAMPLE / BENEFIT',
    alternativeNote: 'For farm trials or pest scenarios, integrate environmental sustainability and economic cost-benefit.',
    questionTypes: [
      'Soil management & fertility',
      'Crop & animal husbandry',
      'Pests, diseases & control',
      'Farm economics & post-harvest handling',
      'Sustainable farming & climate adaptation',
    ],
    keyGuidance: [
      'Tie recommendations to practical Ugandan farming conditions and locally available materials (e.g. mulching, compost, crop rotation).',
      'Explain the biological or soil mechanism behind each recommended farm practice.',
    ],
    sentenceStarters: [
      'Applying this practice helps the farmer by…',
      'This works because it…',
      'Over time, this improves yield and soil health by…',
    ],
    weakExample: {
      prompt: 'Explain one benefit of mulching a banana plantation. (2 marks)',
      weak: 'It keeps water.',
      improved:
        'Mulching covers the soil surface around banana stools with dry organic matter such as grass or banana leaves. This shields soil from direct sunlight, reduces evaporation to conserve moisture during dry spells, suppresses weeds, and adds humus as it decomposes.',
    },
  },
  {
    id: 'literature',
    name: 'Literature in English',
    group: 'Humanities & Social',
    coreStructure: 'POINT / CLAIM → TEXTUAL EVIDENCE → LITERARY ANALYSIS → EFFECT / RELEVANCE',
    alternativeNote: 'For unseen poetry or prose extracts, quote exact short phrases from the passage and link techniques directly to mood, tone, and meaning.',
    questionTypes: [
      'Character traits & development',
      'Themes & moral lessons',
      'Style, imagery & literary devices',
      'Unseen poetry & prose extracts',
      'Plot, conflict & setting analysis',
      'Relevance to contemporary society',
    ],
    keyGuidance: [
      'Make a clear analytical point instead of retelling the story line by line.',
      'Back every point with accurate references, scenes, or brief verified quotes — never invent text.',
      'Explain how literary devices (irony, metaphor, imagery, tone, symbolism) shape meaning.',
      'Connect themes thoughtfully to real-life experiences in Ugandan society when asked.',
    ],
    sentenceStarters: [
      'The writer portrays this theme through…',
      'This is clearly illustrated when…',
      'By using this device, the poet emphasizes…',
      'In Ugandan society today, this reflects…',
    ],
    weakExample: {
      prompt: 'Explain how one literary device enhances meaning in a poem about drought. (2 marks)',
      weak: 'There is personification in the poem.',
      improved:
        'The poet uses personification by describing the sun as "chewing the dry soil mercilessly." This portrays the drought as an active, hostile force, helping the reader feel the helplessness and urgency faced by farming communities.',
    },
  },
  {
    id: 'technology-design',
    name: 'Technology and Design',
    group: 'Business & Practical',
    coreStructure: 'DESIGN BRIEF / NEED → MATERIAL & TOOL SELECTION → PROCESS / DRAWING & SAFETY → EVALUATION',
    alternativeNote: 'For technical drawing items, label views, projection method, scale, units, and dimensions cleanly before interpreting features.',
    questionTypes: [
      'Design briefs & problem-solving',
      'Material properties & selection',
      'Tools, fabrication & workshop safety',
      'Technical drawing & projections',
      'Testing, maintenance & evaluation',
    ],
    keyGuidance: [
      'Justify material and tool choices using strength, durability, local availability, cost, and sustainability.',
      'Outline workshop procedures in logical sequence and always cite relevant safety precautions and PPE.',
      'Distinguish between orthographic, isometric, and oblique drawing conventions accurately.',
      'Evaluate prototypes against the original user need and design specifications.',
    ],
    sentenceStarters: [
      'To meet the design brief, the best material is…',
      'During fabrication, the worker should first…',
      'Observing this safety rule prevents…',
      'This design succeeds because it meets the specification of…',
    ],
    weakExample: {
      prompt: 'Suggest one material for building a reusable outdoor school noticeboard frame and justify your choice. (2 marks)',
      weak: 'Use metal because it is strong.',
      improved:
        'Treated hardwood or powder-coated mild steel: mild steel resists warping and termite damage in outdoor Ugandan weather, and applying an anti-rust coat protects it from rainfall. This provides a rigid, low-maintenance frame that lasts several school terms.',
    },
  },
  {
    id: 'other-cbc',
    name: 'Other CBC Subjects (ICT, Art & Design, etc.)',
    group: 'Business & Practical',
    coreStructure: 'CONCEPT / REQUIREMENT → STEP-BY-STEP PROCESS / RATIONALE → CONTEXTUAL APPLICATION → OUTCOME',
    alternativeNote: 'Adapt structure to the specific NCDC syllabus guide for subjects such as ICT, Art & Design, or Performing Arts.',
    questionTypes: [
      'ICT & digital literacy',
      'Design & visual communication',
      'Applied practical tasks',
      'Scenario evaluation',
    ],
    keyGuidance: [
      'State clearly how the subject tool, concept, or design principle solves the scenario problem.',
      'Document steps logically and distinguish technical execution from user/community impact.',
    ],
    sentenceStarters: [
      'To accomplish this task effectively…',
      'Applying this design/technical principle ensures…',
      'As a result, the final output meets the user’s need because…',
    ],
    weakExample: {
      prompt: 'Explain one advantage of using spreadsheet formulas for school fee records. (2 marks)',
      weak: 'It is fast.',
      improved:
        'Using formulas such as SUM and subtraction automatically recalculates balances whenever a payment entry is updated. This minimizes manual arithmetic errors, saves administrative time, and keeps fee tracking accurate and transparent.',
    },
  },
];

export const SUBJECT_MODULE_BY_NAME: Record<string, SubjectAnsweringModule> = Object.fromEntries(
  SUBJECT_ANSWERING_MODULES.map((m) => [m.name, m])
);

export function detectCommandWordLocal(question: string): CommandWordSpec | null {
  const upper = ` ${question.toUpperCase()} `;
  const multiWord = COMMAND_WORDS.filter((c) => c.word.includes(' '));
  for (const spec of multiWord) {
    if (upper.includes(` ${spec.word} `) || upper.includes(`${spec.word}:`) || upper.includes(`${spec.word}?`)) {
      return spec;
    }
  }
  const singleWord = COMMAND_WORDS.filter((c) => !c.word.includes(' '));
  for (const spec of singleWord) {
    const regex = new RegExp(`\\b${spec.word}\\b`, 'i');
    if (regex.test(question)) {
      return spec;
    }
  }
  return null;
}

export function getSuggestedMarksGuide(marks: number | null, commandWord: CommandWordSpec | null): string {
  if (!marks || marks <= 0) {
    return 'No marks specified. Judge depth by the command word requirement and syllabus scope rather than assuming a fixed point count.';
  }
  const cw = commandWord?.word || 'this question';
  if (marks <= 2) {
    return `Suggested guide (${marks} marks): Focused response tailored to ${cw}. Do not pad with repetition—provide accurate terminology and concise reasoning where required.`;
  }
  if (marks <= 5) {
    return `Suggested guide (${marks} marks): Moderately developed response. Typically marks reward distinct valid points AND their explanation/evidence (not necessarily one point per mark).`;
  }
  return `Suggested guide (${marks} marks): Extended response. Plan logically with developed paragraphs, concrete subject evidence/examples, and a brief conclusion if ${cw} calls for evaluation or discussion.`;
}

export function isMathOrLanguageSubject(subject: string): 'math' | 'language' | null {
  const s = subject.trim().toLowerCase();
  if (!s) return null;
  if (/\b(math|mathematics|maths|numeracy)\b/.test(s)) {
    return 'math';
  }
  if (/\bliterature\b/.test(s)) {
    return null;
  }
  if (
    /\b(english|luganda|kiswahili|swahili|literacy|language|languages|french|arabic|german|runyakore|runyankore|rukiga|luo|ateso|lusoga|lugbarati|latin)\b/.test(
      s
    )
  ) {
    return 'language';
  }
  return null;
}

