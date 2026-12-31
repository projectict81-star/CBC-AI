/**
 * SUBJECT ITEM AND ANSWERING INTELLIGENCE ENGINE
 *
 * Understands Uganda CBC / UNEB examination items by SUBJECT, ITEM TYPE,
 * ITEM NUMBER (with strict anti-hallucination verification), ASSESSMENT FORMAT,
 * COMMAND WORD REPHRASING, SCENARIO SUBTYPE, and MARKS ALLOCATION.
 *
 * Compatible with Node.js v22 native TypeScript strip-types:
 * - No TS enums
 * - No parameter properties
 * - Type-only imports where needed
 */

export type ItemVerificationStatus =
  | 'Verified Study Framework'
  | 'Teacher Suggested'
  | 'Format-Dependent (Verify Paper)';

export interface VerifiedTechniqueSnippet {
  subject: string;
  classLevel: string;
  topic: string;
  commandWord: string;
  answeringApproach: string;
  commonMistakes?: string;
  markingGuide?: string;
  sourceDocument?: string;
  sourcePage?: string;
  verificationStatus: string;
  curriculumVersion?: string;
  assessmentFormat?: string;
  itemNumber?: string;
  itemType?: string;
  questionStructure?: string;
  exampleQuestion?: string;
}

export interface ItemKnowledgeEntry {
  id: string;
  subject: string;
  classLevel: string;
  curriculumVersion: string;
  assessmentFormat: string;
  itemNumber: string;
  itemType: string;
  purpose: string;
  questionStructure: string;
  howToRecognize: string;
  approach: string;
  stepByStepProcedure: string[];
  expectedAnswerStructure: string;
  terminology: string[];
  exampleQuestion: string;
  exampleAnswer: string;
  commonMistakes: string[];
  markingConsiderations: string;
  sourceReference: string;
  verificationStatus: ItemVerificationStatus;
  matchKeywords: string;
  avoidGenericFormulaNote?: string;
  priorityWeight?: number;
}

export interface QuestionRephrasingGroup {
  id: string;
  skillTested: string;
  canonicalCommand: string;
  equivalentPhrasings: string[];
  pattern: string;
  answeringMethod: string;
  needsConclusion: boolean;
}

export const QUESTION_REPHRASING_GROUPS: QuestionRephrasingGroup[] = [
  {
    id: 'causal-explanation',
    skillTested: 'Causal Explanation (why or how something happens)',
    canonicalCommand: 'EXPLAIN / ACCOUNT FOR',
    equivalentPhrasings: [
      'explain the reasons for',
      'account for',
      'give an explanation for',
      'discuss the factors responsible for',
      'examine why',
      'why did / why does',
      'state and explain reasons',
    ],
    pattern:
      '\\b(explain\\s+(the\\s+)?reasons?|account\\s+for|give\\s+an\\s+explanation|factors?\\s+responsible|examine\\s+why|explain\\s+why|why\\s+(did|does|is|are|do))\\b',
    answeringMethod:
      'Give distinct points and clearly connect CAUSE -> MECHANISM/HOW -> RESULT for each point instead of listing bare phrases.',
    needsConclusion: false,
  },
  {
    id: 'compare-contrast',
    skillTested: 'Comparative Analysis (similarities and/or differences)',
    canonicalCommand: 'COMPARE / CONTRAST / DISTINGUISH',
    equivalentPhrasings: [
      'compare and contrast',
      'state similarities and differences',
      'distinguish between',
      'differentiate between',
      'how does X differ from Y',
    ],
    pattern:
      '\\b(compare\\s+and\\s+contrast|compare|contrast|distinguish\\s+between|differentiate\\s+between|similarities\\s+and\\s+differences|how\\s+does\\s+.+\\s+differ)\\b',
    answeringMethod:
      'Compare BOTH sides directly on the same basis/criterion (e.g. "While A..., B..."). Never describe A completely and forget to match B.',
    needsConclusion: false,
  },
  {
    id: 'evaluate-judge',
    skillTested: 'Critical Evaluation & Balanced Judgment',
    canonicalCommand: 'EVALUATE / ASSESS / TO WHAT EXTENT / DISCUSS',
    equivalentPhrasings: [
      'evaluate',
      'assess the impact',
      'to what extent',
      'examine the extent',
      'discuss whether',
      'weigh the advantages and disadvantages',
      'give your judgment',
    ],
    pattern:
      '\\b(to\\s+what\\s+extent|evaluate|assess\\s+(the)?|discuss\\s+whether|advantages\\s+and\\s+disadvantages|strengths\\s+and\\s+weaknesses|weigh\\s+the)\\b',
    answeringMethod:
      'Present well-developed points on the main side, balance with counter-points or limitations where relevant, and end with a reasoned conclusion/stand.',
    needsConclusion: true,
  },
  {
    id: 'observe-vs-infer',
    skillTested: 'Separating Sensory Observation from Scientific Inference',
    canonicalCommand: 'STATE OBSERVATION / MAKE AN INFERENCE / EXPLAIN OBSERVATION',
    equivalentPhrasings: [
      'state what is observed',
      'observation and inference',
      'state the observation',
      'what conclusion can be drawn',
      'deduce from the observation',
      'explain your observation',
    ],
    pattern:
      '\\b(observation\\s+(and|vs\\.?|versus)\\s+inference|state\\s+(the\\s+|your\\s+)?observation|what\\s+is\\s+observed|make\\s+an\\s+inference|deduce\\s+from|explain\\s+(the\\s+|your\\s+)?observation)\\b',
    answeringMethod:
      'Keep OBSERVATION (only what is seen, heard, smelled, or felt — no chemical names of unseen gases/ions!), INFERENCE (the chemical/scientific deduction), and EXPLANATION (why the reaction happened, often with a balanced equation) strictly separated.',
    needsConclusion: false,
  },
  {
    id: 'suggest-advise',
    skillTested: 'Problem-Solving & Practical Recommendations',
    canonicalCommand: 'SUGGEST / ADVISE / PROPOSE / RECOMMEND',
    equivalentPhrasings: [
      'suggest measures',
      'advise the community / friend / learner',
      'propose solutions',
      'recommend ways',
      'how can this problem be solved',
      'what Christian/practical response should be given',
    ],
    pattern:
      '\\b(suggest\\s+(?:\\w+\\s+)?(ways?|measures?|solutions?|responses?)|advise|propose\\s+(?:\\w+\\s+)?(solutions?|measures?|ways?)|recommend|how\\s+can\\s+.+\\s+(be\\s+solved|address|overcome|respond)|christian\\s+response)\\b',
    answeringMethod:
      'Anchor every recommendation directly in the scenario problem, explain HOW it works in real life, and link it to the expected positive outcome.',
    needsConclusion: false,
  },
  {
    id: 'recall-identify',
    skillTested: 'Direct Identification & Concise Recall',
    canonicalCommand: 'STATE / NAME / IDENTIFY / LIST',
    equivalentPhrasings: [
      'state two',
      'name the',
      'identify the',
      'list the',
      'mention',
      'give examples of',
    ],
    pattern: '\\b(state\\s+(the|two|three|four|one|\\d+)|name\\s+the|identify\\s+the|list\\s+the|mention\\s+|give\\s+\\d+\\s+examples?)\\b',
    answeringMethod:
      'Provide the exact number of crisp, accurate points requested — do NOT pad a "State two" item with an unnecessary essay.',
    needsConclusion: false,
  },
  {
    id: 'describe-outline',
    skillTested: 'Descriptive / Procedural Account',
    canonicalCommand: 'DESCRIBE / OUTLINE / EXPLAIN THE PROCESS',
    equivalentPhrasings: [
      'describe how',
      'outline the steps',
      'describe the process',
      'trace the development',
      'give an account of',
    ],
    pattern: '\\b(describe\\s+(how|the|what)|outline\\s+(the)?|give\\s+an\\s+account\\s+of|trace\\s+the|explain\\s+the\\s+process)\\b',
    answeringMethod:
      'Give ordered features, stages, or characteristics clearly in sequence with accurate subject terminology.',
    needsConclusion: false,
  },
  {
    id: 'calculate-determine',
    skillTested: 'Quantitative Calculation & Problem Solving',
    canonicalCommand: 'CALCULATE / DETERMINE / FIND / SOLVE',
    equivalentPhrasings: [
      'calculate',
      'determine the value of',
      'find the',
      'work out',
      'compute',
      'solve for',
    ],
    pattern: '\\b(calculate|determine\\s+the\\s+(value|mass|moles?|volume|concentration|speed|force|current|resistance|area)|find\\s+the|work\\s+out|compute|solve\\s+for)\\b',
    answeringMethod:
      'Identify knowns & units -> choose the valid equation/formula -> substitute carefully -> show every working step -> state final answer with correct units.',
    needsConclusion: false,
  },
];

