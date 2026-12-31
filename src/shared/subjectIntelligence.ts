/**
 * Shared Uganda CBC Subject-Specific Answering Intelligence Engine
 * Used across both the server prompt builder and client UI so every
 * subject automatically applies its appropriate academic response format.
 */

import {
  buildItemIntelligencePromptBlock,
  type VerifiedTechniqueSnippet,
} from './itemIntelligence.ts';

export interface AutoSubjectDetection {
  detectedSubject: string;
  secondarySubjects: string[];
  isMultiSubject: boolean;
  isMath: boolean;
  isLanguage: boolean;
  recommendedStructure: string;
  keyRules: string[];
}

const SUBJECT_KEYWORDS: Array<{
  subject: string;
  structure: string;
  keywords: RegExp;
  rules: string[];
}> = [
  {
    subject: 'History & Political Education',
    structure: 'POINT → EXPLANATION → HISTORICAL EVIDENCE / EXAMPLE → SIGNIFICANCE',
    keywords:
      /\b(history|historical|kingdom|buganda|bunyoro|ankole|toro|colonial|indirect rule|berlin conference|independence|constitution|parliament|cabinet|east african|migration|luo|bantu|ngoni|trade|slave trade|nationalism|world war|treaty|agreement|1900|kabaka|mwanga|muteesa|obote|amin|nrm|governance|political|resistance|collaboration|imperialism|scramble)\b/i,
    rules: [
      'Open each numbered paragraph with a bold, distinct historical point.',
      'Explain HOW or WHY the point happened instead of repeating it.',
      'Cite accurate historical names, places, dates, treaties, or events (never invent facts).',
      'Separate causes from effects and maintain chronological order.',
      'Include a brief focused conclusion when weighing significance, evaluation, or discussion.',
    ],
  },
  {
    subject: 'Geography',
    structure: 'FACTOR → EXPLANATION → GEOGRAPHICAL PROCESS → EFFECT / EXAMPLE',
    keywords:
      /\b(geography|geographical|soil erosion|erosion|deforestation|overgrazing|runoff|rainfall|climate|relief|altitude|drainage|lake victoria|nile|rwenzori|elgon|rift valley|faulting|volcanicity|weathering|glaciation|population|urbanization|rural-urban|migration|fishing|mining|tourism|forestry|irrigation|map work|grid reference|contour|compass|scale|photograph|foreground|background|vegetation|wetland|swamp|leaching|sediment|river|meander|delta)\b/i,
    rules: [
      'Distinguish physical, human, and economic geography clearly.',
      'Use precise geographical vocabulary (e.g. surface runoff, leaching, relief, agglomeration, gradient).',
      'Link every factor to the process and its concrete effect, using authentic Ugandan or regional examples.',
      'For mapwork/graph/photo questions, cite grid references, compass bearings, figures, or foreground/middleground/background features directly.',
    ],
  },
  {
    subject: 'Christian Religious Education (CRE)',
    structure: 'RELIGIOUS POINT → EXPLANATION → BIBLICAL SUPPORT → CONTEMPORARY APPLICATION',
    keywords:
      /\b(christian|cre|bible|biblical|jesus|christ|gospel|matthew|mark|luke|john|genesis|exodus|psalms|proverbs|romans|corinthians|ephesians|parable|apostle|peter|paul|moses|abraham|david|forgiveness|love your neighbor|salvation|baptism|prayer|church|moral|marriage|stewardship|covenant|resurrection|crucifixion|beatitudes|ten commandments|christian teaching)\b/i,
    rules: [
      'Use accurate biblical references only — NEVER fabricate book, chapter, verse, or quotations.',
      'Distinguish pure biblical recall from contemporary moral application and evaluation.',
      'Explain how the teaching guides attitudes, choices, or community harmony in Uganda today.',
    ],
  },
  {
    subject: 'Islamic Religious Education (IRE)',
    structure: 'ISLAMIC PRINCIPLE → EXPLANATION → QURAN / HADITH REFERENCE (when certain) → DAILY APPLICATION',
    keywords:
      /\b(islamic|ire|islam|quran|qur'an|hadith|sunnah|prophet muhammad|allah|zakah|zakat|salah|salat|sawm|hajj|shahadah|tawhid|taqwa|ummah|sadaqah|surah|ayah|ramadan|mosque|imam|caliph|hijrah|jihad|halal|haram|muslim|pillars of islam|iman|nikah)\b/i,
    rules: [
      'Use accurate Islamic terminology and briefly define key Arabic terms in context.',
      'NEVER invent Quranic verse numbers or Hadith citations; state the principle plainly if exact numbering is uncertain.',
      'Apply teachings to ethical conduct, social justice, and Ugandan community life.',
    ],
  },
  {
    subject: 'Biology',
    structure: 'BIOLOGICAL FEATURE / PROCESS → EXPLANATION → FUNCTION → RESULT',
    keywords:
      /\b(biology|biological|cell|mitosis|meiosis|photosynthesis|respiration|osmosis|diffusion|active transport|enzyme|digestion|leaf|stomata|xylem|phloem|transpiration|adaptation|adapted|heart|blood|circulation|kidney|nephron|excretion|hormone|nervous|neuron|reflex|reproduction|pollination|germination|ecosystem|food chain|food web|habitat|classification|vertebrate|insect|bacteria|virus|fungus|genetics|allele|chromosome|dna|immunity|vaccine|malaria|plasmodium|microscope|specimen|quadrat)\b/i,
    rules: [
      'For adaptations: name the structural feature AND explain clearly how it aids survival in that environment.',
      'For biological processes: explain steps in accurate chronological/physiological sequence.',
      'For practical investigations: keep raw Observations strictly separate from Results, Interpretation, and Conclusion.',
      'Use accurate biological terminology (e.g. semi-permeable membrane, surface-area-to-volume ratio, active site).',
    ],
  },
  {
    subject: 'Chemistry',
    structure:
      'ITEM-TYPE DEPENDENT — Observation/Inference/Explanation ONLY for qualitative test items; Equations/Calculations/Investigations/Scenarios each use their own dedicated structure.',
    keywords:
      /\b(chemistry|chemical|atom|molecule|ion|ionic|covalent|bonding|periodic table|alkali|halogen|acid|base|alkali|salt|neutralization|titration|ph|oxide|hydroxide|carbonate|effervescence|precipitate|limewater|litmus|electrolysis|mole|molar|stoichiometry|empirical formula|balanced equation|exothermic|endothermic|catalyst|reaction rate|oxidation|reduction|redox|rusting|alloy|fractional distillation|chromatography|polymer|hydrocarbon|alkane|alkene|ethanol|fermentation|haber|contact process|hard water|soft water)\b/i,
    rules: [
      'Match the exact Chemistry item type FIRST — do NOT force every Chemistry question into Observation → Inference → Explanation.',
      'For observation/inference items: strictly separate what is sensed (observation) from what it means chemically (inference) and why (explanation).',
      'Use accurate symbols, chemical formulae, balanced equations, and state symbols (s), (l), (g), (aq) where required.',
      'For mole/stoichiometry/titration items: show unit conversions, balanced equation, mole ratios, working steps, and final units.',
      'Never invent a fixed official structure for an item number (e.g. Chemistry Item 1 or Item 6) without seeing the actual question or paper format.',
    ],
  },
  {
    subject: 'Physics',
    structure:
      'Theory: PRINCIPLE → EXPLANATION → APPLICATION → RESULT | Calculations: GIVEN → REQUIRED → FORMULA → SUBSTITUTION → WORKING → ANSWER WITH UNITS',
    keywords:
      /\b(physics|physical law|force|newton|pressure|upthrust|archimedes|buoyancy|density|moment|lever|work done|energy|kinetic|potential|power|momentum|velocity|acceleration|speed|motion|gravity|friction|refraction|reflection|lens|mirror|focal length|wave|wavelength|frequency|amplitude|sound|light|ray diagram|circuit|voltage|current|resistance|ohm|resistor|series|parallel|electromagnet|transformer|generator|motor|heat|specific heat|latent heat|conduction|convection|radiation|radioactivity|half-life|si unit|joule|watt|pascal|ampere|volt|hertz)\b/i,
    rules: [
      'For theory questions: state the exact physical law/principle first, explain how it operates, apply it to the situation, and state the result.',
      'For ALL Physics calculations: use clean blocks — **Given** (convert to SI units) → **Required** → **Formula** → **Substitution** → **Working** → **Answer with SI unit**.',
      'For graph/diagram items: cite axis quantities, gradient/area physical meaning, units, and labeled arrows.',
    ],
  },
  {
    subject: 'Entrepreneurship Education',
    structure: 'BUSINESS ISSUE → EXPLANATION → SUGGESTED ACTION → EXPECTED BENEFIT',
    keywords:
      /\b(entrepreneur|entrepreneurship|business|enterprise|startup|customer|market research|marketing|sales|revenue|gross profit|net profit|cash flow|budget|capital|loan|interest|savings|bookkeeping|ledger|balance sheet|tax|ura|branding|packaging|pricing|competition|supply chain|canteen|shopkeeper|wholesaler|retailer|sole proprietorship|partnership|cooperative|business plan|risk management|insurance|advertising|productivity|innovation)\b/i,
    rules: [
      'Frame business advice realistically around Ugandan SME, market, school canteen, or farm-enterprise contexts (UGX figures where helpful).',
      'Distinguish revenue, cost of sales, gross profit, operating expenses, and net profit cleanly.',
      'Always justify how the proposed action improves customer retention, cash flow, sales, or sustainability.',
    ],
  },
  {
    subject: 'Physical Education',
    structure: 'SKILL IDENTIFICATION → TECHNIQUE → SEQUENCE → APPLICATION → BENEFITS',
    keywords:
      /\b(physical education|sport|sports|netball|football|soccer|volleyball|basketball|athletics|sprint|relay|high jump|long jump|shot put|chest pass|dribble|serve|warm-up|cool-down|stretching|fitness|stamina|endurance|flexibility|agility|cardiovascular|posture|first aid|injury|sprain|dehydration|officiating|referee|foul|fair play|sportsmanship|biomechanics|follow-through)\b/i,
    rules: [
      'Describe physical skills in strict movement sequence: preparation/stance → execution → follow-through.',
      'Include safety, warm-up, hydration, and fair-play rules where relevant.',
      'Separate theoretical rule knowledge from practical performance cues.',
    ],
  },
  {
    subject: 'Agriculture',
    structure: 'PRACTICE / FACTOR → HOW IT WORKS → EFFECT ON CROP / LIVESTOCK → LOCAL UGANDAN EXAMPLE / BENEFIT',
    keywords:
      /\b(agriculture|agricultural|farming|crop|livestock|mulching|compost|manure|fertilizer|crop rotation|intercropping|weeding|pruning|grafting|seedbed|nursery|irrigation|drip|pest|disease|armyworm|banana|coffee|maize|cassava|beans|poultry|broiler|layer|dairy|cattle|zero grazing|tick|deworming|silage|post-harvest|granary|soil ph|humus|agronomy)\b/i,
    rules: [
      'Tie recommendations to practical Ugandan farming conditions and locally available materials.',
      'Explain the underlying soil, biological, or economic mechanism behind each farm practice.',
    ],
  },
  {
    subject: 'Literature in English',
    structure: 'POINT / CLAIM → TEXTUAL EVIDENCE (accurate references only) → LITERARY ANALYSIS → EFFECT / RELEVANCE',
    keywords:
      /\b(literature|novel|play|drama|poem|poetry|poet|stanza|playwright|protagonist|antagonist|character|characterization|theme|plot|setting|conflict|climax|dialogue|monologue|soliloquy|narrator|point of view|imagery|metaphor|simile|personification|irony|symbolism|foreshadowing|alliteration|assonance|rhyme|rhythm|tone|mood|satire|tragedy|comedy|motif|extract|act|scene|chapter|author|verse)\b/i,
    rules: [
      'Anchor every literary claim in accurate references or scenes from the set text — NEVER invent quotations, page numbers, or events.',
      'Identify the literary device, character trait, or structural choice AND analyse its effect on meaning, tone, or theme.',
      'Avoid merely retelling the plot; interpret WHY the writer presents characters or events that way.',
      'Write a focused conclusion tying the themes back to the question prompt and real-life Ugandan/human relevance.',
    ],
  },
  {
    subject: 'Technology and Design',
    structure: 'DESIGN BRIEF / NEED → CONCEPT & MATERIAL / TOOL SELECTION → TECHNICAL PROCESS / DRAWING & SAFETY → EVALUATION',
    keywords:
      /\b(technology and design|technical drawing|orthographic|isometric|oblique|projection|dimensioning|cad|blueprint|prototype|design process|design brief|fabrication|joinery|woodwork|metalwork|welding|soldering|circuit board|electronics|mechanism|gear|pulley|linkage|timber|plastics|ferrous|non-ferrous|alloy|workshop safety|ppe|tolerance|ergonomics|sustainability|specification|marking out|cutting|finishing|fastener)\b/i,
    rules: [
      'Always connect material, tool, and process choices to the user need, durability, safety, cost, and sustainability.',
      'For drawing/projection tasks, clearly specify views, hidden detail lines, centre lines, scale, units, and accurate dimensioning.',
      'Include workshop safety practices and personal protective equipment (PPE) whenever describing fabrication or tool use.',
      'End design solutions with testing and evaluation criteria showing how well the solution meets the design brief.',
    ],
  },
];

export function detectSubjectsFromText(
  questionText: string,
  hintSubject?: string
): AutoSubjectDetection {
  const combined = `${hintSubject ? hintSubject + ' ' : ''}${questionText}`;
  const lowerHint = (hintSubject || '').toLowerCase();

  const matches: Array<{
    subject: string;
    score: number;
    structure: string;
    rules: string[];
  }> = [];

  for (const spec of SUBJECT_KEYWORDS) {
    const globalRegex = new RegExp(spec.keywords.source, 'gi');
    const hits = combined.match(globalRegex) || [];
    let score = hits.length;
    if (lowerHint && spec.subject.toLowerCase().includes(lowerHint)) score += 3;
    if (lowerHint === 'cre' && spec.subject.includes('CRE')) score += 4;
    if (lowerHint === 'ire' && spec.subject.includes('IRE')) score += 4;
    if (lowerHint === 'pe' && spec.subject === 'Physical Education') score += 4;
    if (lowerHint.includes('literature') && spec.subject === 'Literature in English') score += 5;
    if (
      (lowerHint.includes('technology') && lowerHint.includes('design')) &&
      spec.subject === 'Technology and Design'
    ) {
      score += 5;
    }
    if (score > 0) {
      matches.push({
        subject: spec.subject,
        score,
        structure: spec.structure,
        rules: spec.rules,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  const isMath =
    /\b(math|mathematics|maths|numeracy)\b/i.test(lowerHint) ||
    (matches.length === 0 &&
      /\b(equation|solve for|factorise|factorize|differentiate|integrate|quadratic|fraction|ratio|percentage|matrix|vector|trigonometry|sine|cosine|tangent|logarithm|polygon|circle theorem|mean|median|mode|probability|histogram)\b/i.test(
        questionText
      ));

  const isLanguage =
    !/\bliterature\b/i.test(lowerHint) &&
    /\b(english|luganda|kiswahili|swahili|literacy|language|french|arabic|german|runyakore|luo|ateso|lusoga)\b/i.test(
      lowerHint
    );

  if (matches.length === 0) {
    return {
      detectedSubject: hintSubject || (isMath ? 'Mathematics' : 'General CBC Subject'),
      secondarySubjects: [],
      isMultiSubject: false,
      isMath,
      isLanguage,
      recommendedStructure: isMath
        ? 'CONCEPT → METHOD / FORMULA → STEP-BY-STEP WORKING → VERIFICATION → PRACTICE'
        : 'CONCEPT / REQUIREMENT → EXPLANATION → EVIDENCE / EXAMPLE → OUTCOME',
      keyRules: [
        'Adapt the response format strictly to the subject expectations and command word.',
        'Develop every point clearly instead of dumping short undeveloped phrases.',
      ],
    };
  }

  const primary = matches[0];
  const secondary = matches
    .slice(1)
    .filter((m) => m.score >= 2 && m.score >= primary.score * 0.45)
    .slice(0, 2);

  return {
    detectedSubject: primary.subject,
    secondarySubjects: secondary.map((s) => s.subject),
    isMultiSubject: secondary.length > 0,
    isMath,
    isLanguage,
    recommendedStructure: primary.structure,
    keyRules: primary.rules,
  };
}

/**
 * Generates the comprehensive Subject-Specific Answering & Question Analysis
 * prompt block injected into /api/tutor and /api/answering.
 */
export function buildSubjectIntelligenceDirective(opts: {
  questionText: string;
  selectedSubject: string;
  classLevel: string;
  hasImages: boolean;
  includeWhyGoodAnswer: boolean;
  marks?: number | null;
  verifiedTechniques?: VerifiedTechniqueSnippet[];
}): string {
  const detection = detectSubjectsFromText(opts.questionText, opts.selectedSubject);
  const itemIntelligenceBlock = buildItemIntelligencePromptBlock({
    questionText: opts.questionText,
    selectedSubject: opts.selectedSubject || detection.detectedSubject,
    classLevel: opts.classLevel,
    marks: opts.marks ?? null,
    hasImages: opts.hasImages,
    verifiedTechniques: opts.verifiedTechniques,
  });

  const multiSubjectNote = detection.isMultiSubject
    ? `MULTI-SUBJECT QUESTION DETECTED (${detection.detectedSubject} + ${detection.secondarySubjects.join(', ')}): Handle EACH part using the answering method appropriate to that part's subject!`
    : '';

  const photoProtocol = opts.hasImages
    ? `
ADVANCED EXAMINATION PHOTOGRAPH & MULTI-PAGE RECOGNITION PROTOCOL:
1. Carefully inspect ALL uploaded image(s) (printed OR handwritten text, diagrams, tables, graphs, maps, and scenario passages).
2. First extract and briefly confirm the detected Subject, Item number(s), Scenario/Support Material Summary, Assigned Role/Persona (if any), Marks/word limits allocated, and ALL Tasks/subquestions in their EXACT original numbering — e.g. Item 1, Task (a)(i), (a)(ii), (b), Item 2...
3. Read diagrams, tables, units, labels, and numbers directly from the image — NEVER invent missing words, blurred figures, or unreadable handwriting. If any part is genuinely unreadable, clearly write "[Unreadable — please upload a clearer close-up of this line]" and ask for clarification rather than guessing.
4. Distinguish clearly between:
   - Facts taken directly from the scenario/passage/source/table/diagram
   - Prior subject knowledge applied
   - Synthesis combining scenario evidence with subject knowledge
5. Answer EVERY numbered item, task, and subquestion present in its OWN correct subject-specific academic format, preserving original numbering.`
    : '';

  const whyGoodBlock = opts.includeWhyGoodAnswer
    ? `
OPTIONAL TEACHING BREAKDOWN SECTION (place at the very end using this exact heading):
### WHY THIS IS A GOOD ANSWER
Briefly explain (4–5 concise bullets):
- Which command word / Task requirement was recognized (and Role/Persona or word limit, if given)
- Why this subject-specific structure was selected (noting it is a recommended study approach, not a compulsory NCDC mandate)
- How the points were developed from short ideas into academic explanations
- How scenario evidence, support material, or mark allocation shaped the answer
- What common mistakes a learner should avoid on a similar item (e.g. ignoring the scenario, copying verbatim in summaries, or giving bare bullets)`
    : 'Do NOT include a "WHY THIS IS A GOOD ANSWER" section — stay focused cleanly on the answer.';

  return `
SUBJECT-SPECIFIC ANSWERING INTELLIGENCE (AUTO-APPLIED):
Before writing your answer, silently perform this 10-point internal question analysis:
1. Education level & class (adapt depth/language to ${opts.classLevel}).
2. Subject(s) — auto-detected from question content (likely: ${detection.detectedSubject}${detection.secondarySubjects.length ? `, also ${detection.secondarySubjects.join(', ')}` : ''}). Do NOT rely only on the dropdown if the question is clearly another Ugandan subject!
3. Specific topic.
4. Question command word / Task directive (STATE, IDENTIFY, NAME, LIST, OUTLINE, DESCRIBE, EXPLAIN, DISCUSS, COMPARE, CONTRAST, DISTINGUISH, ANALYSE, EXAMINE, EVALUATE, ASSESS, JUSTIFY, SUGGEST, ILLUSTRATE, ACCOUNT FOR, TO WHAT EXTENT, SUMMARISE, ADVISE).
5. Exact requirement of the command word (including any format such as letter, report, brief, table, calculation, or word limit).
6. Relevant learning outcome/competency (never fabricate official statutory NCDC wording).
7. Uganda CBC **Item / Scenario / Role / Task** check: if formatted as a modern S.1–S.4 CBC Item (Scenario/Support Material + optional Role/Persona + Task), stay strictly in the assigned role, anchor every point directly in the scenario details, and solve the real-world problem — never give a generic textbook essay that ignores the scenario!
8. Whether examples, calculations, evidence, diagrams, or a conclusion are required.
9. Appropriate subject-specific response format.
10. Marks allocated & CBC scoring alignment (if stated — NEVER assume 1 point = 1 mark; calibrate depth & point count to marks; for open CBC scenario items, remember assessment emphasizes holistic integration of concept accuracy, scenario application, and practical communication; label any suggested breakdown clearly as "Suggested").

SPECIAL ENGLISH / SUMMARY CHECK (if the question is a passage, reading analysis, or summary task):
- Follow exact word limits, write in your own words (no verbatim lifting of full sentences), keep points strictly relevant to the task prompt, avoid repetition/examples/opinions in summaries, and match the required tone/format (e.g., advisory brief, formal letter, report).

RECOMMENDED RESPONSE STRUCTURE FOR ${detection.detectedSubject.toUpperCase()}:
${detection.recommendedStructure}
(Recommended academic approach — NOT a rigid compulsory NCDC/UNEB formula; adapt naturally to the question and any marking guide.)
${multiSubjectNote}

SUBJECT RULES:
${detection.keyRules.map((r) => `- ${r}`).join('\n')}

ALSO RECOGNIZE OTHER SUBJECTS AUTOMATICALLY if the user's question/photo belongs to a different subject:
- History: Point → Explanation → Historical evidence/example → Significance.
- Geography: Factor → Explanation → Geographical process → Effect/example.
- CRE: Religious point → Explanation → Biblical support (accurate only) → Contemporary application.
- IRE: Islamic principle → Explanation → Verified Quran/Hadith reference (when certain) → Daily application.
- Biology: Biological feature/process → Explanation → Function → Result.
- Chemistry: Vary by item type (Observation/Inference/Explanation only for qualitative tests; dedicated methods for equations, calculations, investigations, identification & scenarios).
- Physics Theory: Principle → Explanation → Application → Result.
- Physics Calculations: Given → Required → Formula → Substitution → Working → Answer with units.
- Entrepreneurship: Business issue → Explanation → Suggested action → Expected benefit.
- Physical Education: Skill identification → Technique → Sequence → Application → Benefits.
- Agriculture: Practice/factor → How it works → Effect on crop/livestock → Local example/benefit.
- Literature in English: Point/claim → Textual evidence (accurate only) → Literary analysis → Effect/relevance.
- Technology and Design: Design brief/need → Concept & material/tool selection → Technical process/drawing & safety → Evaluation.

POINT DEVELOPMENT & PRESENTATION QUALITY:
- Present answers like an excellent Ugandan school model answer: clear headings, numbered points, **bold point titles**, developed academic explanations, accurate terminology, clean LaTeX math where needed, relevant Ugandan examples, and a focused conclusion ONLY when required (e.g. Discuss, Evaluate, Assess, To what extent).
- NEVER merely list bare phrases like "Unemployment." Always develop each point cleanly (e.g., "**1. Unemployment:** Lack of employment opportunities leaves many people without a regular source of income, making it difficult to meet basic needs such as housing, food, and healthcare.").
- Calibrate LENGTH to the command word & marks: a question asking to "State two…" must get 2 crisp, accurate points — NOT a two-page essay! "Explain/Discuss/Evaluate" earns fully developed paragraphs.
- Keep English clear, accessible, and academically accurate. Avoid repetition and filler.

${itemIntelligenceBlock}
${photoProtocol}
${whyGoodBlock}`;
}