export const ITEM_KNOWLEDGE_BASE: ItemKnowledgeEntry[] = [
  // =========================================================================
  // CHEMISTRY (Distinct item types — DO NOT force all items into Obs/Inf/Exp!)
  // =========================================================================
  {
    id: 'chem-obs-inf-exp',
    subject: 'Chemistry',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Practical / Observation & Qualitative Analysis Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Observation vs Inference vs Explanation',
    purpose:
      'Tests whether a learner can accurately report raw sensory changes during a chemical test, deduce what they mean chemically, and explain the underlying reaction.',
    questionStructure:
      'Describes a chemical test or mixture (e.g. adding acid to a carbonate, heating a solid, testing a gas) and asks for observations, deductions/inferences, and/or explanations.',
    howToRecognize:
      'Look for phrases like "state what is observed", "state your observation and inference", "what is seen", "deduce the identity", or "explain your observation".',
    approach:
      'Separate what your senses directly detect from the chemical identity you conclude and the reaction principle explaining why it occurred. Only include the columns/parts actually asked by the question!',
    stepByStepProcedure: [
      'Observation: Describe ONLY what is directly seen, smelled, heard, or felt (e.g., colour change from X to Y, effervescence, white precipitate, gas relights a glowing splint). Never write the name of an unseen gas or ion as an observation.',
      'Inference / Deduction (only if asked): State the likely chemical substance, ion, or property indicated by that observation (e.g., "acidic gas evolved" or "carbonate ion possibly present").',
      'Explanation (only if asked): Explain scientifically why the observation occurred, naming the reaction type and writing a balanced chemical equation with state symbols where helpful.',
      'Re-check wording: Avoid saying "no reaction" when the proper observation is "no observable change".',
    ],
    expectedAnswerStructure:
      'If asked for all three: **Observation** → **Inference** → **Explanation (with equation if appropriate)**. If asked ONLY for observations, give observations cleanly without mixing in inferences.',
    terminology: [
      'effervescence',
      'precipitate (soluble / insoluble in excess)',
      'turns blue litmus red',
      'turns limewater milky',
      'no observable change',
      'colourless gas',
      'vigorous reaction',
    ],
    exampleQuestion:
      'Dilute hydrochloric acid is added to solid calcium carbonate, and the gas evolved is bubbled through limewater. (a) State the observations made. (b) State the inference. (c) Explain your observations with equations.',
    exampleAnswer:
      '(a) **Observations:** Vigorous effervescence (bubbles of a colourless, odourless gas) occurs, the solid gradually dissolves to form a colourless solution, and the limewater turns milky (forms a white precipitate).\n(b) **Inference:** Carbon dioxide gas is evolved, indicating the presence of carbonate ions ($\\text{CO}_3^{2-}$).\n(c) **Explanation:** The acid reacts with the carbonate to produce soluble calcium chloride, water, and carbon dioxide gas: $\\text{CaCO}_3(s) + 2\\text{HCl}(aq) \\rightarrow \\text{CaCl}_2(aq) + \\text{H}_2\\text{O}(l) + \\text{CO}_2(g)$. Carbon dioxide reacts with calcium hydroxide in limewater to form insoluble white calcium carbonate: $\\text{Ca(OH)}_2(aq) + \\text{CO}_2(g) \\rightarrow \\text{CaCO}_3(s) + \\text{H}_2\\text{O}(l)$.',
    commonMistakes: [
      'Writing "carbon dioxide is produced" as an observation instead of "effervescence of a colourless gas".',
      'Writing "no reaction" instead of "no observable change".',
      'Forcing the Observation → Inference → Explanation structure onto a completely different item (like mole calculations or equation balancing).',
      'Omitting state changes such as initial colour and final colour.',
    ],
    markingConsiderations:
      'Marks typically require precise colour transitions (initial → final), correct separation of observation from inference, and balanced equations when explanations are requested. (General study guidance — verify exact paper rubric.)',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(observation|observed|inference|infer|limewater|effervescence|precipitate|litmus|qualitative|test\\s+for|heating\\s+a\\s+solid|glowing\\s+splint|burning\\s+splint|smell|colour\\s+change|color\\s+change)\\b',
    avoidGenericFormulaNote:
      'IMPORTANT: Only use Observation → Inference → Explanation when the Chemistry item asks for experimental observations/inferences. Do NOT force this 3-part template on pure equations, mole calculations, theory comparisons, or scenario-planning items.',
    priorityWeight: 3,
  },
  {
    id: 'chem-investigation',
    subject: 'Chemistry',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC (Study Framework)',
    assessmentFormat: 'Experimental Investigation & Data Interpretation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Experimental Investigation & Interpretation of Results',
    purpose:
      'Tests scientific inquiry skills: planning a fair test, identifying variables, interpreting experimental results/tables/graphs, and drawing evidence-based conclusions.',
    questionStructure:
      'Presents an experiment plan, apparatus setup, rate/temperature/mass data table, or graph and asks learners to identify variables, describe trends, explain results, suggest improvements, or draw a conclusion.',
    howToRecognize:
      'Look for words like "investigation", "experiment", "variables", "fair test", "apparatus", "rate of reaction", "table of results", "graph", or "conclusion from the results".',
    approach:
      'Anchor every statement in the actual experimental setup and numbers provided. Separate raw trends/data from scientific explanations and practical improvements.',
    stepByStepProcedure: [
      'Identify the aim and variables (independent variable changed, dependent variable measured, controlled variables kept constant).',
      'Read exact values, units, and trends directly from the table or graph (e.g. steepest gradient = fastest rate).',
      'Explain the trend scientifically using collision theory, reactivity, heat transfer, or equilibrium where applicable.',
      'For planning items: specify apparatus, quantities, safety precautions, measurement method, and how to ensure a fair test.',
      'State a concise conclusion directly supported by the data.',
    ],
    expectedAnswerStructure:
      '**Aim / Variables** → **Data Trend / Reading (with units)** → **Scientific Explanation** → **Conclusion / Safety or Improvement** (matching only the sub-tasks asked).',
    terminology: [
      'independent / dependent / controlled variable',
      'fair test',
      'rate of reaction',
      'activation energy',
      'frequency of effective collisions',
      'limiting reactant',
      'anomalous result',
    ],
    exampleQuestion:
      'A student reacts equal masses of magnesium ribbon and magnesium powder separately with identical dilute hydrochloric acid and records gas volume every 10 seconds. State which reaction is faster, explain why, and state two variables kept constant.',
    exampleAnswer:
      '**Faster reaction:** Magnesium powder reacts faster (collects a larger gas volume in a shorter time).\n**Explanation:** Powdered magnesium has a larger surface area exposed to the acid particles, increasing the frequency of effective collisions per unit time.\n**Controlled variables:** (1) Concentration and volume of hydrochloric acid; (2) Temperature of the reaction mixture (and mass of magnesium).',
    commonMistakes: [
      'Stating general textbook facts without quoting the trend or data values in the table/graph.',
      'Confusing surface area with volume or forgetting the word "effective" collisions.',
      'Listing vague safety points like "be careful" instead of "wear safety goggles and handle acid carefully".',
    ],
    markingConsiderations:
      'Credit is usually tied to correct variable identification, exact readings with units, linking particle theory to the observed rate/trend, and realistic lab controls.',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(experiment|investigation|variables?|fair\\s+test|apparatus|rate\\s+of\\s+reaction|graph|table\\s+of\\s+results|procedure|method\\s+to\\s+investigate|design\\s+an\\s+experiment|gas\\s+syringe)\\b',
    priorityWeight: 3,
  },
  {
    id: 'chem-equations',
    subject: 'Chemistry',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary & Upper Secondary (Study Framework)',
    assessmentFormat: 'Chemical Equations, Symbols & Bonding Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Chemical Equations & Balancing',
    purpose:
      'Tests accuracy in writing chemical formulae, word/symbol/ionic equations, balancing atoms and charges, and assigning correct physical state symbols.',
    questionStructure:
      'Asks learners to write a balanced chemical equation, word equation, half-equation, or ionic equation for a reaction.',
    howToRecognize:
      'Look for "write a balanced equation", "ionic equation", "half-equation", "chemical formula", or "include state symbols".',
    approach:
      'Verify each reactant and product formula using valencies/charges BEFORE balancing coefficients. Do NOT force an Observation → Inference format here.',
    stepByStepProcedure: [
      'Write the correct word equation (confirm all reactants and products).',
      'Translate each species into its exact chemical formula using valency or ion charges (never alter subscripts while balancing!).',
      'Balance atoms element by element using coefficients only (start with metals/non-metals, finish with H and O).',
      'Add physical state symbols: (s), (l), (g), (aq) if required or standard for the class level.',
      'For ionic equations: split only soluble strong electrolytes, cancel spectator ions, and verify BOTH atoms and total charge balance.',
    ],
    expectedAnswerStructure:
      '**Word Equation (if helpful)** → **Balanced Symbol / Ionic Equation with state symbols** → **Brief atom/charge check (when teaching)**.',
    terminology: ['reactants', 'products', 'coefficients', 'subscripts', 'state symbols', 'spectator ions', 'valency'],
    exampleQuestion:
      'Write a balanced chemical equation, including state symbols, for the reaction between zinc granules and dilute sulphuric acid.',
    exampleAnswer:
      '$\\text{Zn}(s) + \\text{H}_2\\text{SO}_4(aq) \\rightarrow \\text{ZnSO}_4(aq) + \\text{H}_2(g)$\n*(Check: 1 Zn, 2 H, 1 S, 4 O on both sides.)*',
    commonMistakes: [
      'Changing formula subscripts (e.g. writing H2O2 instead of 2H2O) to balance atoms.',
      'Forgetting diatomic elements ($\\text{H}_2, \\text{O}_2, \\text{N}_2, \\text{Cl}_2$).',
      'Confusing `(l)` (pure liquid like water) with `(aq)` (dissolved in water).',
    ],
    markingConsiderations:
      'One wrong formula or missing coefficient invalidates a balanced equation; check both atom counts and charges on ionic/half equations.',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(balanced\\s+equation|chemical\\s+equation|ionic\\s+equation|word\\s+equation|half[-\\s]?equation|balance\\s+the\\s+equation|state\\s+symbols?|valency|chemical\\s+formula)\\b',
    priorityWeight: 4,
  },
  {
    id: 'chem-calculations',
    subject: 'Chemistry',
    classLevel: 'S2–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary & Upper Secondary (Study Framework)',
    assessmentFormat: 'Quantitative Chemistry / Mole Concept / Titration Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Calculations & Stoichiometry',
    purpose:
      'Tests ability to convert between mass, moles, gas volume, and solution concentration using balanced chemical ratios and accurate units.',
    questionStructure:
      'Provides numerical data (masses, concentrations, volumes, molar masses, percentage purity/yield, or empirical formula percentages) and asks to calculate an unknown quantity.',
    howToRecognize:
      'Look for "calculate", "determine the number of moles", "molarity", "concentration", "titration", "empirical formula", "percentage composition", "gas volume at s.t.p./r.t.p.".',
    approach:
      'Work systematically from the balanced equation and mole ratios. Show EVERY intermediate step and unit cleanly.',
    stepByStepProcedure: [
      'List all given values and convert units cleanly (e.g., $\\text{cm}^3 \\rightarrow \\text{dm}^3$ by dividing by $1000$).',
      'Write the balanced chemical equation to get the exact mole ratio.',
      'Calculate moles of the known substance ($n = \\frac{m}{M_r}$, $n = C \\times V$, or $n = \\frac{V_{\\text{gas}}}{V_m}$).',
      'Apply the stoichiometric mole ratio from the equation to find moles of the unknown substance.',
      'Convert moles into the required final quantity and state the answer with clear units and appropriate rounding.',
    ],
    expectedAnswerStructure:
      '**Given Data & Unit Conversions** → **Balanced Equation & Mole Ratio** → **Moles of Known** → **Moles of Unknown** → **Final Answer with Units**.',
    terminology: ['relative formula mass ($M_r$)', 'molar mass', 'molarity (mol dm$^{-3}$)', 'mole ratio', 'stoichiometry', 'limiting reactant', 'titre'],
    exampleQuestion:
      'Calculate the mass of magnesium oxide formed when 4.8 g of magnesium burns completely in oxygen. ($\\text{Mg} = 24, \\text{O} = 16$)',
    exampleAnswer:
      '**Equation:** $2\\text{Mg}(s) + \\text{O}_2(g) \\rightarrow 2\\text{MgO}(s)$ (ratio $\\text{Mg}:\\text{MgO} = 2:2 = 1:1$)\n**Moles of Mg:** $n(\\text{Mg}) = \\frac{4.8}{24} = 0.2\\text{ mol}$\n**Moles of MgO:** From 1:1 ratio, $n(\\text{MgO}) = 0.2\\text{ mol}$\n**Molar mass of MgO:** $24 + 16 = 40\\text{ g mol}^{-1}$\n**Mass of MgO:** $0.2 \\times 40 = \\mathbf{8.0\\text{ g}}$',
    commonMistakes: [
      'Forgetting to convert $\\text{cm}^3$ to $\\text{dm}^3$ in titration/concentration problems.',
      'Skipping the mole ratio from the balanced equation.',
      'Rounding intermediate values too early or dropping units in the final answer.',
    ],
    markingConsiderations:
      'Follow-through method marks often reward correct working steps and mole-ratio logic; always display units and full intermediate steps.',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(mole|moles|molar|molarity|stoichiometry|titration|empirical\\s+formula|molecular\\s+formula|concentration|percentage\\s+composition|percentage\\s+yield|calculate\\s+the\\s+mass|dm3|cm3)\\b',
    priorityWeight: 4,
  },
  {
    id: 'chem-identification',
    subject: 'Chemistry',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary & Upper Secondary (Study Framework)',
    assessmentFormat: 'Substance, Ion & Gas Identification Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Substance Identification & Confirmatory Tests',
    purpose:
      'Tests ability to distinguish chemicals, gases, cations, anions, or functional groups using specific reagents and positive test results.',
    questionStructure:
      'Provides two unlabelled samples or a sequence of reactions/clues and asks how to identify or distinguish them, or asks to identify unknowns A, B, C.',
    howToRecognize:
      'Look for "identify", "distinguish between two solutions/gases", "confirmatory test", "unlabelled bottles", or lettered substances (A, B, C).',
    approach:
      'Choose a reagent that produces a CLEARLY DIFFERENT observable result for each substance. State both the test AND the expected positive/negative observation.',
    stepByStepProcedure: [
      'Select a diagnostic reagent or physical test suitable for the pair of substances.',
      'State clearly how to perform the test on a sample of EACH substance.',
      'State the exact positive observation for substance A AND the contrasting observation for substance B.',
      'Deduce the identity of each unknown cleanly.',
      'Include a confirmatory test equation if requested.',
    ],
    expectedAnswerStructure:
      '**Reagent / Test Chosen** → **Observation for Substance A** → **Observation for Substance B** → **Conclusion (Identity of A and B)**.',
    terminology: ['confirmatory test', 'reagent', 'aqueous ammonia', 'sodium hydroxide', 'acidified silver nitrate', 'acidified barium nitrate', 'soluble in excess'],
    exampleQuestion:
      'Describe a simple chemical test to distinguish between aqueous sodium chloride and aqueous sodium carbonate.',
    exampleAnswer:
      '**Test:** Add dilute nitric acid (or dilute hydrochloric acid) separately to small portions of each solution and pass any gas produced through limewater.\n**Result for sodium carbonate:** Effervescence occurs and the colourless gas turns limewater milky.\n**Result for sodium chloride:** No observable change occurs.\n**Conclusion:** The solution producing effervescence is sodium carbonate; the other is sodium chloride.',
    commonMistakes: [
      'Giving only the result for one substance and forgetting the contrasting result for the second.',
      'Choosing a reagent that gives the exact same colour/precipitate for both substances.',
      'Forgetting to specify "add in excess" when distinguishing cations with NaOH or NH3.',
    ],
    markingConsiderations:
      'Distinguishing tests usually require: (1) reagent named, (2) distinct observation for A, (3) distinct observation for B.',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(identify\\s+(the\\s+)?(substance|gas|ion|cation|anion|solid|liquid|solution)|distinguish\\s+between\\s+.+(acid|salt|carbonate|chloride|sulphate|sulfate|gas|alkane|alkene|ion)|confirmatory\\s+test|unlabelled|chemical\\s+test)\\b',
    priorityWeight: 3,
  },
  {
    id: 'chem-scenario-application',
    subject: 'Chemistry',
    classLevel: 'S1–S4',
    curriculumVersion: 'Uganda Lower Secondary CBC (Study Framework)',
    assessmentFormat: 'Scenario-Based Application of Chemical Principles',
    itemNumber: 'Varies by paper & school mock (never invent fixed official number)',
    itemType: 'Scenario-Based Problem & Chemical Application',
    purpose:
      'Tests ability to apply chemical knowledge to everyday Ugandan community problems (e.g. hard water, rusting, water pollution, fuels, detergents, alloys, acids/bases in soil, food preservation, industrial siting).',
    questionStructure:
      'Presents a real-life story/problem involving a community, factory, farm, or household, often assigning the student a role (e.g. chemistry learner, health club member, advisor) and asking them to explain the science, address risks, and advise on sustainable solutions.',
    howToRecognize:
      'Contains a narrative scenario with characters/village/industry, local materials or complaints (e.g. soap scum, iron roofs corroding, smoky fuels, chemical waste), and a practical task.',
    approach:
      'Read the scenario carefully to extract EVERY chemical clue. Solve the real-world task using accurate Chemistry concepts — explain the chemical process, benefits/risks, environmental impact, and practical local solutions.',
    stepByStepProcedure: [
      'Identify the chemical issue(s) hidden in the scenario (e.g., temporary vs permanent hardness, corrosion/rusting, neutralization, soap vs detergent, combustion/pollution).',
      'Identify your assigned role/audience and keep tone clear and helpful.',
      'Explain the chemical principle/mechanism behind the problem (with accurate terms/equations only where they genuinely support the explanation).',
      'Propose specific, practical, affordable solutions tailored to the scenario community.',
      'Address safety, health, economic, or environmental impacts and conclude directly answering the task.',
    ],
    expectedAnswerStructure:
      '**1. Chemical Issue Identified from Scenario** → **2. Scientific Explanation (how/why)** → **3. Practical Recommendations (with pros/cons or steps)** → **4. Environmental/Safety Impact & Brief Conclusion**.',
    terminology: ['hard water', 'scum', 'oxidation / rusting', 'neutralization', 'detergent', 'biodegradable', 'incomplete combustion', 'pollution', 'alloy', 'conservation'],
    exampleQuestion:
      'Residents of a trading centre using borehole water complain that soap forms scum and leaves grey stains on clothes, while their metal buckets rust rapidly. As a S.3 Chemistry learner, explain the causes of both problems and advise residents on practical ways to reduce them.',
    exampleAnswer:
      '**1. Cause of soap scum (Hard water):** Borehole water often contains dissolved calcium ($\\text{Ca}^{2+}$) and magnesium ($\\text{Mg}^{2+}$) ions which react with ordinary soap to form insoluble scum instead of lather.\n**2. Cause of rusting:** Iron buckets react with oxygen and water (moisture) to form hydrated iron(III) oxide (rust), which weakens the metal.\n**3. Practical solutions:**\n- *For hard water:* Boil water (if hardness is temporary), use synthetic soapless detergents (which do not form scum), or collect clean rainwater for washing.\n- *For rusting:* Store buckets dry after use, paint or oil exposed metal surfaces, or use galvanized/plastic buckets.\n**4. Conclusion:** Combining water-softening methods with proper metal care saves residents money on soap and extends bucket life.',
    commonMistakes: [
      'Ignoring the scenario context and dumping unrelated textbook notes.',
      'Forcing an "Observation → Inference" lab table onto a community advisory task.',
      'Suggesting unrealistic or expensive industrial solutions for a simple village problem.',
    ],
    markingConsiderations:
      'CBC scenario items emphasize holistic integration of accurate chemical concepts, direct application to scenario clues, practicality, and clear communication.',
    sourceReference: 'Uganda CBC Chemistry study framework (non-statutory study aid)',
    verificationStatus: 'Format-Dependent (Verify Paper)',
    matchKeywords:
      '\\b(scenario|residents|village|community|factory|industry|hard\\s+water|scum|soap|detergent|rust|rusting|corrosion|fuel|charcoal|firewood|soil\\s+ph|plastic\\s+waste|advise|help\\s+the)\\b',
    priorityWeight: 2,
  },

  // =========================================================================
  // BIOLOGY
  // =========================================================================
  {
    id: 'bio-processes',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Biological Processes & Mechanism Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Biological Processes',
    purpose:
      'Tests understanding of how living processes happen step by step in sequence (e.g., photosynthesis, digestion, respiration, mitosis, osmosis, transpiration, blood clotting).',
    questionStructure:
      'Asks to explain or describe how a biological process occurs, often linking inputs, site of occurrence, stages, and final products/outcomes.',
    howToRecognize:
      'Look for "describe how", "explain the process of", "outline the stages", or process names (photosynthesis, digestion, circulation, excretion, germination, meiosis).',
    approach:
      'Present events in strict physiological sequence — never jump back and forth between stages. State where each stage happens, what happens, and what it produces.',
    stepByStepProcedure: [
      'Define the process briefly and state the main organ/cell organelle where it occurs.',
      'Write each stage in exact chronological order using accurate biological terms.',
      'Name key enzymes, pigments, membranes, hormones, or raw materials involved.',
      'State the final products and their significance to the organism.',
    ],
    expectedAnswerStructure:
      '**Brief Definition & Site** → **Ordered Stages (Step 1 → Step 2 → Step 3)** → **Products / Biological Importance**.',
    terminology: ['active site', 'substrate', 'semi-permeable membrane', 'water potential', 'chlorophyll', 'ATP', 'gradient', 'absorption'],
    exampleQuestion:
      'Explain how water moves from soil particles into the root hair cell of a plant.',
    exampleAnswer:
      'Soil water normally has a **higher water potential** (lower solute concentration) than the cell sap inside the root hair vacuole. Water molecules therefore move across the **partially/semi-permeable cell surface membrane** of the root hair cell down the water potential gradient by **osmosis**. As water enters, the cell sap becomes more dilute and turgor pressure increases, enabling water to move onward to neighbouring root cortex cells toward the xylem.',
    commonMistakes: [
      'Confusing osmosis (water only, across a semi-permeable membrane) with diffusion or active transport.',
      'Mixing up the chronological order of stages.',
      'Leaving out the site/organelle or biological outcome.',
    ],
    markingConsiderations:
      'Sequencing, accurate physiological terms (e.g. water potential gradient, semi-permeable membrane), and naming exact products earn credit.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(process\\s+of|photosynthesis|respiration|digestion|osmosis|diffusion|active\\s+transport|mitosis|meiosis|transpiration|blood\\s+clotting|germination|pollination|fertilisation|fertilization|excretion|describe\\s+how)\\b',
    priorityWeight: 3,
  },
  {
    id: 'bio-structure-function',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Structures, Functions & Adaptations Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Structures, Functions & Adaptations',
    purpose:
      'Tests ability to pair an observable or known biological structure directly with how it enables the organism/organ to perform its job or survive in its habitat.',
    questionStructure:
      'Asks how a leaf, villus, alveolus, red blood cell, nephron, heart, flower, or organism is adapted to its function or environment.',
    howToRecognize:
      'Look for "how is X adapted to", "state structural adaptations", "relate structure to function", or "give features that enable".',
    approach:
      'ALWAYS use paired statements: **Structure/Feature → How it helps function/survival**. Listing features alone without explaining their function loses half the meaning!',
    stepByStepProcedure: [
      'State the specific structural feature accurately (e.g. thin wall, numerous microvilli, biconcave shape).',
      'Immediately connect it with "to / so that / which increases..." to explain the functional advantage.',
      'Keep each adaptation point distinct (do not repeat the same idea with different words).',
    ],
    expectedAnswerStructure:
      'Numbered pairs: **1. [Feature]:** [How this structure enables the function / survival outcome].',
    terminology: ['large surface-area-to-volume ratio', 'diffusion distance', 'vascular bundles', 'waxy cuticle', 'biconcave disc', 'valves', 'permeability'],
    exampleQuestion:
      'Explain three adaptations of a leaf for efficient photosynthesis.',
    exampleAnswer:
      '**1. Broad, flat blade (lamina):** Provides a large surface area to absorb maximum sunlight energy for photosynthesis.\n**2. Thin structure:** Shortens the diffusion distance so carbon dioxide quickly reaches mesophyll cells and oxygen diffuses out easily.\n**3. Presence of stomata (mostly on the lower epidermis):** Allow rapid gaseous exchange of carbon dioxide in and oxygen out while reducing excessive water loss.',
    commonMistakes: [
      'Writing only "it is thin" or "it has a large surface area" without explaining WHY that helps.',
      'Using vague phrases like "for survival" or "to work well" instead of naming the mechanism (e.g. shorter diffusion distance).',
    ],
    markingConsiderations:
      'Most rubrics award full credit only when BOTH the structural feature AND its linked functional explanation are accurate.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(adapt|adapted|adaptation|adaptations|structure\\s+and\\s+function|features?\\s+that\\s+enable|suited\\s+to|structural\\s+features?|villus|alveolus|root\\s+hair|leaf|red\\s+blood\\s+cell)\\b',
    priorityWeight: 4,
  },
  {
    id: 'bio-investigation',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Experimental Investigation & Practical Biology Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Experiments & Investigations',
    purpose:
      'Tests scientific inquiry: designing controlled biological experiments, handling controls, recording observations vs interpretations, and identifying sources of error.',
    questionStructure:
      'Describes a practical setup (e.g., starch test, enzyme activity, osmosis in potato strips, phototropism, respiration in seeds) and asks for procedure, control, observations, explanation, or conclusion.',
    howToRecognize:
      'Look for "investigation", "experiment", "control setup", "potato strips", "iodine test", "Benedict’s solution", "biuret", "enzyme", "set-up", or "conclusion".',
    approach:
      'Keep raw **Observations** strictly separate from **Interpretation/Explanation** and **Conclusion**. Always specify the **control** setup when asked to design or verify a test.',
    stepByStepProcedure: [
      'Identify the aim, independent variable, dependent variable, and controlled variables (e.g. temperature, volume, pH, light).',
      'Describe the control setup (identical setup WITHOUT the factor being tested) to prove the result is due to that factor.',
      'Record exact observable results (colour change, length/mass change, bubble count) with initial → final states.',
      'Explain the biological cause of the result (e.g. enzyme denaturation, plasmolysis, starch breakdown).',
      'Draw a clear conclusion tied directly to the aim.',
    ],
    expectedAnswerStructure:
      '**Aim & Control** → **Key Procedure Steps / Variables** → **Observation (raw change)** → **Explanation** → **Conclusion**.',
    terminology: ['control experiment', 'denatured', 'turgid', 'flaccid', 'plasmolysis', 'decolourise', 'water bath', 'reagent', 'optimum temperature'],
    exampleQuestion:
      'In an experiment investigating the effect of temperature on salivary amylase acting on starch, a test tube kept at $70^\\circ\\text{C}$ still turns blue-black with iodine solution after 10 minutes. Explain this result and state what a control tube should contain.',
    exampleAnswer:
      '**Explanation:** At $70^\\circ\\text{C}$, the amylase enzyme was **denatured** (its active site permanently changed shape due to excess heat), so it could no longer bind to or break down starch into maltose. The remaining starch therefore reacted with iodine to produce the blue-black colour.\n**Control setup:** An identical test tube containing starch solution mixed with **boiled/inactivated enzyme or distilled water** at the optimum temperature ($37^\\circ\\text{C}$) to confirm that amylase — and not water or heat alone — breaks down the starch.',
    commonMistakes: [
      'Saying enzymes are "killed" instead of "denatured" (enzymes are not living cells!).',
      'Writing "no starch was present" as an observation instead of "solution remained brown/yellow".',
      'Forgetting to state the purpose of the control setup.',
    ],
    markingConsiderations:
      'Use exact food-test colours (e.g. blue → brick-red precipitate for reducing sugars), say "denatured" for enzymes, and distinguish observations from deductions.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(experiment|investigation|control\\s+(experiment|setup|tube)|food\\s+test|iodine|benedict|biuret|enzyme|potato\\s+strip|visking|potometer|apparatus|design\\s+an\\s+investigation)\\b',
    priorityWeight: 3,
  },
  {
    id: 'bio-data-graphs',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Data, Table & Graph Interpretation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Data & Graph Interpretation',
    purpose:
      'Tests ability to read numerical biological trends accurately, identify peaks/plateaus/inflections, calculate rates or % changes, and explain trends using biological principles.',
    questionStructure:
      'Supplies a graph or table (population growth, heart rate, enzyme rate, light intensity vs photosynthesis, transpiration) with tasks to describe, compare, calculate, and explain.',
    howToRecognize:
      'Look for "graph", "table", "data", "describe the trend", "account for the shape", "between minute X and Y", or "calculate percentage change".',
    approach:
      'Quote exact coordinates/values and units! Separate **Describe** (WHAT the graph shows) from **Explain/Account for** (WHY it has that shape).',
    stepByStepProcedure: [
      'Read both axis labels and units carefully.',
      'Break the trend into distinct phases (e.g. rising phase, peak/optimum, plateau/limiting phase, declining phase).',
      'Quote actual numbers from the data for start, peak, and end points.',
      'Explain each phase biologically (limiting factor, substrate saturation, carrying capacity, denaturation, etc.).',
    ],
    expectedAnswerStructure:
      '**Phase-by-phase Trend (with numbers & units)** → **Biological Explanation per phase** → **Brief Conclusion / Prediction**.',
    terminology: ['limiting factor', 'optimum', 'plateau', 'exponential growth', 'carrying capacity', 'proportional', 'percentage change'],
    exampleQuestion:
      'Describe and explain how the rate of photosynthesis changes as light intensity increases while temperature and carbon dioxide are held constant.',
    exampleAnswer:
      '**1. Rising phase (low to moderate light):** The rate increases proportionally with light intensity because light is the limiting factor supplying energy for the light-dependent reactions.\n**2. Plateau phase (high light):** Beyond the saturation point, the rate levels off and remains constant even as light increases further, because another factor (such as carbon dioxide concentration or temperature) has now become the limiting factor.',
    commonMistakes: [
      'Giving biological explanations when the question only asked to "Describe the graph".',
      'Omitting units or failing to read exact values from the axes.',
      'Writing "the graph went up" instead of naming the variables (e.g., "the rate of photosynthesis increased").',
    ],
    markingConsiderations:
      'Naming both variables, quoting accurate coordinates/units, and splitting the trend into phases are core scoring elements.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(graph|table|data|trend|plot|histogram|bar\\s+chart|line\\s+graph|plateau|optimum|curve|percentage\\s+change|readings)\\b',
    priorityWeight: 3,
  },
  {
    id: 'bio-diagrams',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Biological Diagram & Labelling Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Biological Diagrams',
    purpose:
      'Tests neat, proportional scientific drawing, accurate labelling, magnification calculation, and linking diagram parts to functions.',
    questionStructure:
      'Asks to draw and label a cell, leaf cross-section, flower, nephron, heart, or specimen, OR to identify labelled parts A, B, C on an existing diagram.',
    howToRecognize:
      'Look for "draw and label", "labelled diagram", "identify parts A, B, C", "magnification", or "specimen".',
    approach:
      'Prioritise scientific accuracy over artistic shading. Use clear pencil outlines, horizontal non-crossing label lines, and an accurate title.',
    stepByStepProcedure: [
      'Include a clear underlined title naming the diagram and view (e.g. transverse section / longitudinal section).',
      'Draw large, continuous, single pencil outlines with realistic proportions — NO sketchy lines or artistic shading.',
      'Draw straight ruler label lines touching the exact part cleanly; label lines must NEVER cross or have arrowheads unless showing flow.',
      'Calculate magnification accurately if requested: $\\text{Magnification} = \\frac{\\text{Drawing size}}{\\text{Actual specimen size}}$ (matching units first!).',
    ],
    expectedAnswerStructure:
      '**Title** → **Clean Proportional Outline Diagram** → **Correct Labels (straight non-crossing lines)** → **Magnification (if applicable)**.',
    terminology: ['transverse section (T.S.)', 'longitudinal section (L.S.)', 'magnification', 'anterior / posterior', 'dorsal / ventral', 'scale'],
    exampleQuestion:
      'A drawing of a cell measures 48 mm wide. The actual cell is 0.06 mm wide. Calculate the magnification of the drawing.',
    exampleAnswer:
      '$\\text{Magnification} = \\frac{\\text{Image/Drawing size}}{\\text{Actual size}} = \\frac{48\\text{ mm}}{0.06\\text{ mm}} = \\mathbf{\\times 800}$ (no units for magnification).',
    commonMistakes: [
      'Adding artistic shading or sketching hairy double lines.',
      'Crossing label lines or failing to touch the exact structure.',
      'Writing units like "mm" after magnification or mixing mm with cm/$\\mu$m.',
    ],
    markingConsiderations:
      'Drawings are commonly checked for Title, Size/Proportion, Neatness/Continuous lines, Accuracy of structures, and Label correctness.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(diagram|draw\\s+and\\s+label|label\\s+the|specimen|magnification|transverse\\s+section|longitudinal\\s+section|microscope|identify\\s+parts?\\s+[a-d])\\b',
    priorityWeight: 3,
  },
  {
    id: 'bio-comparisons',
    subject: 'Biology',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Biological Comparison & Differences Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Comparisons & Differences',
    purpose:
      'Tests ability to contrast two biological structures, processes, or groups accurately using matched criteria.',
    questionStructure:
      'Asks to compare, contrast, distinguish, or tabulate differences between two items (e.g., mitosis vs meiosis, arteries vs veins, aerobic vs anaerobic respiration, plant vs animal cells).',
    howToRecognize:
      'Look for "compare", "contrast", "distinguish between", "differences between", or "similarities and differences".',
    approach:
      'Present comparisons side by side on the exact same feature (use a clean two-column table or paired sentences with "while / whereas").',
    stepByStepProcedure: [
      'Select clear comparison criteria (e.g., location, energy yield, wall thickness, end products, presence of valves).',
      'For EACH criterion, explicitly state what applies to A AND what applies to B.',
      'Avoid negative flips like "has X" vs "does not have X" if a richer positive difference exists (though valid when accurate, e.g. cell wall present vs absent).',
    ],
    expectedAnswerStructure:
      'A clean **2-column comparison table** (matching row-by-row on the same feature) OR paired comparative bullets using **whereas / while**.',
    terminology: ['whereas', 'while', 'in contrast', 'similarly', 'both', 'criterion'],
    exampleQuestion:
      'Distinguish between aerobic and anaerobic respiration in humans (3 points).',
    exampleAnswer:
      '| Feature | Aerobic Respiration | Anaerobic Respiration |\n|---|---|---|\n| Oxygen | Requires oxygen | Occurs without oxygen |\n| Energy yield | Releases a large amount of ATP | Releases a small amount of ATP |\n| End products | Carbon dioxide and water | Lactic acid (in human muscles) |',
    commonMistakes: [
      'Mismatching points (talking about oxygen for A and location for B on the same row).',
      'Giving only similarities when asked to distinguish/contrast, or forgetting similarities when asked to compare.',
    ],
    markingConsiderations:
      'Each valid paired contrast on a matching biological basis earns credit; unpaired half-points usually lose credit.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(compare|contrast|distinguish|differentiate|differences?\\s+between|similarities\\s+and\\s+differences)\\b',
    priorityWeight: 3,
  },
  {
    id: 'bio-scenario-application',
    subject: 'Biology',
    classLevel: 'S1–S4',
    curriculumVersion: 'Uganda Lower Secondary CBC (Study Framework)',
    assessmentFormat: 'Scenario-Based Biological Application Item',
    itemNumber: 'Varies by paper & school mock (never invent fixed official number)',
    itemType: 'Scenario-Based Application',
    purpose:
      'Tests ability to apply biological principles (disease control, nutrition, ecology, reproduction, genetics, agriculture, sanitation) to solve a realistic Ugandan problem.',
    questionStructure:
      'Gives a narrative about a family, farm, school, or wetland facing a biological issue (e.g. malaria outbreak, poor crop yields, teenage pregnancy, malnutrition, wetland encroachment) and asks for explanations and practical recommendations.',
    howToRecognize:
      'Contains a community/farm/health story plus a practical task such as "advise the community", "explain what caused the problem", or "propose ways to prevent/restore".',
    approach:
      'Link every explanation and recommendation directly back to the biological clues in the scenario. Never give generic textbook lists disconnected from the problem.',
    stepByStepProcedure: [
      'Identify the biological concepts/systems involved in the scenario (e.g., pathogen & vector, trophic levels, balanced diet, eutrophication).',
      'Explain the biological cause of the problem described in the scenario using accurate terminology.',
      'Propose practical, evidence-based solutions tailored to the scenario people/environment.',
      'Explain HOW each solution works biologically (e.g., draining stagnant water destroys mosquito breeding sites).',
      'Conclude with the expected health, ecological, or livelihood benefit.',
    ],
    expectedAnswerStructure:
      '**1. Scenario Issue Identified** → **2. Biological Cause / Mechanism** → **3. Practical Solutions (with how each works)** → **4. Positive Outcome / Conclusion**.',
    terminology: ['vector', 'pathogen', 'immunity', 'deficiency', 'eutrophication', 'biodiversity', 'sustainable', 'conservation', 'hygiene'],
    exampleQuestion:
      'In a village near a swampy area, many children suffer from frequent fever, chills, and anaemia during the rainy season, and stagnant pools surround homes. Explain the biological cause and advise the village on three effective control measures.',
    exampleAnswer:
      '**1. Biological Cause:** The symptoms point to **malaria**, caused by the *Plasmodium* parasite transmitted by infected female *Anopheles* mosquitoes. Stagnant rainwater pools provide ideal breeding sites for mosquito larvae.\n**2. Practical Control Measures:**\n- *Drain or cover stagnant water pools:* Destroys breeding habitats, breaking the mosquito life cycle.\n- *Sleep under insecticide-treated mosquito nets (ITNs):* Prevents mosquito bites at night when feeding occurs.\n- *Clear tall grass/bushes around homes:* Reduces daytime resting sites for adult mosquitoes near dwellings.\n**3. Outcome:** These measures interrupt transmission and significantly lower childhood illness and anaemia in the village.',
    commonMistakes: [
      'Saying mosquitoes "cause" malaria instead of *Plasmodium* parasites (mosquitoes are the *vector*).',
      'Listing advice without explaining the biological reason why it works.',
      'Ignoring clues specifically mentioned in the scenario.',
    ],
    markingConsiderations:
      'CBC scenario items value accurate biology tied directly to scenario facts, realistic local solutions, and clear cause-to-effect explanations.',
    sourceReference: 'Uganda CBC Biology study framework (non-statutory study aid)',
    verificationStatus: 'Format-Dependent (Verify Paper)',
    matchKeywords:
      '\\b(scenario|village|community|outbreak|malaria|wetland|swamp|crop|family|malnutrition|kwashiorkor|advise|prevent|sanitation|teenage|school\\s+garden)\\b',
    priorityWeight: 2,
  },

  // =========================================================================
  // CHRISTIAN RELIGIOUS EDUCATION (CRE) — Preserving & Deepening Strength
  // =========================================================================
  {
    id: 'cre-scenario-response',
    subject: 'Christian Religious Education (CRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Religious & Moral Scenario Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Christian Responses to a Scenario',
    purpose:
      'Tests ability to diagnose a real-life moral, family, peer-pressure, leadership, or community conflict and respond with grounded Christian teachings, values, scripture (only when certain), and practical action.',
    questionStructure:
      'Describes a situation (e.g., peer pressure to cheat/drink/bully, family disagreement, corruption, forgiveness challenge, misuse of social media) and asks how a Christian should respond, what biblical teaching applies, or what advice to give.',
    howToRecognize:
      'Contains a personal, school, family, or community dilemma asking "how should a Christian respond", "advise X", "what moral values", or "apply Christian teachings".',
    approach:
      'Follow the **9-Step CRE Scenario Procedure**: read the situation → spot the moral/religious issue → identify key Christian values → connect accurate biblical teachings (never fabricate verses!) → explain Christian actions → justify with teachings → show practical Ugandan application → mention consequences of bad choices (when relevant) → finish with a clear positive outcome/conclusion.',
    stepByStepProcedure: [
      '1. Understand the situation/dilemma clearly.',
      '2. Identify the specific moral or religious issue (e.g., honesty, peer pressure, forgiveness, stewardship, respect).',
      '3. Identify the Christian teachings/values relevant to that issue (e.g., love, humility, self-control, truthfulness, justice).',
      '4. Connect to accurate biblical teachings or examples (e.g. Jesus’ teachings on forgiveness, love of neighbour, honesty) — NEVER invent book, chapter, or verse numbers!',
      '5. Explain concrete, compassionate Christian responses/actions the person should take.',
      '6. Justify why those responses align with Christian faith and scripture.',
      '7. Apply practically to daily Ugandan school, family, church, or community life.',
      '8. Briefly note consequences of the wrong choice if relevant to the dilemma.',
      '9. Conclude with the positive spiritual/social outcome.',
    ],
    expectedAnswerStructure:
      '**Moral Issue in Scenario** → **Developed Christian Responses (Action → Christian Principle/Teaching → Accurate Biblical Support → Practical Benefit)** → **Focused Conclusion**.',
    terminology: [
      'stewardship',
      'forgiveness & reconciliation',
      'self-control',
      'agape (selfless love)',
      'moral integrity',
      'peace-making',
      'sanctity of life',
      'fellowship',
      'conscience',
    ],
    exampleQuestion:
      'Your close friend at school pressures you to copy answers during an examination and threatens to end your friendship if you refuse. Using Christian teachings, advise your friend and explain how you would respond.',
    exampleAnswer:
      '**Issue Identified:** This scenario involves **peer pressure, dishonesty (cheating), and integrity** in friendship.\n**1. Firmly refuse to participate in cheating:** As a Christian, I would calmly decline to copy or share answers because truthfulness and honesty honour God and respect the fair rules of society. *(Biblical principle: the Ten Commandments teach against bearing false witness/dishonesty, and Scripture emphasizes living truthfully.)*\n**2. Speak kindly and advise my friend honestly:** Instead of shaming or quarrelling with my friend, I would remind them that genuine friendship encourages good conduct and that cheating damages one’s integrity, conscience, and future skills.\n**3. Offer positive support:** I would suggest revising together honestly before future exams and praying for wisdom and confidence.\n**4. Conclusion:** Even if my friend is upset temporarily, choosing honesty safeguards my Christian witness, self-respect, and long-term academic trust.',
    commonMistakes: [
      'Inventing or guessing fake Bible verse numbers or distorted quotes.',
      'Giving generic preaching without addressing the exact characters/problem in the scenario.',
      'Writing vague one-liners like "pray" or "go to church" without explaining concrete moral action.',
    ],
    markingConsiderations:
      'Examiners value direct engagement with the scenario, clear Christian reasoning/values, accurate (non-fabricated) biblical linkage, and practical real-life application.',
    sourceReference: 'Uganda CBC CRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(peer\\s+pressure|christian\\s+response|respond\\s+as\\s+a\\s+christian|how\\s+should\\s+a\\s+christian|moral\\s+dilemma|conflict|cheat|cheating|forgive|forgiveness|bullying|alcohol|drugs|friend|family\\s+dispute|advise|scenario)\\b',
    priorityWeight: 4,
  },
  {
    id: 'cre-biblical-teachings',
    subject: 'Christian Religious Education (CRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Biblical Teachings & Meaning Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Biblical Teachings & Meaning',
    purpose:
      'Tests accurate knowledge and interpretation of biblical passages, covenants, commandments, prophets, and core Christian doctrines.',
    questionStructure:
      'Asks learners to state, explain, or interpret what the Bible teaches about a theme (e.g., creation, work, wealth, leadership, covenant, marriage, justice, worship, Holy Spirit).',
    howToRecognize:
      'Look for "what does the Bible teach about", "explain the Christian teaching on", "meaning of the covenant/commandment", or a named passage/book.',
    approach:
      'State each biblical teaching accurately, explain its theological/moral meaning clearly, link to accurate scripture references ONLY when certain (never guess verse numbers!), and connect briefly to Christian life today if requested.',
    stepByStepProcedure: [
      'State the core Christian/biblical teaching clearly in a bold point heading.',
      'Explain its meaning accurately in clear academic English.',
      'Give accurate biblical context/example (e.g. Old vs New Testament teaching) without inventing chapter/verse numbers.',
      'Add contemporary relevance ONLY if asked (or briefly as a supporting line when appropriate to the command word).',
    ],
    expectedAnswerStructure:
      '**1. [Teaching Heading]:** Clear explanation of meaning → Accurate biblical example/context → Practical relevance (if requested).',
    terminology: ['covenant', 'stewardship', 'righteousness', 'grace', 'salvation', 'obedience', 'sacred', 'compassion', 'repentance'],
    exampleQuestion:
      'Explain three Christian teachings about human work.',
    exampleAnswer:
      '**1. Work is God-given and dignified:** In the Creation accounts in Genesis, God worked and entrusted human beings to care for and cultivate the earth. Therefore, honest work is a noble service to God rather than a curse.\n**2. Work should serve others and meet needs:** Christian teaching emphasizes diligence and earning honestly so one can support family and share with the needy rather than depending unfairly on others.\n**3. Work must be balanced with rest and worship:** The principle of the Sabbath teaches Christians to rest after labour, protect health, and dedicate time to God and family fellowship.',
    commonMistakes: [
      'Fabricating chapter and verse citations when unsure.',
      'Retelling a long Bible story without stating the actual *teaching* or lesson derived from it.',
    ],
    markingConsiderations:
      'Clarity of doctrinal/moral teachings, accuracy of biblical references, and distinguishing Old/New Testament emphasis where relevant.',
    sourceReference: 'Uganda CBC CRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(bible\\s+teach|biblical\\s+teaching|christian\\s+teaching|commandment|covenant|creation|genesis|exodus|psalms|proverbs|old\\s+testament|new\\s+testament|what\\s+does\\s+the\\s+bible)\\b',
    priorityWeight: 3,
  },
  {
    id: 'cre-life-jesus',
    subject: 'Christian Religious Education (CRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Gospel / Life & Teachings of Jesus Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Life & Teachings of Jesus',
    purpose:
      'Tests understanding of Jesus’ ministry, parables, miracles, Sermon on the Mount, crucifixion/resurrection, and what they reveal about Christian discipleship.',
    questionStructure:
      'Focuses on a specific parable (Good Samaritan, Prodigal Son, Sower), miracle, event in Jesus’ life, or core teaching (Beatitudes, love of enemies, humility, servant leadership).',
    howToRecognize:
      'Mentions Jesus, Christ, Gospel, parable, miracle, Beatitudes, Sermon on the Mount, disciples, crucifixion, resurrection, or Holy Spirit.',
    approach:
      'Briefly recall the accurate Gospel lesson (without over-retelling the story!), unpack the spiritual & ethical meaning, and apply it to Christian character/community today.',
    stepByStepProcedure: [
      'Identify the specific teaching, parable, or event accurately.',
      'Explain the central message Jesus taught about God, love, forgiveness, faith, or humility.',
      'Connect to how Jesus lived out the teaching through His own actions.',
      'Show concrete ways Christians apply that lesson in Uganda today.',
    ],
    expectedAnswerStructure:
      '**Point / Lesson from Jesus** → **Meaning in Gospel Context** → **Modern Christian Application**.',
    terminology: ['parable', 'miracle', 'servant leadership', 'Kingdom of God', 'compassion', 'reconciliation', 'disciple', 'humility', 'Beatitudes'],
    exampleQuestion:
      'What lessons do Christians learn from the parable of the Good Samaritan?',
    exampleAnswer:
      '**1. Neighbourly love crosses boundaries:** Help should be offered to anyone in genuine need regardless of tribe, religion, status, or past rivalry.\n**2. True faith requires practical action:** Compassion is shown through real sacrifice of time, care, and resources — not just words or religious titles.\n**3. Respect for human dignity:** Every person holds value in God’s sight and deserves mercy and protection when suffering.',
    commonMistakes: [
      'Narrating the entire parable from start to finish without extracting the actual lessons.',
      'Confusing details between different parables or inventing fake verse references.',
    ],
    markingConsiderations:
      'Marks reward lessons accurately extracted from the Gospel event/parable and linked to authentic Christian practice.',
    sourceReference: 'Uganda CBC CRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(jesus|christ|gospel|parable|miracle|good\\s+samaritan|prodigal|beatitudes|sermon\\s+on\\s+the\\s+mount|disciples?|resurrection|crucifixion|holy\\s+spirit|baptism|last\\s+supper)\\b',
    priorityWeight: 3,
  },
  {
    id: 'cre-moral-evaluation',
    subject: 'Christian Religious Education (CRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Moral, Ethical & Social Evaluation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Moral & Ethical Evaluation / Modern Challenges',
    purpose:
      'Tests ability to evaluate modern social challenges (corruption, technology/social media, wealth, gender equality, marriage, leadership, environment) through balanced Christian ethics.',
    questionStructure:
      'Asks to "evaluate", "discuss", "assess", or "explain the Christian stand" on a modern ethical issue, leadership duty, or community challenge.',
    howToRecognize:
      'Look for "evaluate", "discuss", "modern society", "today", "corruption", "social media", "wealth", "marriage", "poverty", "church responsibilities", or "leadership".',
    approach:
      'Analyse the issue fairly (why it arises or both positive/negative uses where relevant), apply Christian principles accurately, suggest constructive Christian action, and end with a reasoned conclusion.',
    stepByStepProcedure: [
      'State the ethical issue clearly in its Ugandan context.',
      'Explain Christian moral principles supporting the right attitude/action (with honest, accurate biblical basis).',
      'Acknowledge real challenges, abuses, or counter-arguments fairly when evaluating ("Discuss / To what extent").',
      'Suggest practical actions individuals, families, churches, and leaders can take.',
      'Write a balanced conclusion.',
    ],
    expectedAnswerStructure:
      '**Clear Intro** → **Developed Christian Evaluation Points (Principle → Analysis → Practical Example)** → **Balanced Counter/Challenge Note (if Discuss/Evaluate)** → **Conclusion**.',
    terminology: ['social justice', 'integrity', 'stewardship', 'dignity', 'accountability', 'corruption', 'solidarity', 'moral responsibility'],
    exampleQuestion:
      'Evaluate how Christians in Uganda should respond to the misuse of social media among young people.',
    exampleAnswer:
      '**1. Promote truthfulness and guard against gossip:** Christian ethics condemn falsehood and slander; youth should verify information before sharing it and avoid cyberbullying.\n**2. Practice self-control and modesty:** Social media can be positive for learning, evangelism, and business, yet excessive use or harmful content wastes time and undermines moral values.\n**3. Use platforms positively for community good:** Churches, parents, and Christian youth can share uplifting content, academic help, and charity initiatives.\n**Conclusion:** Social media itself is a useful tool — Christians should neither abuse it nor reject it completely, but guide its use with wisdom, honesty, and love.',
    commonMistakes: [
      'Giving a one-sided rant when asked to "Evaluate" or "Discuss" a modern tool like technology or wealth.',
      'Forgetting Christian principles altogether and giving only secular advice.',
    ],
    markingConsiderations:
      'Balance, clear Christian ethical grounding, practical modern relevance, and a reasoned conclusion distinguish strong answers.',
    sourceReference: 'Uganda CBC CRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(modern|social\\s+challenge|social\\s+media|corruption|poverty|gender|wealth|marriage|family\\s+values|church\\s+practice|leadership|stewardship|evaluate|moral|ethical|environment|justice)\\b',
    priorityWeight: 2,
  },
  {
    id: 'cre-comparisons',
    subject: 'Christian Religious Education (CRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda Lower Secondary CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Religious Comparison Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Religious Comparisons',
    purpose:
      'Tests respectful, accurate comparison between Christian teachings/practices and African Traditional Religion (ATR), other faiths, or Old vs New Testament perspectives.',
    questionStructure:
      'Asks to compare, contrast, or state similarities and differences between two religious views, practices, or teachings.',
    howToRecognize:
      'Look for "compare Christianity and African Traditional", "similarities and differences", "Old Testament vs New Testament", or "contrast".',
    approach:
      'Be objective, accurate, and respectful of all traditions. Pair both traditions directly on the exact same aspect (e.g., view of God, worship, forgiveness, marriage, leadership).',
    stepByStepProcedure: [
      'Identify the exact aspect being compared (e.g., prayer, concept of God, moral authority, ritual).',
      'Explain similarity/difference clearly for BOTH sides in every point.',
      'Maintain respectful academic language — never belittle traditional or other religious practices.',
    ],
    expectedAnswerStructure:
      '**Similarities** (if asked) + **Differences** (paired side-by-side table or "Whereas in Christianity..., in ATR...").',
    terminology: ['Supreme Being', 'ancestors', 'mediator', 'sacred', 'covenant', 'moral code', 'ritual', 'fellowship'],
    exampleQuestion:
      'State two differences between Christian and African Traditional understanding of forgiveness.',
    exampleAnswer:
      '**1. Source of reconciliation:** In Christianity, forgiveness is grounded in God’s grace through Jesus Christ and extended unconditionally even to enemies; in many ATR contexts, reconciliation commonly emphasizes community harmony restored through elders, rituals, or compensation.\n**2. Scope of duty:** Christianity emphasizes forgiving repeatedly (even seventy-seven times) as a personal moral command, whereas traditional justice often required public restitution before full restoration.',
    commonMistakes: [
      'Describing Christianity and ATR in separate unrelated paragraphs without matching criteria.',
      'Using disrespectful or inaccurate generalizations about traditional beliefs.',
    ],
    markingConsiderations:
      'Balanced, accurate, paired comparisons with respectful wording earn full credit.',
    sourceReference: 'Uganda CBC CRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(compare|contrast|similarities|differences|african\\s+traditional|atr|islam|other\\s+religions|old\\s+and\\s+new\\s+testament)\\b',
    priorityWeight: 3,
  },

  // =========================================================================
  // HISTORY & POLITICAL EDUCATION — Preserving Existing High Quality
  // =========================================================================
  {
    id: 'hist-causes',
    subject: 'History & Political Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Historical Causation Essay / Structured Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Causes & Factors Responsible',
    purpose:
      'Tests ability to identify and explain WHY a historical event, migration, resistance, agreement, or political change occurred using evidence.',
    questionStructure:
      'Uses prompts like "Explain the causes of", "Account for", "Why did...", "Examine the factors responsible for".',
    howToRecognize:
      'Look for "causes", "reasons", "account for", "factors responsible", "why did", or "what led to".',
    approach:
      'Keep causes strictly separate from effects! Use bold point headings, explain the mechanism (HOW it created tension or motivation), and anchor in accurate historical names, places, treaties, or dates.',
    stepByStepProcedure: [
      'Brief opening line identifying the event, period, and context (only 1–2 sentences).',
      'Write numbered paragraphs starting with **bold distinct causes**.',
      'Explain HOW or WHY each factor led to the event — never merely repeat the heading.',
      'Insert accurate historical evidence (leaders, treaties, kingdoms, dates — NEVER invent facts!).',
      'Separate long-term underlying causes from short-term triggers where helpful.',
    ],
    expectedAnswerStructure:
      '**Point → Explanation (how/why) → Accurate Historical Evidence/Example → Link to the Event**.',
    terminology: ['economic motives', 'political rivalry', 'strategic interest', 'treaty / agreement', 'resistance', 'collaboration', 'catalysed', 'long-term cause'],
    exampleQuestion:
      'Explain two factors that led to the rise of the Buganda Kingdom in the pre-colonial period.',
    exampleAnswer:
      '**1. Strong centralised leadership:** Buganda developed an efficient administrative system headed by the Kabaka, assisted by appointed chiefs (Bakungu and Batongole) rather than relying solely on hereditary clan heads. This reduced internal power struggles, enabled quick mobilisation for defence, and maintained stability across expanding territories.\n**2. Strategic location and trade:** Located along the northern shores of Lake Victoria with fertile soils supporting reliable banana (matooke) cultivation, Buganda enjoyed food security and population growth. It later expanded wealth and military strength by controlling trade routes and acquiring goods such as cloth and firearms through coastal Arab and Swahili traders.',
    commonMistakes: [
      'Mixing *effects/results* into a question that asked strictly for *causes*.',
      'Listing bare words like "Trade" or "Strong army" with zero explanation.',
      'Inventing wrong dates, treaty names, or rulers.',
    ],
    markingConsiderations:
      'Historical accuracy, causal linkage (explaining HOW the factor caused the event), and developed evidence carry strong weight.',
    sourceReference: 'Uganda CBC History & Political Education study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(causes?|reasons?|account\\s+for|factors?\\s+(responsible|that\\s+led)|why\\s+did|what\\s+led\\s+to|origins?\\s+of|rise\\s+of)\\b',
    priorityWeight: 3,
  },
  {
    id: 'hist-effects',
    subject: 'History & Political Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Historical Effects / Consequences Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Effects, Impacts & Consequences',
    purpose:
      'Tests ability to trace the political, economic, and social results of a historical event, treaty, war, migration, or policy.',
    questionStructure:
      'Asks for effects, impacts, results, outcomes, or consequences (positive and/or negative).',
    howToRecognize:
      'Look for "effects", "impact", "consequences", "results", "outcomes", or "how did X affect Y".',
    approach:
      'Group logically (e.g., political, economic, social) and clearly show BOTH the event change AND its consequence on people or states. Separate positive and negative impacts if the command asks broadly.',
    stepByStepProcedure: [
      'Open with a crisp focus on the event whose consequences are analysed.',
      'Develop distinct political, social, and economic effects with **bold headings**.',
      'Show clear before-to-after change supported by accurate historical examples.',
      'Include a short concluding summary if impacts were mixed (positive vs negative).',
    ],
    expectedAnswerStructure:
      '**Impact Point → How it Changed Society/Politics/Economy → Historical Evidence → Result/Significance**.',
    terminology: ['consequently', 'displacement', 'assimilation', 'infrastructure', 'sovereignty', 'taxation', 'social disruption', 'legacy'],
    exampleQuestion:
      'Explain two effects of the 1900 Buganda Agreement on Buganda and Uganda.',
    exampleAnswer:
      '**1. Introduction of the Mailo land tenure system:** The agreement divided land between the British Crown and chiefs/royalty, creating private land ownership (Mailo land). This transformed traditional clan land relations and turned ordinary peasants into rent-paying tenants (*kibanja* holders), laying roots for long-term land disputes.\n**2. Loss of sovereign power of the Kabaka:** Although the Kabaka remained recognised as a native ruler, real authority was subordinated to British colonial supervision, and laws required colonial approval, marking the formal consolidation of British indirect rule.',
    commonMistakes: [
      'Writing causes/background reasons instead of actual results.',
      'Failing to distinguish positive from negative effects when evaluating overall impact.',
    ],
    markingConsiderations:
      'Clearly demonstrating post-event change across political, economic, and social dimensions earns stronger marks.',
    sourceReference: 'Uganda CBC History & Political Education study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(effects?|impacts?|consequences?|results?|outcomes?|how\\s+did\\s+.+\\s+affect)\\b',
    priorityWeight: 3,
  },
  {
    id: 'hist-evaluation',
    subject: 'History & Political Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Historical Discussion, Significance & Evaluation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Discussion, Significance & Evaluation',
    purpose:
      'Tests higher-order historical judgment: weighing contributions, achievements, failures, significance, or "to what extent" arguments.',
    questionStructure:
      'Prompts with "Discuss", "Evaluate", "Assess the significance", "Examine the contributions", or "To what extent".',
    howToRecognize:
      'Look for "discuss", "evaluate", "assess", "to what extent", "significance", "contributions", or "achievements and failures".',
    approach:
      'Present well-evidenced points supporting the main side, add balance (limitations, counter-factors, or other contributing forces) for "To what extent / Evaluate / Discuss", and ALWAYS finish with a clear reasoned conclusion.',
    stepByStepProcedure: [
      'Define the focus and state your initial stand/framing concisely (1–2 sentences).',
      'Develop 3+ strong points supporting the main argument/contributions with evidence.',
      'Introduce the balancing side ("However / On the other hand...") explaining limitations or other factors.',
      'End with a decisive, evidence-based conclusion directly answering the question.',
    ],
    expectedAnswerStructure:
      '**Brief Framing** → **Main Argument Points (with evidence)** → **Balancing / Counter-Points** → **Clear Reasoned Conclusion**.',
    terminology: ['however', 'on the other hand', 'to a greater extent', 'turning point', 'legacy', 'contribution', 'limitation', 'significance'],
    exampleQuestion:
      'To what extent was economic interest the main reason for European colonisation of East Africa?',
    exampleAnswer:
      '**Main Side (Economic factors):** To a large extent, economic interests drove colonisation because industrialised Europe sought raw materials (cotton, coffee, minerals), new markets for manufactured goods, and investment opportunities following the Industrial Revolution.\n**However (Other factors):** Political rivalries and prestige (the Scramble triggered by events such as the Berlin Conference of 1884–1885), strategic routes such as securing the Nile headwaters and Suez Canal trade link, and humanitarian/missionary campaigns against the slave trade also played major roles.\n**Conclusion:** Overall, while political, strategic, and humanitarian motives accelerated colonisation, economic ambition remained the strongest underlying driver.',
    commonMistakes: [
      'Giving a one-sided essay for a "To what extent" or "Evaluate" prompt.',
      'Omitting a conclusion or introducing brand-new unsupported arguments in the conclusion.',
    ],
    markingConsiderations:
      'Balance, accurate evidence, weighing importance, and a consistent conclusion determine top-band evaluation marks.',
    sourceReference: 'Uganda CBC History & Political Education study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(discuss|evaluate|assess|to\\s+what\\s+extent|significance|contributions?|achievements?|failures?|role\\s+of)\\b',
    priorityWeight: 2,
  },
  {
    id: 'hist-comparisons',
    subject: 'History & Political Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Historical Comparison Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Similarities & Differences',
    purpose:
      'Tests ability to compare two kingdoms, leaders, treaties, independence movements, or political systems systematically.',
    questionStructure:
      'Asks for similarities and/or differences between two historical societies, events, policies, or institutions.',
    howToRecognize:
      'Look for "compare", "contrast", "similarities", "differences", "distinguish between", or "indirect rule vs direct rule".',
    approach:
      'Match every similarity or difference cleanly across BOTH historical subjects using clear comparative connectives ("Both...", "Whereas...").',
    stepByStepProcedure: [
      'Choose clear historical bases (administration, army, trade, land, colonial response).',
      'Compare BOTH sides in each row or bullet.',
      'Include accurate historical examples for both.',
    ],
    expectedAnswerStructure:
      '**Matched Table or Paired Bullets** comparing Subject A and Subject B on the same criterion.',
    terminology: ['both', 'similarly', 'whereas', 'in contrast', 'unlike', 'centralised', 'decentralised'],
    exampleQuestion:
      'Compare the political organisation of Buganda Kingdom and the Karamojong (segmentary/decentralised) society in pre-colonial Uganda (2 points).',
    exampleAnswer:
      '**1. Source of authority (Difference):** Buganda had a centralised hierarchy headed by an all-powerful Kabaka and appointed chiefs, **whereas** the Karamojong were decentralised and governed through councils of elders and age-set systems without a king.\n**2. Maintenance of order (Similarity):** **Both** societies relied on recognised customary rules, elders/chiefs, and social norms to settle disputes and defend their communities.',
    commonMistakes: [
      'Writing two disconnected mini-essays instead of directly comparing on matching points.',
    ],
    markingConsiderations:
      'Paired, accurate points directly contrasting or uniting both societies earn credit.',
    sourceReference: 'Uganda CBC History & Political Education study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(compare|contrast|similarities|differences|distinguish|indirect\\s+rule.+direct\\s+rule)\\b',
    priorityWeight: 3,
  },
  {
    id: 'hist-scenario',
    subject: 'History & Political Education',
    classLevel: 'S1–S4',
    curriculumVersion: 'Uganda Lower Secondary CBC (Study Framework)',
    assessmentFormat: 'Historical Source / Civic Scenario Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Scenario & Civic/Political Interpretation',
    purpose:
      'Tests ability to apply historical lessons, constitutional rights, governance principles, or conflict-resolution skills to a Ugandan community scenario.',
    questionStructure:
      'Presents a civic or historical excerpt/scenario (e.g., land conflict, voter apathy, cultural heritage threat, local council dispute) and asks the learner to advise, analyse, or draw lessons.',
    howToRecognize:
      'Contains a community story, speech extract, local governance situation, or civic problem with an advisory/analytical task.',
    approach:
      'Anchor every point in evidence from the scenario AND accurate historical/constitutional knowledge (e.g. rule of law, separation of powers, peaceful dialogue, lessons from pre-colonial/colonial history).',
    stepByStepProcedure: [
      'Extract key clues from the source or scenario.',
      'Identify the historical or civic principle involved.',
      'Explain causes/implications clearly with historical or constitutional support.',
      'Recommend lawful, peaceful, inclusive actions suitable for Uganda.',
    ],
    expectedAnswerStructure:
      '**Issue from Scenario** → **Historical / Civic Principle & Evidence** → **Practical Recommendations** → **Brief Conclusion**.',
    terminology: ['constitution', 'rule of law', 'human rights', 'local council', 'peaceful resolution', 'heritage', 'accountability', 'civic duty'],
    exampleQuestion:
      'Youth in a district refuse to vote in local elections, claiming their voices do not matter. As a Political Education student, explain why civic participation matters and suggest two lawful ways youth can engage constructively.',
    exampleAnswer:
      '**Why it matters:** Voting is a constitutional right and civic duty that allows citizens to hold leaders accountable for services like roads, schools, and healthcare.\n**Constructive ways:** (1) Registering and voting thoughtfully in local and national elections; (2) Attending local council (LC) community planning meetings to voice youth priorities peacefully and lawfully.',
    commonMistakes: [
      'Ignoring the extract/scenario clues and writing generic textbook notes.',
      'Confusing Uganda’s current constitutional framework with pre-independence systems.',
    ],
    markingConsiderations:
      'Credit depends on applying accurate civic/historical principles directly to the scenario.',
    sourceReference: 'Uganda CBC History & Political Education study framework (non-statutory study aid)',
    verificationStatus: 'Format-Dependent (Verify Paper)',
    matchKeywords:
      '\\b(scenario|source|extract|district|community|youth|election|vote|voter|conflict|constitution|rights|local\\s+council|advise|heritage)\\b',
    priorityWeight: 2,
  },

  // =========================================================================
  // GEOGRAPHY
  // =========================================================================
  {
    id: 'geo-physical-human',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Physical / Human Geography Explanation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Physical & Human Geography Explanations',
    purpose:
      'Tests ability to explain geographical factors, landform/weather processes, settlement, economic activities, and their spatial patterns using accurate examples.',
    questionStructure:
      'Asks to explain the formation of a landform, causes of a climate/drainage pattern, or factors influencing farming, fishing, tourism, mining, or population distribution.',
    howToRecognize:
      'Look for "explain the formation", "factors influencing", "account for the distribution", "physical features", "rainfall", "urbanization", or "economic activities".',
    approach:
      'Link **Factor → Geographical Process → Effect / Spatial Result → Authentic Ugandan/East African Example**.',
    stepByStepProcedure: [
      'Classify clearly whether the factor is physical (relief, climate, soils, drainage) or human (capital, transport, policy, market).',
      'Explain the actual geographical PROCESS (e.g., adiabatic cooling, faulting, surface runoff, agglomeration).',
      'Include a relevant Ugandan/regional example (e.g., Mt. Elgon, Lake Victoria, Kabale highlands, Kampala) — only accurate examples!',
      'Include a simple labeled sketch diagram if explaining physical landform/rainfall formation.',
    ],
    expectedAnswerStructure:
      '**Factor** → **Geographical Process (how it operates)** → **Effect / Pattern** → **Ugandan Example**.',
    terminology: ['relief', 'altitude', 'surface runoff', 'leaching', 'convectional / orographic', 'faulting', 'agglomeration', 'population density'],
    exampleQuestion:
      'Explain two physical factors that favour dense population settlement on the slopes of Mount Elgon.',
    exampleAnswer:
      '**1. Fertile volcanic soils:** Weathering of volcanic lava rocks produces deep, mineral-rich soils that support intensive cultivation of crops such as Arabica coffee and bananas, providing reliable food and income that sustain large populations.\n**2. Reliable orographic (relief) rainfall:** Moist winds forced upward by the mountain slopes cool and condense to bring abundant rainfall throughout much of the year, supporting continuous farming and dependable water supplies.',
    commonMistakes: [
      'Listing "good soils" or "good climate" without explaining the geographical process and settlement link.',
      'Mixing physical factors with human factors when the question explicitly asks for *physical* factors only.',
    ],
    markingConsiderations:
      'Correct classification (physical vs human), process explanation, precise terminology, and authentic local examples are key.',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(formation\\s+of|factors?\\s+(favouring|influencing|affecting)|rainfall|climate|relief|faulting|volcanicity|weathering|population\\s+distribution|urbanization|mining|fishing|tourism|drainage)\\b',
    priorityWeight: 3,
  },
  {
    id: 'geo-photograph',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Photograph Interpretation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Photograph Interpretation',
    purpose:
      'Tests skill in reading visual geographical evidence strictly from a photograph — dividing into grounds, identifying features/land uses, and explaining relationships visible in the image.',
    questionStructure:
      'Provides a ground, aerial, or oblique photograph and asks to draw a landscape sketch, identify features/economic activities, describe relief/vegetation, or suggest environmental challenges visible in the photo.',
    howToRecognize:
      'Look for "photograph", "photo", "foreground", "middle ground", "background", "landscape sketch", or "shown in the photograph".',
    approach:
      'ONLY report what is genuinely visible in the photograph! Locate every feature using photo grounds (**foreground, middle ground, background**; **left, centre, right**) and never invent unseen objects.',
    stepByStepProcedure: [
      'Identify the photo type (ground, oblique aerial, vertical aerial) if asked.',
      'Divide visually into **Foreground** (closest), **Middle ground** (middle), **Background** (farthest/horizon), plus left/centre/right.',
      'Cite concrete visual evidence for EVERY activity or problem claimed (e.g., "terraced slopes in the middle ground indicate farming to reduce soil erosion").',
      'For a landscape sketch: frame neatly with a title, outline main relief/drainage/settlement zones faithfully, and label clearly — do NOT draw unnecessary artistic details.',
    ],
    expectedAnswerStructure:
      '**Feature / Activity** → **Exact Ground Location (Fore/Middle/Background, Left/Centre/Right)** → **Visual Evidence & Geographical Interpretation**.',
    terminology: ['foreground', 'middle ground', 'background', 'left / centre / right', 'skyline', 'ground photograph', 'oblique aerial', 'land use'],
    exampleQuestion:
      'Explain how to identify and describe economic activities shown in a Geography photograph.',
    exampleAnswer:
      '1. Scan systematically from **foreground → middle ground → background** (and left to right).\n2. Name the **exact economic activity** supported by visible evidence (e.g., *crop farming* evidenced by neat rows of crops; *fishing* evidenced by boats/nets along a shoreline; *transport* evidenced by a tarmac road/bridge).\n3. Link each feature to its **location in the photo** (e.g., *"In the right middle ground, terraced plots show steep-slope agriculture"*).\n4. Only state problems or solutions tied directly to visible clues — never guess unseen buildings or crops.',
    commonMistakes: [
      'Using compass directions (North, South, East, West) on a photograph without a compass indicator!',
      'Assuming hidden facts that cannot actually be seen in the photograph.',
      'Forgetting to specify foreground, middle ground, or background.',
    ],
    markingConsiderations:
      'Exact ground locations paired with observable photo evidence carry the bulk of credit.',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(photograph|photo|foreground|middle\\s*ground|background|landscape\\s+sketch|ground\\s+view|aerial\\s+view)\\b',
    priorityWeight: 4,
  },
  {
    id: 'geo-map-work',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Map Reading & Interpretation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Map Interpretation',
    purpose:
      'Tests precise reading of topographic maps: grid references, bearings, distance, area, gradient, drainage, relief, and human-environment relationships.',
    questionStructure:
      'Provides a survey map extract and asks for 4-/6-figure grid references, distances using scale, compass bearings, relief/drainage descriptions, or cross-sections.',
    howToRecognize:
      'Look for "map extract", "grid reference", "contour", "bearing", "scale", "cross-section", "gradient", or "survey map".',
    approach:
      'Read EVERY number directly from the map using Eastings before Northings ("along the corridor, up the stairs"). Always state units for distance, area, height, and gradient.',
    stepByStepProcedure: [
      'State **6-figure grid references** as Eastings (3 digits) then Northings (3 digits) with no gaps or wrong order.',
      'Convert measured cm to km using the map scale (e.g. 1:50,000 means 2 cm = 1 km).',
      'Measure **bearings** clockwise from North as a 3-digit figure (e.g. $045^\\circ$).',
      'Describe relief using contour spacing (close = steep, wide = gentle), spot heights, and trigonometrical stations; back every land-use point with a grid reference!',
    ],
    expectedAnswerStructure:
      '**Method / Formula (with scale)** → **Exact Map Value (grid ref / km / bearing)** → **Evidence-Backed Interpretation**.',
    terminology: ['Eastings / Northings', '6-figure grid reference', 'contour interval', 'vertical interval (VI)', 'horizontal equivalent (HE)', 'gradient', 'bearing', 'drainage pattern'],
    exampleQuestion:
      'How do you correctly give a 6-figure grid reference and describe relief from a 1:50,000 map extract?',
    exampleAnswer:
      '**1. 6-figure grid reference:** Read the **Easting** line immediately left of the feature (2 digits) + tenths across to the feature (1 digit), then the **Northing** line immediately below (2 digits) + tenths up to the feature (1 digit) — e.g. `426184`.\n**2. Describing relief:** Quote exact contour heights/spot heights, describe slopes using contour spacing (*closely packed = steep*, *widely spaced = gentle*), note landforms (valleys, ridges, flat swamps), and cite grid references as evidence.',
    commonMistakes: [
      'Reading Northings before Eastings.',
      'Giving bearings with less than 3 digits (e.g. 45° instead of 045°) or measuring anti-clockwise.',
      'Claiming land uses without quoting grid references or evidence from the map key.',
    ],
    markingConsiderations:
      'Accuracy of grid references, scale conversions, clockwise bearings, and evidence-cited interpretations are crucial.',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(map\\s+(work|extract|reading|interpretation)|grid\\s+reference|contour|compass\\s+bearing|bearing|scale\\s+1:|eastings|northings|cross[-\\s]?section|gradient)\\b',
    priorityWeight: 4,
  },
  {
    id: 'geo-data-graphs',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Geographical Statistics, Graphs & Climographs Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Graph & Data Interpretation',
    purpose:
      'Tests ability to draw and interpret rainfall/temperature graphs, bar graphs, pie charts, population pyramids, and tables.',
    questionStructure:
      'Gives statistical data (rainfall/temp, exports, population, land use) and asks to draw a chart, calculate totals/percentages/ranges, or describe patterns.',
    howToRecognize:
      'Look for "climograph", "climatic table", "mean annual", "range of temperature", "pie chart", "population pyramid", "bar graph", or "statistics".',
    approach:
      'Read axes and units first, calculate accurately (e.g. annual temp range = highest mean − lowest mean), and link numbers directly to climate/economic meaning.',
    stepByStepProcedure: [
      'Verify title, axes, scales, and units (mm, °C, %, tonnes).',
      'Compute requested summary metrics clearly showing working (total, mean, range).',
      'Describe peaks, lows, seasonal patterns, and anomalies using exact data figures.',
      'Explain the geographical reason for the pattern (e.g. double rainfall maxima near the Equator).',
    ],
    expectedAnswerStructure:
      '**Calculation / Working (with units)** → **Pattern Description (quoting exact peaks/lows)** → **Geographical Explanation**.',
    terminology: ['temperature range', 'mean annual rainfall', 'double maxima', 'base / apex (pyramid)', 'proportional circle', 'anomaly'],
    exampleQuestion:
      'A climate table shows highest monthly temperature of 24°C and lowest of 19°C, with rainfall peaks in April and October. Calculate the temperature range and identify the likely climate type.',
    exampleAnswer:
      '**Annual temperature range:** $24^\\circ\\text{C} - 19^\\circ\\text{C} = \\mathbf{5^\\circ\\text{C}}$ (small range).\n**Climate type:** Likely **Equatorial / modified equatorial climate**, evidenced by the small annual temperature range and double rainfall maxima (April and October).',
    commonMistakes: [
      'Dropping units (°C, mm, %) in answers.',
      'Confusing wet season totals with mean monthly rainfall.',
    ],
    markingConsiderations:
      'Accurate calculations, labeled axes/keys on drawn graphs, and data-backed descriptions earn marks.',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(climograph|climate\\s+table|temperature\\s+range|rainfall\\s+graph|pie\\s+chart|bar\\s+graph|population\\s+pyramid|statistics|statistical)\\b',
    priorityWeight: 3,
  },
  {
    id: 'geo-environmental-solutions',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Environmental Problems & Resource Management Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Environmental Problems, Solutions & Resource Management',
    purpose:
      'Tests ability to diagnose environmental degradation (soil erosion, deforestation, wetland reclamation, flooding, pollution, drought), link causes to effects, and propose sustainable Ugandan solutions.',
    questionStructure:
      'Often framed as a community/district scenario facing land degradation, floods, wetland loss, or waste pollution, asking for causes, effects, and practical sustainable remedies.',
    howToRecognize:
      'Look for "environmental", "soil erosion", "deforestation", "wetland", "swamp", "flooding", "pollution", "degradation", "sustainable", "conservation", "solutions", or "resource management".',
    approach:
      'Keep **Causes**, **Effects**, and **Solutions** cleanly separated. For every solution, specify **WHAT to do + HOW it works geographically + EXPECTED environmental/community benefit**.',
    stepByStepProcedure: [
      'Identify the exact environmental problem described in the scenario.',
      'Separate **Causes** (human + physical) from **Effects** (social, economic, ecological).',
      'Recommend realistic, sustainable solutions tailored to the landscape (e.g. contour ploughing on slopes, afforestation, wetland buffer zones, proper drainage/waste sorting).',
      'Explain HOW each measure prevents further damage and supports livelihoods.',
    ],
    expectedAnswerStructure:
      '**Causes** (if asked) → **Effects** (if asked) → **Sustainable Solutions (Measure → How It Works → Local Benefit)**.',
    terminology: ['sustainable management', 'afforestation / reforestation', 'contour ploughing', 'terracing', 'wetland buffer zone', 'silting', 'surface runoff', 'soil conservation'],
    exampleQuestion:
      'Communities on steep highland slopes in Kabale experience severe soil erosion and landslides after heavy rain. Suggest three sustainable solutions and explain how each works.',
    exampleAnswer:
      '**1. Terracing and contour ploughing:** Building flat steps and ploughing across the slope rather than down it reduces the speed of surface runoff, trapping water and soil particles so fertile topsoil is not washed away.\n**2. Agroforestry and reforestation:** Planting trees alongside crops anchors loose soil firmly with deep root networks, intercepts heavy raindrops, and improves rainwater infiltration, lowering landslide risk.\n**3. Constructing drainage channels and planting cover crops:** Grass strips and lined channels safely divert excess rainwater away from fragile slopes while vegetation shields bare soil from raindrop impact.',
    commonMistakes: [
      'Writing bare points like "plant trees" or "stop cutting trees" without explaining HOW they prevent erosion/flooding.',
      'Giving solutions unrelated to the terrain (e.g. recommending flat-land measures without addressing slope gradient).',
    ],
    markingConsiderations:
      'Clear linkage between cause, environmental mechanism, realistic Ugandan sustainability, and livelihood balance earns full marks.',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Format-Dependent (Verify Paper)',
    matchKeywords:
      '\\b(environmental|soil\\s+erosion|erosion|landslide|deforestation|wetland|swamp|flood|flooding|pollution|drought|conservation|sustainable|resource\\s+management|solutions?\\s+to|waste\\s+management)\\b',
    priorityWeight: 3,
  },
  {
    id: 'geo-fieldwork-resources',
    subject: 'Geography',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Fieldwork Study Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Fieldwork & Investigation',
    purpose:
      'Tests ability to plan, conduct, record, present, and evaluate real geographical fieldwork (topic, objectives, methods, findings, challenges, follow-up).',
    questionStructure:
      'Asks to formulate a fieldwork topic/objectives, describe data-collection methods (observation, interview, questionnaire, measurement), state findings, or note problems faced and solutions.',
    howToRecognize:
      'Look for "fieldwork", "field study", "topic of study", "objectives", "data collection method", "questionnaire", "interview", or "follow-up".',
    approach:
      'Every topic must include **WHAT + WHERE**; objectives must be specific and measurable (avoid vague words like "to know" or "to understand" — use "to find out", "to identify", "to establish").',
    stepByStepProcedure: [
      'Topic: Must name the geographical issue AND specific location (e.g., "The influence of drainage on market activities in Owino Market, Kampala").',
      'Objectives: Measurable action verbs ("To find out...", "To identify...", "To examine...").',
      'Methods: State method + exact tool + what data was collected (e.g. *observation* using eyes/notebook to identify...; *interview* asking respondents...).',
      'Challenges & solutions: Tie obstacles directly to field reality (e.g. uncooperative respondents → explain academic purpose politely).',
    ],
    expectedAnswerStructure:
      '**Topic (What + Where)** → **Specific Objectives** → **Method + Data Collected** → **Findings / Challenges & Solutions**.',
    terminology: ['transect', 'questionnaire', 'guided interview', 'direct observation', 'sampling', 'sketch map', 'follow-up activity'],
    exampleQuestion:
      'State one well-formulated fieldwork topic and two measurable objectives for studying waste management in a Ugandan town.',
    exampleAnswer:
      '**Topic:** "The causes and effects of solid waste mismanagement in Kawempe Trading Centre, Kampala."\n**Objectives:** (1) To **identify** the main types of solid waste generated in Kawempe Trading Centre; (2) To **find out** the methods currently used by traders to dispose of solid waste.',
    commonMistakes: [
      'Using vague objectives like "To know about waste".',
      'Omitting the exact place/location in the fieldwork topic.',
    ],
    markingConsiderations:
      'Precision (place named in topic, measurable verbs in objectives, clear link between method and actual data collected).',
    sourceReference: 'Uganda CBC Geography study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(fieldwork|field\\s+study|topic\\s+of\\s+study|objectives?|questionnaire|interview\\s+guide|follow[-\\s]?up\\s+activities)\\b',
    priorityWeight: 3,
  },

  // =========================================================================
  // PHYSICS
  // =========================================================================
  {
    id: 'phy-calculations',
    subject: 'Physics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Quantitative Physics Calculation Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Physics Calculations',
    purpose:
      'Tests ability to convert quantities to SI units, select the correct physical law/formula, substitute accurately, calculate, and state results with SI units.',
    questionStructure:
      'Provides physical quantities (mass, distance, time, voltage, resistance, force, area, temperature, heat capacity) and asks to calculate an unknown.',
    howToRecognize:
      'Look for numerical values with physical units and verbs like "calculate", "find", "determine", "compute".',
    approach:
      'Follow **Given (convert to SI) → Required → Formula → Substitution → Working → Answer with SI Unit**.',
    stepByStepProcedure: [
      'List ALL **Given** values and convert immediately to SI units (e.g. cm → m, g → kg, minutes → s, kΩ → Ω).',
      'State what is **Required**.',
      'Write the exact **Formula** symbolically.',
      '**Substitute** numbers clearly and show arithmetic working cleanly using LaTeX.',
      'State the final **Answer** with the correct **SI unit** (and direction if it is a vector quantity!).',
    ],
    expectedAnswerStructure:
      '**Given (SI units)** → **Required** → **Formula** → **Substitution** → **Working** → **Answer + SI Unit**.',
    terminology: ['SI unit', 'vector / scalar', 'net force', 'resultant', 'efficiency', 'specific heat capacity', 'Ohm’s law'],
    exampleQuestion:
      'A force of 60 N acts over an area of 200 cm². Calculate the pressure exerted in pascals (Pa).',
    exampleAnswer:
      '**Given:** $F = 60\\text{ N}$; $A = 200\\text{ cm}^2 = 200 \\times 10^{-4}\\text{ m}^2 = 0.02\\text{ m}^2$\n**Required:** Pressure ($P$)\n**Formula:** $P = \\frac{F}{A}$\n**Substitution:** $P = \\frac{60}{0.02} = \\mathbf{3000\\text{ Pa}}$ (or $3\\text{ kPa}$)',
    commonMistakes: [
      'Forgetting squared unit conversions ($1\\text{ m}^2 = 10{,}000\\text{ cm}^2$, NOT $100\\text{ cm}^2$!).',
      'Omitting SI units or direction for vector quantities.',
    ],
    markingConsiderations:
      'Formula, correct SI conversion, substitution, arithmetic, and final SI unit each commonly carry separate credit.',
    sourceReference: 'Uganda CBC Physics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(calculate|find\\s+the|determine\\s+the|force|pressure|velocity|acceleration|speed|momentum|current|voltage|resistance|ohm|power|energy|density|specific\\s+heat|focal\\s+length|half[-\\s]?life|watt|joule|pascal|ampere|volt)\\b',
    priorityWeight: 3,
  },
  {
    id: 'phy-theory',
    subject: 'Physics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Physics Theory & Principles Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Theoretical Principles & Applications',
    purpose:
      'Tests ability to state laws/principles precisely and apply them clearly to explain everyday phenomena or technical devices.',
    questionStructure:
      'Asks to state a law/principle, explain why a phenomenon occurs (e.g., why ships float, why roofs blow off in storms, how transformers work), or suggest practical design features.',
    howToRecognize:
      'Look for "state the law/principle", "explain why", "how does X work", "applications of", or scenario problems with devices/safety.',
    approach:
      'Use **Principle / Law → Mechanism / Explanation → Direct Application to Situation → Result**.',
    stepByStepProcedure: [
      'State the relevant physical law, principle, or concept precisely.',
      'Explain how it operates step by step with accurate physics vocabulary.',
      'Connect it directly to the device, object, or scenario asked.',
      'State the resulting effect or safety/efficiency conclusion.',
    ],
    expectedAnswerStructure:
      '**Principle/Law** → **Explanation of Mechanism** → **Application to Scenario** → **Result**.',
    terminology: ['upthrust', 'convection current', 'electromagnetic induction', 'total internal reflection', 'refraction', 'inertia', 'equilibrium'],
    exampleQuestion:
      'Explain why a steel ship floats on water whereas a solid steel nail sinks.',
    exampleAnswer:
      '**Principle (Archimedes’ Principle / Law of Flotation):** An object floats if it displaces a weight of fluid equal to its own total weight.\n**Explanation:** A solid steel nail is compact and displaces only a tiny volume of water, so the upthrust is less than its weight and it sinks. A steel ship is shaped hollow with large air-filled spaces, making its *average density* less than that of water. It therefore displaces a much greater volume of water whose weight (upthrust) balances the ship’s weight, allowing it to float.',
    commonMistakes: [
      'Saying "the ship is lighter than water" instead of referring to *average density* and *volume displaced*.',
      'Forgetting to state the exact principle/law before explaining.',
    ],
    markingConsiderations:
      'Precision of physical laws, logical cause-and-effect wording, and referencing average density/pressure/forces accurately.',
    sourceReference: 'Uganda CBC Physics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(explain\\s+why|state\\s+the\\s+(law|principle)|archimedes|bernoulli|newton|hooke|boyle|charles|transformer|float|sink|why\\s+does|how\\s+does\\s+a)\\b',
    priorityWeight: 3,
  },
  {
    id: 'phy-experiments-graphs',
    subject: 'Physics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Physics Experiment, Diagram & Graph Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Experiments, Graphs & Diagrams',
    purpose:
      'Tests experimental planning, ray/circuit diagrams, reading slopes/areas of Physics graphs, and linking gradient/intercept to physical constants.',
    questionStructure:
      'Provides a circuit, ray diagram, velocity-time/load-extension graph, or asks how to measure a physical constant.',
    howToRecognize:
      'Look for "graph", "gradient", "slope", "ray diagram", "circuit diagram", "experiment to determine", "precautions", or "errors".',
    approach:
      'For graphs, relate **Gradient** and **Area under the curve** directly to physical quantities (with units!). For diagrams, draw neat arrows showing light ray direction or current flow.',
    stepByStepProcedure: [
      'Read axis quantities and units (watch for prefixes like mA, cm, ms).',
      'Calculate gradient using two widely separated points ON the best-fit line ($\\frac{\\Delta y}{\\Delta x}$), keeping units!',
      'State the physical meaning of the gradient or area (e.g. slope of V–I graph = resistance $R$).',
      'Include exact ray arrows / circuit symbols / practical precautions when asked.',
    ],
    expectedAnswerStructure:
      '**Axes & Scale / Diagram Labels** → **Calculation (Gradient / Area with units)** → **Physical Meaning / Conclusion**.',
    terminology: ['gradient (slope)', 'best-fit line', 'area under graph', 'real / virtual image', 'precaution', 'parallax error', 'zero error'],
    exampleQuestion:
      'State what the gradient and area under a velocity–time graph represent.',
    exampleAnswer:
      '**Gradient (slope):** Represents **acceleration** ($a = \\frac{\\Delta v}{\\Delta t}$, in $\\text{m s}^{-2}$).\n**Area under the graph:** Represents total **displacement / distance travelled** (in $\\text{m}$).',
    commonMistakes: [
      'Computing gradient using raw table points instead of widely spaced points on the best-fit line.',
      'Forgetting directional arrows on light ray diagrams.',
    ],
    markingConsiderations:
      'Accurate best-fit lines, units on slopes, labeled arrows, and specific precautions (e.g. avoid parallax error).',
    sourceReference: 'Uganda CBC Physics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(ray\\s+diagram|circuit\\s+diagram|velocity[-\\s]?time|gradient|slope|best[-\\s]?fit|experiment\\s+to\\s+(measure|determine)|parallax|zero\\s+error|oscilloscope)\\b',
    priorityWeight: 4,
  },

  // =========================================================================
  // MATHEMATICS
  // =========================================================================
  {
    id: 'math-algebra',
    subject: 'Mathematics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Algebra & Equations Problem',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Algebraic Equations & Word Problems',
    purpose:
      'Tests problem formulation, symbolic manipulation, factorization, simultaneous/quadratic solving, and answer verification.',
    questionStructure:
      'Gives an equation, expression, inequality, or word problem asking to simplify, factorise, solve, or make a variable the subject.',
    howToRecognize:
      'Look for "solve", "simplify", "factorise", "simultaneous", "quadratic", "make X the subject", or unknown letters ($x, y$).',
    approach:
      'Define the unknown clearly (for word problems), pick the cleanest valid method, show every line with balanced equals signs, and substitute back to verify!',
    stepByStepProcedure: [
      'Identify the exact algebraic type (linear, simultaneous, quadratic, inequality, logarithm, matrix).',
      'Define variables clearly if translating from a word problem.',
      'Apply legal algebraic operations line by line in LaTeX.',
      'Substitute final value(s) back into the original equation to confirm accuracy.',
      'Reject non-physical solutions in word problems (e.g. negative length/age).',
    ],
    expectedAnswerStructure:
      '**Concept / Type** → **Method Choice** → **Line-by-Line Working** → **Final Answer (verified)**.',
    terminology: ['coefficient', 'like terms', 'discriminant', 'factorisation', 'substitution', 'elimination', 'inequality sign reversal'],
    exampleQuestion:
      'Solve the quadratic equation $x^2 - 5x + 6 = 0$.',
    exampleAnswer:
      '**Method:** Factorisation (find two numbers that multiply to $+6$ and add to $-5$: $-2$ and $-3$).\n$$x^2 - 2x - 3x + 6 = 0$$\n$$(x - 2)(x - 3) = 0$$\n$$x = 2 \\quad \\text{or} \\quad x = 3$$\n*(Check: $2^2 - 5(2) + 6 = 0$; $3^2 - 5(3) + 6 = 0$.)*',
    commonMistakes: [
      'Forgetting to reverse the inequality sign when multiplying/dividing by a negative number.',
      'Dropping the negative root or failing to check word-problem realism.',
    ],
    markingConsiderations:
      'Method marks reward valid setups, accurate manipulation, and correct final root(s).',
    sourceReference: 'Uganda CBC Mathematics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(solve|simplify|factorise|factorize|quadratic|simultaneous|inequality|algebra|equation|logarithm|indices|surds|matrix|matrices|vector)\\b',
    priorityWeight: 3,
  },
  {
    id: 'math-scenario-applied',
    subject: 'Mathematics',
    classLevel: 'S1–S4',
    curriculumVersion: 'Uganda Lower Secondary CBC (Study Framework)',
    assessmentFormat: 'Applied / Scenario-Based Mathematics Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Scenario-Based / Financial & Applied Math',
    purpose:
      'Tests ability to extract real-world numerical data from a Ugandan business, travel, farming, or budget scenario, compute accurately, and make a reasoned decision.',
    questionStructure:
      'Describes a practical situation (shopkeeper profit, UGX loan interest, water tank volume, travel timetable, tax/PAYE, map scale) and asks for calculations plus a recommendation.',
    howToRecognize:
      'Contains UGX prices, discounts, percentages, ratios, travel times, shapes/tanks, or asks "advise which option is cheaper/better".',
    approach:
      'Translate every sentence into mathematical facts BEFORE calculating, show full steps with units (UGX, km, litres), and ALWAYS end with a clear decision sentence answering the scenario question!',
    stepByStepProcedure: [
      'Extract key numbers, ratios, rates, and units from the story.',
      'Break multi-step tasks into labeled sub-steps (e.g., Step 1: Total cost, Step 2: Revenue, Step 3: Profit).',
      'Show clean arithmetic working and double-check every digit.',
      'Write a direct concluding recommendation answering the real-life prompt.',
    ],
    expectedAnswerStructure:
      '**Extracted Facts** → **Labeled Step-by-Step Calculations (with units)** → **Clear Decision / Recommendation**.',
    terminology: ['percentage profit / loss', 'simple / compound interest', 'ratio', 'unit rate', 'capacity (litres)', 'taxable income', 'commission'],
    exampleQuestion:
      'A trader buys 10 bags of maize at UGX 80,000 each, spends UGX 50,000 on transport, and sells all bags for UGX 950,000. Calculate the percentage profit.',
    exampleAnswer:
      '**Step 1 (Total cost):** $(10 \\times 80{,}000) + 50{,}000 = 800{,}000 + 50{,}000 = \\text{UGX } 850{,}000$\n**Step 2 (Profit):** $950{,}000 - 850{,}000 = \\text{UGX } 100{,}000$\n**Step 3 (Percentage profit):** $\\frac{100{,}000}{850{,}000} \\times 100\\%% = \\mathbf{11.76\\%%}$ (2 d.p.)',
    commonMistakes: [
      'Forgetting transport/overhead expenses when computing total cost.',
      'Dividing profit by selling price instead of cost price.',
      'Stopping after a number without giving the decision sentence asked by the scenario.',
    ],
    markingConsiderations:
      'Accurate extraction of costs/quantities, clear step-by-step arithmetic, units, and answering the final decision prompt earn full credit.',
    sourceReference: 'Uganda CBC Mathematics study framework (non-statutory study aid)',
    verificationStatus: 'Format-Dependent (Verify Paper)',
    matchKeywords:
      '\\b(ugx|profit|loss|interest|budget|shop|trader|farmer|tank|litres|timetable|discount|tax|paye|ratio|proportion|scenario|advise\\s+which)\\b',
    priorityWeight: 3,
  },
  {
    id: 'math-geometry-trig',
    subject: 'Mathematics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Geometry, Mensuration & Trigonometry Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Geometry, Mensuration & Trigonometry',
    purpose:
      'Tests spatial reasoning, angle theorems, area/volume formulas, Pythagoras’ theorem, trigonometric ratios, bearings, and constructions.',
    questionStructure:
      'Gives shapes, angles, bearings, elevations/depressions, or solids and asks to find missing lengths, angles, areas, or volumes.',
    howToRecognize:
      'Look for "triangle", "circle", "bearing", "angle of elevation", "cylinder", "cone", "volume", "surface area", "sin", "cos", "tan", or "construction".',
    approach:
      'Sketch clearly if helpful, identify right-angle vs non-right-angle case, quote the exact theorem/formula, and keep full calculator precision until the final rounding line.',
    stepByStepProcedure: [
      'Sketch/label the shape or bearing diagram with known lengths and angles.',
      'Select the exact theorem or formula (e.g., Pythagoras, SOH-CAH-TOA, Sine/Cosine rule, circle theorem).',
      'Show substitution, step-by-step working, and reason for every angle theorem used.',
      'Round only at the final step and include correct units ($\\text{cm}, \\text{cm}^2, \\text{cm}^3, ^\\circ$).',
    ],
    expectedAnswerStructure:
      '**Sketch / Given** → **Theorem / Formula** → **Working (exact reasons)** → **Final Answer + Units**.',
    terminology: ['angle of elevation / depression', 'three-figure bearing', 'hypotenuse', 'total surface area', 'cross-sectional area', 'chord / tangent'],
    exampleQuestion:
      'A ladder 5 m long leans against a vertical wall with its foot 3 m from the wall. How high up the wall does it reach?',
    exampleAnswer:
      'By **Pythagoras’ theorem** ($a^2 + b^2 = c^2$):\n$$h^2 + 3^2 = 5^2 \\implies h^2 = 25 - 9 = 16 \\implies h = \\mathbf{4\\text{ m}}$$',
    commonMistakes: [
      'Using SOH-CAH-TOA on a non-right-angled triangle.',
      'Rounding intermediate values too early.',
      'Leaving out units ($^2$ for area, $^3$ for volume).',
    ],
    markingConsiderations:
      'Valid sketch/formula selection, stated angle reasons, accuracy, and units drive credit.',
    sourceReference: 'Uganda CBC Mathematics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(triangle|circle|bearing|elevation|depression|sine|cosine|tangent|sin|cos|tan|pythagoras|volume|surface\\s+area|cylinder|cone|sphere|polygon|theorem)\\b',
    priorityWeight: 3,
  },
  {
    id: 'math-data-prob',
    subject: 'Mathematics',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Statistics & Probability Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Statistics, Data & Probability',
    purpose:
      'Tests data organisation (frequency tables, grouped data), central tendency (mean, median, mode), graphs (histograms, ogives), and probability reasoning.',
    questionStructure:
      'Supplies raw/grouped data or chance events (cards, coins, marbles, survey results) and asks for averages, graphs, or probabilities.',
    howToRecognize:
      'Look for "mean", "median", "mode", "frequency", "histogram", "cumulative frequency", "ogive", "probability", "tree diagram".',
    approach:
      'Organise data in a clean table first! Remember that probabilities always stay between $0$ and $1$ (or $0\\%$–$100\\%$).',
    stepByStepProcedure: [
      'Arrange raw values in order (for median) or construct a frequency/midpoint table (for grouped mean).',
      'Quote the formula (e.g., $\\bar{x} = \\frac{\\sum fx}{\\sum f}$ or $P(E) = \\frac{\\text{favourable outcomes}}{\\text{total possible outcomes}}$).',
      'Compute totals carefully and show the final fraction/decimal clearly.',
      'Verify reasonableness (mean must lie between minimum and maximum data value; $0 \\le P \\le 1$).',
    ],
    expectedAnswerStructure:
      '**Ordered List / Frequency Table** → **Formula** → **Substitution & Working** → **Sanity Check & Final Answer**.',
    terminology: ['class midpoint ($x$)', 'frequency density', 'cumulative frequency', 'sample space', 'mutually exclusive', 'independent events'],
    exampleQuestion:
      'Find the mean and median of: $4, 7, 2, 9, 8$.',
    exampleAnswer:
      '**Ordered data:** $2, 4, 7, 8, 9$\n**Mean:** $\\frac{2 + 4 + 7 + 8 + 9}{5} = \\frac{30}{5} = \\mathbf{6}$\n**Median:** Middle value (3rd of 5) = $\\mathbf{7}$',
    commonMistakes: [
      'Finding the median without sorting the data first.',
      'Dividing grouped mean by the number of *classes* instead of total frequency $\\sum f$.',
    ],
    markingConsiderations:
      'Accurate table columns, correct formula application, proper sorting, and realistic probability bounds.',
    sourceReference: 'Uganda CBC Mathematics study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(mean|median|mode|variance|standard\\s+deviation|frequency|histogram|ogive|cumulative|probability|tree\\s+diagram|dice|coin|marble)\\b',
    priorityWeight: 3,
  },

  // =========================================================================
  // ADDITIONAL SUPPORTED SUBJECTS (Masterclass completeness)
  // =========================================================================
  {
    id: 'lit-extract-theme',
    subject: 'Literature in English',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Textual Analysis / Extract / Theme & Character Essay',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Extract, Character & Theme Analysis',
    purpose:
      'Tests ability to analyse character traits, themes, style/literary devices, and author’s intention using accurate textual evidence — NOT retelling the plot.',
    questionStructure:
      'Supplies an extract/poem OR asks an essay question on character, theme, conflict, or literary techniques in a set text.',
    howToRecognize:
      'Look for "extract", "poem", "stanza", "character", "theme", "imagery", "tone", "mood", "dramatic irony", or "describe the character of".',
    approach:
      'Use **Point/Claim → Accurate Textual Evidence (never invent quotes!) → Analysis of Technique/Why → Effect on Theme/Audience**.',
    stepByStepProcedure: [
      'State your analytical point clearly (e.g. trait + adjective, or theme).',
      'Back it with an accurate event, action, or line from the supplied extract/known set text (NEVER fabricate quotations!).',
      'Explain HOW the writer’s language/device creates meaning, mood, or irony.',
      'Link back to the overall theme, conflict, or real-life relevance.',
    ],
    expectedAnswerStructure:
      '**Point / Claim** → **Textual Evidence** → **Literary Analysis** → **Effect / Link to Theme**.',
    terminology: ['protagonist', 'characterization', 'imagery', 'metaphor / simile', 'irony', 'tone', 'mood', 'symbolism', 'theme'],
    exampleQuestion:
      'Explain how to avoid losing marks on a Literature character essay question.',
    exampleAnswer:
      'Focus each paragraph on **one clear character trait** supported by an accurate incident from the text and analyse what that trait reveals about the play/novel’s conflicts or themes. **Do not** simply retell the story chapter by chapter, and **never** invent quotations or page numbers.',
    commonMistakes: [
      'Retelling the plot instead of analysing character or style.',
      'Inventing fake quotations or confusing characters from different scenes.',
    ],
    markingConsiderations:
      'Analytical depth, accurate textual references, literary terminology, and coherent paragraphing drive credit.',
    sourceReference: 'Uganda CBC Literature in English study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(literature|poem|poetry|stanza|novel|play|drama|character|theme|imagery|metaphor|simile|irony|tone|mood|extract|playwright)\\b',
    priorityWeight: 3,
  },
  {
    id: 'td-design-drawing',
    subject: 'Technology and Design',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Design Brief / Technical Drawing / Workshop Task',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Design Process, Technical Drawing & Safety',
    purpose:
      'Tests ability to solve a practical user need through structured design, correct material/tool selection, orthographic/isometric drawing standards, workshop safety, and evaluation.',
    questionStructure:
      'Presents a practical design problem (furniture, tool rack, solar dryer, water carrier, simple mechanism) or a technical drawing/projection task.',
    howToRecognize:
      'Look for "design brief", "orthographic", "isometric", "projection", "dimensioning", "workshop safety", "PPE", "material selection", "joinery", or "prototype".',
    approach:
      'Connect every material, tool, joint, and dimension directly to **user need, strength, cost, safety, and sustainability**.',
    stepByStepProcedure: [
      'Restate the design brief, target user, and key specifications.',
      'Propose suitable materials/tools and justify them (durability, cost, local availability, workability).',
      'Outline clear fabrication/drawing steps (views, scale, hidden detail lines, centre lines, units, dimensioning).',
      'Specify workshop safety precautions and PPE.',
      'Conclude with testing/evaluation criteria proving the design works.',
    ],
    expectedAnswerStructure:
      '**Design Brief & Specs** → **Material & Tool Justification** → **Process / Drawing Standards & Safety** → **Testing & Evaluation**.',
    terminology: ['design brief', 'specification', 'orthographic / isometric projection', 'dimensioning', 'hidden detail line', 'PPE', 'tolerance', 'ergonomics'],
    exampleQuestion:
      'Explain two reasons why dimensioning and hidden-detail lines matter in an orthographic technical drawing.',
    exampleAnswer:
      '**1. Accurate dimensioning:** Provides exact numeric measurements in consistent units so a craftsperson can fabricate the part accurately without guessing sizes from the sketch.\n**2. Hidden-detail lines (dashed lines):** Reveal internal features such as holes, slots, or recesses that are obscured from the current view, preventing construction errors.',
    commonMistakes: [
      'Choosing materials without justifying why they suit the environment or cost.',
      'Forgetting workshop safety/PPE or omitting units/scale on drawings.',
    ],
    markingConsiderations:
      'Fit-for-purpose design reasoning, drawing conventions, safety awareness, and realistic evaluation earn credit.',
    sourceReference: 'Uganda CBC Technology and Design study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(technology\\s+and\\s+design|design\\s+brief|orthographic|isometric|projection|dimensioning|joinery|woodwork|metalwork|welding|ppe|workshop\\s+safety|prototype|cad)\\b',
    priorityWeight: 3,
  },
  {
    id: 'ent-business-scenario',
    subject: 'Entrepreneurship Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Business / Enterprise Scenario Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Business Scenario, Marketing & Financial Management',
    purpose:
      'Tests ability to diagnose a real Ugandan business challenge (sales drop, poor bookkeeping, cash flow, pricing, competition) and propose practical enterprise solutions.',
    questionStructure:
      'Describes a school canteen, retail shop, farm business, or startup facing losses, customer complaints, or growth decisions.',
    howToRecognize:
      'Look for "business", "enterprise", "profit", "cash flow", "bookkeeping", "marketing", "URA", "customer", "shop", "canteen", or "startup".',
    approach:
      'Pair **Business Issue from Scenario → Clear Explanation → Practical Action (UGX/Ugandan context) → Expected Business Benefit**.',
    stepByStepProcedure: [
      'Diagnose the exact business issue(s) in the scenario (financial, marketing, quality, record-keeping, legal).',
      'Recommend concrete, affordable actions suitable for a Ugandan SME.',
      'Show financial/bookkeeping accuracy cleanly (gross profit vs net profit, income vs expenses).',
      'Explain the benefit (higher retention, cash flow stability, compliance, profit growth).',
    ],
    expectedAnswerStructure:
      '**Business Issue** → **Explanation** → **Suggested Action** → **Expected Benefit**.',
    terminology: ['revenue', 'gross profit', 'net profit', 'cash flow', 'working capital', 'target market', 'branding', 'bookkeeping', 'compliance'],
    exampleQuestion:
      'A school canteen sells plenty of snacks daily yet still runs out of cash to restock. Identify the likely business problem and advise the owner on two solutions.',
    exampleAnswer:
      '**Likely problem:** Poor **cash-flow management and credit/record control** — either sales are made on uncollected credit, or personal expenses are mixed with business cash.\n**Solutions:** (1) Keep daily cash-book records separating business cash from personal drawings; (2) Limit credit sales and set a restocking reserve before spending profits.',
    commonMistakes: [
      'Confusing total revenue (sales) with net profit.',
      'Giving generic business slogans without tying to the exact scenario problem.',
    ],
    markingConsiderations:
      'Accurate financial distinctions, realistic Ugandan SME context, and clear action-to-benefit linkage.',
    sourceReference: 'Uganda CBC Entrepreneurship study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(entrepreneur|business|enterprise|startup|canteen|cash\\s+flow|bookkeeping|gross\\s+profit|net\\s+profit|marketing|branding|ura|tax|customer|retailer|wholesaler)\\b',
    priorityWeight: 3,
  },
  {
    id: 'agr-farming-practice',
    subject: 'Agriculture',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Practical Farming / Agronomy Scenario Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Crop, Livestock & Soil Management',
    purpose:
      'Tests practical ability to diagnose farm problems and explain the biological, soil, or economic science behind good Ugandan agricultural practices.',
    questionStructure:
      'Describes a farmer’s crop/livestock issue (low yield, pests, wilting, ticks, post-harvest loss, poor soil) and asks for practices and justifications.',
    howToRecognize:
      'Look for "farmer", "mulching", "compost", "crop rotation", "livestock", "poultry", "dairy", "pest", "fertilizer", "irrigation", or "post-harvest".',
    approach:
      'Link **Farm Practice → How It Works (soil/biological mechanism) → Effect on Yield/Health → Practical Local Benefit**.',
    stepByStepProcedure: [
      'Identify the crop/livestock problem described.',
      'Recommend practical, locally accessible Ugandan practices.',
      'Explain HOW each practice improves soil moisture, nutrients, disease control, or animal productivity.',
      'Note proper timing, hygiene, or safety precautions.',
    ],
    expectedAnswerStructure:
      '**Practice** → **How It Works** → **Effect on Crop / Livestock** → **Benefit to Farmer**.',
    terminology: ['mulching', 'crop rotation', 'intercropping', 'humus', 'zero grazing', 'post-harvest handling', 'integrated pest management'],
    exampleQuestion:
      'Explain two benefits of mulching a banana plantation during the dry season in Uganda.',
    exampleAnswer:
      '**1. Conserves soil moisture:** Dry plant mulch shields the soil surface from direct sunlight and wind, lowering evaporation so banana roots access water longer during dry spells.\n**2. Suppresses weeds and adds humus:** Mulch blocks light needed by weeds, reducing competition for nutrients; as it decays, it adds organic matter (humus) that improves soil structure and fertility.',
    commonMistakes: [
      'Naming practices like "mulch" or "irrigate" without explaining the underlying soil/plant mechanism.',
    ],
    markingConsiderations:
      'Mechanism explanation plus practical Ugandan feasibility earn top credit.',
    sourceReference: 'Uganda CBC Agriculture study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(agriculture|farm|farmer|crop|mulch|mulching|crop\\s+rotation|compost|manure|fertilizer|livestock|poultry|dairy|tick|silage|post[-\\s]?harvest|banana|coffee|maize)\\b',
    priorityWeight: 3,
  },
  {
    id: 'pe-skill-sequence',
    subject: 'Physical Education',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC (Study Framework)',
    assessmentFormat: 'Skill Sequence, Fitness & Safety Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Movement Sequence, Rules & Health/Safety',
    purpose:
      'Tests accurate description of physical skills in execution order, sports rules/officiating, fitness principles, and injury prevention/first aid.',
    questionStructure:
      'Asks how to execute a pass/jump/throw/serve, plan a warm-up, explain rules/fair play, or apply first aid for a sports injury.',
    howToRecognize:
      'Look for "warm-up", "cool-down", "chest pass", "dribble", "sprint", "relay", "first aid", "sprain", "netball", "football", "volleyball", "athletics", or "fair play".',
    approach:
      'Describe skills in strict sequence: **Preparation/Stance → Execution → Follow-through**, integrating safety and rules.',
    stepByStepProcedure: [
      'Name the skill/activity and its purpose in the game.',
      'Describe Preparation/Stance (body position, grip, feet, eyes).',
      'Describe Execution step by step.',
      'Describe Follow-through and recovery position.',
      'Add relevant safety, hydration, warm-up, or fair-play cues.',
    ],
    expectedAnswerStructure:
      '**Skill & Purpose** → **Preparation** → **Execution** → **Follow-Through** → **Safety / Benefit**.',
    terminology: ['stance', 'follow-through', 'centre of gravity', 'cardiovascular endurance', 'hydration', 'RICE protocol', 'sportsmanship'],
    exampleQuestion:
      'Explain why a cool-down is important after intense athletics training.',
    exampleAnswer:
      'A gentle cool-down (light jogging and static stretching) gradually lowers heart rate and breathing back to resting levels, helps clear lactic acid from muscles to reduce soreness/stiffness, prevents sudden dizziness from blood pooling in the legs, and improves long-term flexibility.',
    commonMistakes: [
      'Jumping straight to execution without preparation stance or follow-through.',
      'Forgetting warm-up/safety when planning physical activities.',
    ],
    markingConsiderations:
      'Sequential clarity, anatomical/safety precision, and correct rule terminology.',
    sourceReference: 'Uganda CBC Physical Education study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(physical\\s+education|sport|netball|football|volleyball|basketball|athletics|sprint|relay|warm[-\\s]?up|cool[-\\s]?down|first\\s+aid|sprain|chest\\s+pass|dribble|fair\\s+play)\\b',
    priorityWeight: 3,
  },
  {
    id: 'ire-scenario-principle',
    subject: 'Islamic Religious Education (IRE)',
    classLevel: 'S1–S4 / S5–S6',
    curriculumVersion: 'Uganda CBC / Upper Secondary (Study Framework)',
    assessmentFormat: 'Islamic Principle & Scenario Application Item',
    itemNumber: 'Varies by paper (do not assume fixed number)',
    itemType: 'Islamic Teachings & Moral Scenario Response',
    purpose:
      'Tests accurate explanation of Islamic beliefs, pillars, ethics, and respectful application to modern Ugandan life without fabricating Quranic verses or Hadith citations.',
    questionStructure:
      'Asks about a Pillar of Islam, Islamic teaching, prophet example, or how a Muslim responds morally to a community or personal situation.',
    howToRecognize:
      'Look for "Islam", "IRE", "Quran", "Hadith", "Sunnah", "Zakah", "Salah", "Sawm", "Hajj", "Tawhid", "Prophet Muhammad", or "Muslim".',
    approach:
      'Use **Islamic Principle → Clear Explanation → Verified Quran/Hadith Basis (ONLY when certain — never invent verse numbers!) → Daily Ugandan Application**.',
    stepByStepProcedure: [
      'Identify the moral issue or Islamic pillar/concept.',
      'Explain its meaning accurately (briefly defining Arabic terms in English).',
      'Refer to verified Quranic/Sunnah principles honestly without guessing Surah/Ayah numbers.',
      'Apply constructively to personal ethics, justice, charity, and peaceful coexistence in Uganda.',
    ],
    expectedAnswerStructure:
      '**Islamic Principle (term defined)** → **Explanation** → **Verified Reference (no invented numbers)** → **Practical Application**.',
    terminology: ['Tawhid', 'Taqwa', 'Zakah', 'Sadaqah', 'Ummah', 'Halal / Haram', 'Sunnah', 'Sabr (patience)'],
    exampleQuestion:
      'Explain how giving Zakah promotes social harmony in a Ugandan community.',
    exampleAnswer:
      '**Principle:** *Zakah* is the obligatory almsgiving (one of the Five Pillars of Islam) required of eligible Muslims to support the poor and vulnerable.\n**Social harmony:** It reduces extreme poverty and resentment between wealthy and needy members of society, purifies wealth from greed, builds mutual care (*Ummah* solidarity), and supports education, health, and community stability.',
    commonMistakes: [
      'Inventing Surah/Ayah numbers or Hadith citations when unsure.',
      'Failing to define Arabic terms briefly in context.',
    ],
    markingConsiderations:
      'Accuracy of Islamic principles, clear definitions of terms, honest referencing, and practical social application.',
    sourceReference: 'Uganda CBC IRE study framework (non-statutory study aid)',
    verificationStatus: 'Verified Study Framework',
    matchKeywords:
      '\\b(islam|islamic|ire|quran|qur\'an|hadith|sunnah|zakah|zakat|salah|salat|sawm|hajj|tawhid|taqwa|ramadan|muslim|prophet\\s+muhammad)\\b',
    priorityWeight: 3,
  },
];

export const TEN_POINT_QUALITY_CHECKLIST = [
  '1. Does the answer directly address the exact question and task asked?',
  '2. Does it match the subject-specific structure (NOT a forced generic formula)?',
  '3. Does it match the specific item type (e.g. Chemistry equation vs observation vs scenario)?',
  '4. Does it satisfy the exact command word (and any teacher-style rephrasing)?',
  '5. Is the depth and point count calibrated to the marks allocated (when stated)?',
  '6. Is every factual, scientific, historical, or religious statement accurate (zero invented citations/verses/official mandates)?',
  '7. Is appropriate subject terminology used naturally and precisely?',
  '8. Are all points clearly developed (not bare undeveloped words)?',
  '9. Is scenario/source/photo/data evidence integrated directly when provided?',
  '10. Is the answer logically structured, readable, and age-appropriate for the class level?',
];

export interface ItemAnalysisResult {
  detectedSubject: string;
  detectedClassLevel: string;
  detectedItemNumber: string | null;
  unverifiedItemNumber: boolean;
  matchedItemEntries: ItemKnowledgeEntry[];
  primaryItemEntry: ItemKnowledgeEntry | null;
  matchedRephrasingGroup: QuestionRephrasingGroup | null;
  isMethodQuestion: boolean;
  hasScenarioText: boolean;
  needsPaperClarificationNote: string | null;
}

const SUBJECT_ALIAS_PATTERNS: Array<{ subject: string; regex: RegExp }> = [
  { subject: 'Chemistry', regex: /\b(chemistry|chem)\b/i },
  { subject: 'Biology', regex: /\b(biology|bio)\b/i },
  { subject: 'Christian Religious Education (CRE)', regex: /\b(cre|christian\s+religious\s+education|christianity|bible|jesus|parable)\b/i },
  { subject: 'Islamic Religious Education (IRE)', regex: /\b(ire|islamic\s+religious\s+education|islam|quran|hadith|muslim)\b/i },
  { subject: 'History & Political Education', regex: /\b(history|political\s+education|buganda|colonial|independence|treaty)\b/i },
  { subject: 'Geography', regex: /\b(geography|geo|photograph|map\s+work|grid\s+reference|climograph|erosion|wetland)\b/i },
  { subject: 'Physics', regex: /\b(physics|phy|archimedes|ohm|velocity|ray\s+diagram|circuit)\b/i },
  { subject: 'Mathematics', regex: /\b(mathematics|maths?|algebra|quadratic|trigonometry|pythagoras|simultaneous)\b/i },
  { subject: 'Literature in English', regex: /\b(literature|poem|stanza|novel|playwright|characterization)\b/i },
  { subject: 'Technology and Design', regex: /\b(technology\s+and\s+design|orthographic|isometric|design\s+brief|joinery)\b/i },
  { subject: 'Entrepreneurship Education', regex: /\b(entrepreneurship|entrepreneur|cash\s+flow|bookkeeping|gross\s+profit)\b/i },
  { subject: 'Agriculture', regex: /\b(agriculture|mulching|crop\s+rotation|livestock|silage|agronomy)\b/i },
  { subject: 'Physical Education', regex: /\b(physical\s+education|netball|chest\s+pass|warm[-\\s]?up|cool[-\\s]?down)\b/i },
];

export function getMasterclassSubjects(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of ITEM_KNOWLEDGE_BASE) {
    if (!seen.has(entry.subject)) {
      seen.add(entry.subject);
      out.push(entry.subject);
    }
  }
  return out;
}

export function getItemEntriesForSubject(subject: string): ItemKnowledgeEntry[] {
  const norm = subject.toLowerCase().trim();
  return ITEM_KNOWLEDGE_BASE.filter(
    (entry) =>
      entry.subject.toLowerCase() === norm ||
      entry.subject.toLowerCase().includes(norm) ||
      norm.includes(entry.subject.toLowerCase()) ||
      (norm === 'cre' && entry.subject.includes('CRE')) ||
      (norm === 'ire' && entry.subject.includes('IRE')) ||
      (norm === 'history' && entry.subject.startsWith('History')) ||
      (norm === 'pe' && entry.subject === 'Physical Education')
  );
}

/**
 * 9-STEP EXAMINATION ITEM RECOGNITION ENGINE
 * Analyzes subject, class level, item number mentions, ambiguity/unverified
 * item numbers, specific item subtype, equivalent teacher phrasing, and
 * whether the user is asking HOW to answer vs supplying an actual question.
 */
export function analyzeExaminationItem(opts: {
  questionText: string;
  selectedSubject: string;
  classLevel: string;
  marks?: number | null;
  hasImages?: boolean;
}): ItemAnalysisResult {
  const text = (opts.questionText || '').trim();
  const lowerText = text.toLowerCase();

  // Step 1: Detect subject from explicit wording first, then fallback to selectedSubject
  let detectedSubject = opts.selectedSubject || 'General CBC Subject';
  let explicitSubjectHit = false;
  for (const alias of SUBJECT_ALIAS_PATTERNS) {
    if (alias.regex.test(text)) {
      detectedSubject = alias.subject;
      explicitSubjectHit = true;
      break;
    }
  }
  if (!explicitSubjectHit && opts.selectedSubject) {
    const matching = getItemEntriesForSubject(opts.selectedSubject);
    if (matching.length > 0) {
      detectedSubject = matching[0].subject;
    }
  }

  // Step 2: Detect class level mentioned inside the question
  const classMatch = text.match(/\b([SP][1-7])\b/i);
  const detectedClassLevel = classMatch ? classMatch[1].toUpperCase() : opts.classLevel;

  // Step 3: Detect item number mention (e.g., "Item 1", "Item 6", "Number 3", "Q2")
  const itemNumMatch = text.match(/\b(?:item|section\s+[a-d]\s+item)\s*(\d+[a-z]?)\b/i);
  const detectedItemNumber = itemNumMatch ? `Item ${itemNumMatch[1].toUpperCase()}` : null;

  // Step 4: Detect if user is asking HOW to approach/structure an item vs providing a full question
  const isMethodQuestion =
    /\b(how\s+(do|should|can|would)\s+(i|we|students?)\s+(answer|approach|structure|tackle)|what\s+is\s+the\s+(correct\s+)?(structure|format|approach|method)|correct\s+approach|how\s+to\s+answer|explain\s+how\s+to\s+answer)\b/i.test(
      text
    );

  // Check if actual scenario / task substance is present
  const hasScenarioText =
    Boolean(opts.hasImages) ||
    text.length >= 180 ||
    /\b(given|calculate|find\s+the|state\s+the|identify\s+the|in\s+the\s+(table|graph|photo|photograph|map|scenario)|reacts?\s+with|added\s+to|residents|village|friend|parable|commandment|because|marks?\s*[:(])\b/i.test(
      lowerText
    );

  // Crucial anti-hallucination rule:
  // If user asks about a specific item number (e.g. "How do I answer Chemistry Item 1?" or "Chemistry Item 6")
  // WITHOUT providing the actual item text, paper/format, or an attached exam image -> DO NOT fabricate!
  const mentionsPaperOrFormat =
    /\b(paper\s*[1-4]|uneb\s+sample\s+paper\s*\d|section\s+[a-d]|practical\s+paper|theory\s+paper|mock)\b/i.test(
      text
    );
  const unverifiedItemNumber = Boolean(
    detectedItemNumber && !opts.hasImages && !hasScenarioText && (!mentionsPaperOrFormat || text.length < 120)
  );

  // Step 5: Match equivalent teacher-style question rephrasing
  let matchedRephrasingGroup: QuestionRephrasingGroup | null = null;
  for (const grp of QUESTION_REPHRASING_GROUPS) {
    const rx = new RegExp(grp.pattern, 'i');
    if (rx.test(text)) {
      matchedRephrasingGroup = grp;
      break;
    }
  }

  // Step 6: Match exact subject-specific ItemKnowledgeEntry subtype(s)
  const subjectEntries = getItemEntriesForSubject(detectedSubject);
  const scored = subjectEntries.map((entry) => {
    const rx = new RegExp(entry.matchKeywords, 'gi');
    const hits = text.match(rx) || [];
    const weight = entry.priorityWeight ?? 2;
    let score = hits.length * weight;

    // Bonus when user explicitly names observation vs inference
    if (entry.id === 'chem-obs-inf-exp' && /observation.+inference|inference.+observation/i.test(text)) {
      score += 8;
    }
    // Bonus when Chemistry user specifically asks about scenario items
    if (entry.id === 'chem-scenario-application' && /\b(scenario|application|problem)\b/i.test(text)) {
      score += 5;
    }
    // Bonus when Biology user asks about scenario/adaptations/investigation
    if (entry.id === 'bio-scenario-application' && /\bscenario\b/i.test(text)) {
      score += 5;
    }
    if (entry.id === 'bio-investigation' && /\b(experiment|investigation)\b/i.test(text)) {
      score += 5;
    }
    // Bonus when CRE user asks about religious scenario/peer pressure/moral response
    if (
      entry.id === 'cre-scenario-response' &&
      /\b(scenario|religious\s+scenario|moral\s+response|peer\s+pressure|christian\s+response)\b/i.test(text)
    ) {
      score += 6;
    }
    // Bonus for History causes vs effects vs discussion
    if (entry.id === 'hist-causes' && /\b(causes?|reasons?|account\s+for|why)\b/i.test(text)) {
      score += 4;
    }
    if (entry.id === 'hist-evaluation' && /\b(discuss|evaluate|to\s+what\s+extent)\b/i.test(text)) {
      score += 4;
    }
    // Bonus for Geography photo vs environmental solutions
    if (entry.id === 'geo-photograph' && /\bphoto(graph)?\b/i.test(text)) {
      score += 6;
    }
    if (entry.id === 'geo-environmental-solutions' && /\b(environment|erosion|flood|deforestation|solution)\b/i.test(text)) {
      score += 4;
    }

    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const matchedItemEntries = unverifiedItemNumber
    ? subjectEntries.slice(0, 4) // Show honest possibilities instead of guessing ONE
    : scored.filter((s) => s.score > 0).map((s) => s.entry).slice(0, 2);

  const primaryItemEntry = unverifiedItemNumber
    ? null
    : matchedItemEntries[0] || (subjectEntries.length > 0 ? subjectEntries[0] : null);

  let needsPaperClarificationNote: string | null = null;
  if (unverifiedItemNumber && detectedItemNumber) {
    needsPaperClarificationNote = `${detectedSubject} ${detectedItemNumber} varies depending on the examination paper, school mock, assessment format (e.g., theory, practical, or scenario-based), or teacher's paper layout. Without seeing the actual item text, instructions, or paper format, I must NOT guess or claim one fixed official structure for ${detectedItemNumber}.`;
  }

  return {
    detectedSubject,
    detectedClassLevel,
    detectedItemNumber,
    unverifiedItemNumber,
    matchedItemEntries,
    primaryItemEntry,
    matchedRephrasingGroup,
    isMethodQuestion,
    hasScenarioText,
    needsPaperClarificationNote,
  };
}

/**
 * Formats retrieved Firestore `answeringTechniques` records as highest-priority RAG context.
 */
export function buildVerifiedTechniquesBlock(
  techniques: VerifiedTechniqueSnippet[] | undefined
): string {
  if (!techniques || techniques.length === 0) {
    return 'No custom verified answering-technique records matched this query in the Firestore database.';
  }
  const lines = techniques.slice(0, 5).map((t, i) => {
    const meta = [
      `Status: ${t.verificationStatus}`,
      t.itemNumber ? `Item: ${t.itemNumber}` : '',
      t.itemType ? `Item Type: ${t.itemType}` : '',
      t.assessmentFormat ? `Format: ${t.assessmentFormat}` : '',
      t.curriculumVersion ? `Curriculum: ${t.curriculumVersion}` : '',
      t.sourceDocument ? `Source: ${t.sourceDocument}${t.sourcePage ? ` (${t.sourcePage})` : ''}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    return `[TECHNIQUE #${i + 1}] ${t.subject} (${t.classLevel}) — Topic: ${t.topic} | Command: ${t.commandWord}
${meta}
${t.questionStructure ? `Question Structure: ${t.questionStructure}\n` : ''}Verified Answering Approach: ${t.answeringApproach}${t.commonMistakes ? `\nCommon Mistakes to Avoid: ${t.commonMistakes}` : ''}${t.markingGuide ? `\nMarking Considerations: ${t.markingGuide}` : ''}`;
  });
  return `VERIFIED SUBJECT ANSWERING DATABASE RECORDS (HIGHEST PRIORITY — use before general knowledge, while still adapting honestly to the exact question):\n${lines.join('\n\n')}`;
}

/**
 * Builds the complete prompt block injected into /api/tutor, /api/answering, and /api/uneb-master.
 */
export function buildItemIntelligencePromptBlock(opts: {
  questionText: string;
  selectedSubject: string;
  classLevel: string;
  marks?: number | null;
  hasImages?: boolean;
  verifiedTechniques?: VerifiedTechniqueSnippet[];
}): string {
  const analysis = analyzeExaminationItem({
    questionText: opts.questionText,
    selectedSubject: opts.selectedSubject,
    classLevel: opts.classLevel,
    marks: opts.marks,
    hasImages: opts.hasImages,
  });

  const sections: string[] = [];

  sections.push(`SUBJECT ITEM AND ANSWERING INTELLIGENCE ENGINE (9-STEP RECOGNITION WORKFLOW):
1. Subject identified: ${analysis.detectedSubject}
2. Class / Level: ${analysis.detectedClassLevel}
3. Item Number mentioned: ${analysis.detectedItemNumber || 'None specified'}
4. Item Type / Assessment Format: ${
    analysis.unverifiedItemNumber
      ? 'UNVERIFIED (item number given WITHOUT actual question text or paper format)'
      : analysis.primaryItemEntry
        ? `${analysis.primaryItemEntry.itemType} (${analysis.primaryItemEntry.assessmentFormat})`
        : 'Determine strictly from the question prompt'
  }
5. Command Word / Rephrasing Skill: ${
    analysis.matchedRephrasingGroup
      ? `${analysis.matchedRephrasingGroup.canonicalCommand} — ${analysis.matchedRephrasingGroup.skillTested}. Method: ${analysis.matchedRephrasingGroup.answeringMethod}`
      : 'Detect exact command word and equivalent teacher phrasing directly from the question.'
  }
6. Question Nature: ${analysis.isMethodQuestion ? 'Student is asking HOW to approach/structure an exam item.' : 'Student is asking to solve/explain/evaluate a specific question or scenario.'}`);

  // Anti-hallucination warning when item number is asked WITHOUT text/paper context
  if (analysis.unverifiedItemNumber && analysis.detectedItemNumber) {
    const possibleTypes = analysis.matchedItemEntries
      .map((e) => `- **${e.itemType}** (${e.assessmentFormat}): ${e.expectedAnswerStructure}`)
      .join('\n');
    sections.push(`CRITICAL HONESTY & ITEM-NUMBER SAFEGUARD (MUST FOLLOW):
- The user asked about **${analysis.detectedSubject} ${analysis.detectedItemNumber}** WITHOUT providing the actual question text, paper number, assessment format, or exam photo.
- **DO NOT** invent, guess, or falsely claim one fixed official NCDC/UNEB structure for "${analysis.detectedItemNumber}"! Different schools, mocks, sample papers, and paper numbers assign DIFFERENT item types to item numbers (e.g., Chemistry Item 1 is NOT always the same format as another paper's Item 1, and Item 1 must NEVER be assumed identical to Item 6!).
- In your response, clearly and honestly tell the student:
  1. Item structure for **${analysis.detectedSubject} ${analysis.detectedItemNumber}** depends on the specific paper, mock, or assessment format — you will not guess it as an official rule.
  2. Briefly outline the main **common ${analysis.detectedSubject} item types** (clearly marked as *general possibilities, not a fixed official ${analysis.detectedItemNumber} format*):
${possibleTypes}
  3. Politely invite the student to paste the exact question text, paper/section instructions, or upload a photo so you can give the EXACT answering structure for that item.`);
  } else if (analysis.primaryItemEntry) {
    const e = analysis.primaryItemEntry;
    sections.push(`SELECTED ITEM-TYPE ANSWERING METHODOLOGY (MATCHED — DO NOT USE A WRONG GENERIC TEMPLATE!):
- **Item Type:** ${e.itemType}
- **Assessment Format:** ${e.assessmentFormat} (${e.curriculumVersion})
- **What It Tests (Purpose):** ${e.purpose}
- **Expected Answer Structure:** ${e.expectedAnswerStructure}
- **Step-by-Step Procedure:**
${e.stepByStepProcedure.map((s) => `  - ${s}`).join('\n')}
- **Accurate Subject Terminology:** ${e.terminology.join(', ')}
- **Common Mistakes to Warn Against:** ${e.commonMistakes.join(' | ')}
- **Marking Considerations:** ${e.markingConsiderations}
- **Source / Verification:** ${e.sourceReference} [${e.verificationStatus}]${e.avoidGenericFormulaNote ? `\n- ${e.avoidGenericFormulaNote}` : ''}`);

    // If a second subtype also matches closely (e.g. mixed question), note it cleanly
    if (analysis.matchedItemEntries.length > 1) {
      const secondary = analysis.matchedItemEntries[1];
      sections.push(`SECONDARY MATCHED ITEM SUBTYPE (if part of the prompt involves this too):
- **${secondary.itemType}:** ${secondary.expectedAnswerStructure} (Apply ONLY to the sub-part that actually asks for it!)`);
    }
  }

  // Subject-specific Chemistry anti-forcing guardrail
  if (analysis.detectedSubject === 'Chemistry') {
    sections.push(`CHEMISTRY SPECIFIC ACCURACY RULE:
- NEVER force every Chemistry item into Observation → Inference → Explanation!
- Use Observation → Inference → Explanation ONLY when the task genuinely asks for experimental observations/inferences.
- For balanced equations, mole/titration calculations, substance-identification pairs, experimental planning, or everyday community scenario problems, strictly use the exact methodology matched to THAT task!`);
  }

  // CRE honesty guardrail
  if (analysis.detectedSubject === 'Christian Religious Education (CRE)') {
    sections.push(`CRE ACCURACY & SCENARIO INTEGRITY RULE:
- Preserve strong, compassionate, clear academic CRE explanations.
- NEVER fabricate Bible chapter/verse numbers or misquote Scripture. If exact verse numbering is uncertain, cite the biblical teaching/book/parable plainly.
- Distinguish biblical recall from Christian response to a scenario, moral evaluation, and modern Ugandan application.`);
  }

  // Verified Firestore answering techniques (highest priority RAG)
  if (opts.verifiedTechniques && opts.verifiedTechniques.length > 0) {
    sections.push(buildVerifiedTechniquesBlock(opts.verifiedTechniques));
  }

  // Teacher rephrasing note
  if (analysis.matchedRephrasingGroup) {
    sections.push(`EQUIVALENT QUESTION PHRASING DETECTED:
Notice that phrasings like ${analysis.matchedRephrasingGroup.equivalentPhrasings.slice(0, 4).map((p) => `"${p}"`).join(', ')} all test the same skill: **${analysis.matchedRephrasingGroup.skillTested}** (${analysis.matchedRephrasingGroup.canonicalCommand}). Conclusion required: ${analysis.matchedRephrasingGroup.needsConclusion ? 'YES' : 'Only if asked'}.`);
  }

  // 10-point internal quality control check
  sections.push(`FINAL 10-POINT ANSWER QUALITY CONTROL (silently verify EVERY point before replying):
${TEN_POINT_QUALITY_CHECKLIST.join('\n')}`);

  return sections.join('\n\n');
}
