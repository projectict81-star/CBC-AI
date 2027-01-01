export type TeachingBoardLayout =
  | 'horizontal'
  | 'cycle'
  | 'comparison'
  | 'timeline'
  | 'hierarchy'
  | 'formula'
  | 'table';

export type TeachingBoardStyle =
  | 'Auto (Best for Topic)'
  | 'Concept & Visual Diagram'
  | 'Formula & Calculation'
  | 'Process / Cycle'
  | 'Comparison & Contrast'
  | 'Timeline / Chronology'
  | 'Experiment / Practical'
  | 'Essay / Argument / Literature'
  | 'Classification / Concept Map'
  | 'Scenario & Problem-Solving';

export const TEACHING_BOARD_STYLES: TeachingBoardStyle[] = [
  'Auto (Best for Topic)',
  'Concept & Visual Diagram',
  'Formula & Calculation',
  'Process / Cycle',
  'Comparison & Contrast',
  'Timeline / Chronology',
  'Experiment / Practical',
  'Essay / Argument / Literature',
  'Classification / Concept Map',
  'Scenario & Problem-Solving',
];

export const COMMON_CBC_SUBJECTS: string[] = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Geography',
  'History & Political Education',
  'English Language',
  'Literature in English',
  'Christian Religious Education',
  'Islamic Religious Education',
  'Agriculture',
  'ICT',
  'Entrepreneurship',
  'Luganda',
  'Kiswahili',
  'Economics',
  'Integrated Science',
  'Social Studies',
];

export interface TeachingBoardStep {
  stepNumber: number;
  heading: string;
  boardText: string;
  formulaOrKeyRule: string;
  teacherExplanation: string;
}

export interface TeachingBoardDiagramNode {
  label: string;
  detail: string;
  connectorLabel: string;
  badge?: string;
}

export interface TeachingBoardDiagram {
  title: string;
  layout: TeachingBoardLayout;
  nodes: TeachingBoardDiagramNode[];
  formulaText?: string;
  comparisonLeftTitle?: string;
  comparisonRightTitle?: string;
  comparisonRows?: Array<{ aspect: string; left: string; right: string }>;
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface TeachingBoardLesson {
  title: string;
  learningOutcome: string;
  lessonStyle?: string;
  realLifeConnection?: string;
  keyTerms?: Array<{ term: string; meaning: string }>;
  commonMistakes?: string[];
  steps: TeachingBoardStep[];
  diagram: TeachingBoardDiagram;
  workedExample: {
    title?: string;
    formulaUsed?: string;
    problem: string;
    workingSteps: string[];
    finalAnswer: string;
  };
  quickCheck: {
    question: string;
    answerHint: string;
    expectedAnswer?: string;
  };
}

export interface LessonPreset {
  id: string;
  label: string;
  classLevel: string;
  subject: string;
  topic: string;
  style: TeachingBoardStyle;
  goal: string;
}

export const BOARD_LESSON_PRESETS: LessonPreset[] = [
  {
    id: 'physics-density',
    label: 'Physics · Density',
    classLevel: 'S1',
    subject: 'Physics',
    topic: 'Density',
    style: 'Formula & Calculation',
    goal: 'Explain density formula, SI units, measuring irregular solids, and worked numerical problems',
  },
  {
    id: 'math-quadratic',
    label: 'Math · Quadratics',
    classLevel: 'S4',
    subject: 'Mathematics',
    topic: 'Quadratic Equations',
    style: 'Formula & Calculation',
    goal: 'Show factoring and quadratic formula step by step with a Ugandan real-life word problem',
  },
  {
    id: 'bio-photosynthesis',
    label: 'Biology · Photosynthesis',
    classLevel: 'S3',
    subject: 'Biology',
    topic: 'Photosynthesis',
    style: 'Process / Cycle',
    goal: 'Show inputs, light & dark stages, balanced equation, and leaf adaptations',
  },
  {
    id: 'chem-acids-bases',
    label: 'Chemistry · Acids & Bases',
    classLevel: 'S3',
    subject: 'Chemistry',
    topic: 'Acids, Bases and Salts',
    style: 'Comparison & Contrast',
    goal: 'Compare acids and bases using indicators, reactions, pH scale, and everyday examples',
  },
  {
    id: 'hist-colonial',
    label: 'History · Colonial Rule',
    classLevel: 'S3',
    subject: 'History & Political Education',
    topic: 'Colonial Rule and Resistance in East Africa',
    style: 'Timeline / Chronology',
    goal: 'Map key events chronologically with causes, responses, and lessons for Uganda today',
  },
  {
    id: 'geo-wetlands',
    label: 'Geography · Wetlands',
    classLevel: 'S2',
    subject: 'Geography',
    topic: 'Wetland Conservation in Uganda',
    style: 'Scenario & Problem-Solving',
    goal: 'Show causes, impacts, and practical sustainable solutions in a structured summary table',
  },
  {
    id: 'cre-moral',
    label: 'CRE · Moral Choices',
    classLevel: 'S4',
    subject: 'Christian Religious Education',
    topic: 'Christian Ethics and Moral Decision-Making',
    style: 'Scenario & Problem-Solving',
    goal: 'Guide how to evaluate a real-life Ugandan moral dilemma using biblical values and reasoning',
  },
  {
    id: 'eng-essay',
    label: 'English · Essays',
    classLevel: 'S4',
    subject: 'English Language',
    topic: 'Argumentative Essay Structure',
    style: 'Essay / Argument / Literature',
    goal: 'Break down thesis, PEEL body paragraphs, counter-argument, and strong conclusion',
  },
];

export function suggestGoalForLesson(
  subject: string,
  style: TeachingBoardStyle,
  topic: string
): string {
  const cleanTopic = topic.trim() || 'this topic';
  const lowerSub = subject.toLowerCase();

  if (style === 'Formula & Calculation') {
    return `Explain the formula, SI units, rearrangements, and worked calculation steps for ${cleanTopic}`;
  }
  if (style === 'Process / Cycle') {
    return `Break down the stages, inputs, outputs, and visual sequence of ${cleanTopic}`;
  }
  if (style === 'Comparison & Contrast') {
    return `Compare similarities, key differences, and practical examples in ${cleanTopic}`;
  }
  if (style === 'Timeline / Chronology') {
    return `Present the chronological events, causes, turning points, and lasting impacts of ${cleanTopic}`;
  }
  if (style === 'Experiment / Practical') {
    return `Show apparatus, safety rules, step-by-step procedure, observations, and conclusion for ${cleanTopic}`;
  }
  if (style === 'Essay / Argument / Literature') {
    return `Outline structure, thesis ideas, supporting evidence, linking phrases, and model paragraphs for ${cleanTopic}`;
  }
  if (style === 'Classification / Concept Map') {
    return `Organise the main categories, branching sub-types, and defining traits of ${cleanTopic}`;
  }
  if (style === 'Scenario & Problem-Solving') {
    return `Explain key concepts, Ugandan real-life context, and a structured solution strategy for ${cleanTopic}`;
  }

  if (lowerSub.includes('math') || lowerSub.includes('physics')) {
    return `Explain core concepts, key formulas with SI units, a visual breakdown, and a worked example for ${cleanTopic}`;
  }
  if (lowerSub.includes('chem')) {
    return `Explain chemical principles, balanced equations, observations, and everyday Ugandan uses for ${cleanTopic}`;
  }
  if (lowerSub.includes('bio') || lowerSub.includes('agri')) {
    return `Explain mechanisms, diagrams, real-life Ugandan examples, and exam tips for ${cleanTopic}`;
  }
  if (lowerSub.includes('hist')) {
    return `Organise key events, causes, evidence, and present-day Ugandan significance for ${cleanTopic}`;
  }
  if (lowerSub.includes('geo')) {
    return `Explain physical and human factors, data/map clues, impacts, and solutions for ${cleanTopic}`;
  }
  if (lowerSub.includes('english') || lowerSub.includes('literature') || lowerSub.includes('luganda') || lowerSub.includes('kiswahili')) {
    return `Teach structure, vocabulary, clear examples, and common mistakes for ${cleanTopic}`;
  }
  if (lowerSub.includes('religious') || lowerSub.includes('cre') || lowerSub.includes('ire')) {
    return `Connect real-life moral scenarios, religious teachings, values, and practical action for ${cleanTopic}`;
  }
  return `Teach ${cleanTopic} step by step with a clear visual structure, worked example, and quick check`;
}

export function buildFallbackBoardLesson(
  classLevel: string,
  subject: string,
  topic: string,
  style: TeachingBoardStyle,
  goal: string
): TeachingBoardLesson {
  const s = subject.toLowerCase();
  const t = topic.toLowerCase();

  // 1. Physics: Density (matches user's exact screenshot & S1 CBC Physics)
  if (t.includes('density') && (s.includes('phys') || s.includes('sci'))) {
    return {
      title: `${classLevel} Physics: Density & Measurement`,
      learningOutcome:
        'Define density accurately, calculate mass, volume, or density in SI and g/cm³ units, and determine the density of regular and irregular solids.',
      lessonStyle: 'Formula & Calculation',
      realLifeConnection:
        'In Uganda, fuel quality inspectors test petrol and paraffin density, builders compare timber versus concrete, and boat makers on Lake Victoria use buoyant shapes with average density less than water (1,000 kg/m³).',
      keyTerms: [
        { term: 'Density (ρ)', meaning: 'Mass per unit volume of a substance.' },
        { term: 'Mass (m)', meaning: 'Amount of matter in a body, measured in kg or g using a beam/electronic balance.' },
        { term: 'Volume (V)', meaning: 'Space occupied by a substance, measured in m³, cm³, or litres.' },
        { term: 'Upthrust / Flotation', meaning: 'An object floats in water if its density is less than water (1 g/cm³ = 1,000 kg/m³).' },
      ],
      commonMistakes: [
        'Mixing units — for example dividing mass in grams by volume in m³ without converting first.',
        'Confusing the conversion: 1 g/cm³ = 1,000 kg/m³ (multiply by 1,000, NOT 100).',
        'Forgetting to subtract the initial water volume (V₁) from the final reading (V₂) when measuring irregular stones.',
      ],
      steps: [
        {
          stepNumber: 1,
          heading: 'Meaning of Density',
          boardText:
            '**Density** measures how tightly packed the particles (mass) of a substance are inside a given space (volume).\n\n- A small block of iron feels much heavier than the same size block of wood because iron has a **higher density**.\n- Density is a fixed property of a pure material at a given temperature.',
          formulaOrKeyRule: 'Density = Mass ÷ Volume  →  ρ = m / V',
          teacherExplanation:
            'Think of two identical jerricans: one filled with water and another with cooking oil or dry sand. Their volumes are equal, yet their masses differ because their densities are different.',
        },
        {
          stepNumber: 2,
          heading: 'Units & Essential Conversions',
          boardText:
            '- **SI Unit:** kilograms per cubic metre (**kg/m³**)\n- **Common Lab Unit:** grams per cubic centimetre (**g/cm³**)\n- **Conversion rule:**\n  - `g/cm³ → kg/m³`: multiply by **1,000**\n  - `kg/m³ → g/cm³`: divide by **1,000**\n- Reference: Density of pure water = **1 g/cm³** = **1,000 kg/m³**.',
          formulaOrKeyRule: '1 g/cm³ = 1,000 kg/m³   |   1 m³ = 1,000,000 cm³',
          teacherExplanation:
            'Always check that mass and volume match before dividing. If mass is in grams, use cm³; if mass is in kilograms, use m³.',
        },
        {
          stepNumber: 3,
          heading: 'Rearranging the Formula',
          boardText:
            'Use the density formula to solve for any missing quantity:\n\n1. **Finding Density:** `ρ = m / V`\n2. **Finding Mass:** `m = ρ × V`\n3. **Finding Volume:** `V = m / ρ`',
          formulaOrKeyRule: 'm = ρ × V   |   V = m ÷ ρ   |   ρ = m ÷ V',
          teacherExplanation:
            'Cover the letter you want to find: m sits at the top of the triangle, while ρ and V sit side by side at the bottom.',
        },
        {
          stepNumber: 4,
          heading: 'Measuring an Irregular Solid (Displacement Method)',
          boardText:
            '1. Measure the dry solid’s mass **m** using a beam balance.\n2. Pour water into a measuring cylinder and record initial volume **V₁** (read at the bottom of the meniscus).\n3. Gently lower the solid tied to a thin thread into the water and record new volume **V₂**.\n4. Find solid volume: **V = V₂ − V₁**.\n5. Calculate density: **ρ = m / (V₂ − V₁)**.',
          formulaOrKeyRule: 'V_solid = V₂ − V₁   →   ρ = m / (V₂ − V₁)',
          teacherExplanation:
            'Use a thin thread and lower the stone gently to prevent splashing out water, which would give a false lower reading for V₂.',
        },
        {
          stepNumber: 5,
          heading: 'Floating, Sinking & Real-Life Applications',
          boardText:
            '- If **ρ_object < ρ_liquid**, the object **floats** (e.g., dry wood, cork, ice on water).\n- If **ρ_object > ρ_liquid**, the object **sinks** (e.g., stone, iron nail).\n- Used to identify pure metals, test milk/fuel adulteration, and design ships and submarines.',
          formulaOrKeyRule: 'ρ_object < 1 g/cm³ ⇒ floats in pure water',
          teacherExplanation:
            'A steel ship floats even though solid steel sinks because its hollow shape traps air, making its *average* density less than that of water.',
        },
      ],
      diagram: {
        title: 'Density Formula & Variable Breakdown',
        layout: 'formula',
        formulaText: 'ρ = m ÷ V',
        nodes: [
          { label: 'ρ (Density)', detail: 'SI: kg/m³ · Lab: g/cm³', connectorLabel: '=', badge: 'ρ = m / V' },
          { label: 'm (Mass)', detail: 'Measure on balance (kg or g)', connectorLabel: '÷', badge: 'm = ρ × V' },
          { label: 'V (Volume)', detail: 'L×W×H or V₂ − V₁ (m³ or cm³)', connectorLabel: '', badge: 'V = m / ρ' },
        ],
      },
      workedExample: {
        title: 'Finding the Density of a Stone (Displacement Method)',
        formulaUsed: 'ρ = m / (V₂ − V₁)',
        problem:
          'A student in Kampala measures a stone’s mass as 150 g. When lowered into a measuring cylinder containing 40 cm³ of water, the water level rises to 100 cm³. Calculate the density of the stone in g/cm³ and kg/m³.',
        workingSteps: [
          'List given values: mass m = 150 g, initial volume V₁ = 40 cm³, final volume V₂ = 100 cm³.',
          'Find volume of the stone: V = V₂ − V₁ = 100 − 40 = 60 cm³.',
          'Apply formula: ρ = m / V = 150 g ÷ 60 cm³ = 2.5 g/cm³.',
          'Convert to SI units: 2.5 × 1,000 = 2,500 kg/m³.',
        ],
        finalAnswer: '2.5 g/cm³ (or 2,500 kg/m³)',
      },
      quickCheck: {
        question:
          'A rectangular block of wood has mass 400 g and volume 500 cm³. Calculate its density in g/cm³ and state whether it floats or sinks in pure water.',
        answerHint: 'Divide mass (400 g) by volume (500 cm³), then compare your answer with water (1 g/cm³).',
        expectedAnswer: 'ρ = 400 / 500 = 0.8 g/cm³. Because 0.8 g/cm³ < 1.0 g/cm³, the block floats in water.',
      },
    };
  }

  // 2. Mathematics: Quadratic Equations
  if (t.includes('quadratic') || (s.includes('math') && t.includes('equation'))) {
    return {
      title: `${classLevel} Mathematics: Quadratic Equations`,
      learningOutcome:
        'Recognise standard quadratic form ax² + bx + c = 0, identify coefficients a, b, c, and solve using factorisation or the quadratic formula.',
      lessonStyle: 'Formula & Calculation',
      realLifeConnection:
        'Quadratic equations model rectangular garden fencing areas, ball trajectories in sports, and business profit curves where revenue depends on price changes.',
      keyTerms: [
        { term: 'Standard Form', meaning: 'ax² + bx + c = 0 where a ≠ 0.' },
        { term: 'Roots / Solutions', meaning: 'Values of x that make the quadratic expression equal zero.' },
        { term: 'Discriminant (b² − 4ac)', meaning: 'Tells whether there are 2 real roots (>0), 1 repeated root (=0), or no real roots (<0).' },
      ],
      commonMistakes: [
        'Forgetting to rearrange the equation so the right-hand side is 0 before identifying a, b, and c.',
        'Dropping the negative sign on b or c when substituting into the quadratic formula.',
        'Dividing both sides by x and accidentally losing the root x = 0.',
      ],
      steps: [
        {
          stepNumber: 1,
          heading: 'Standard Form',
          boardText: 'Every quadratic equation can be written as:\n\n`ax² + bx + c = 0` (where `a ≠ 0`).\n\nAlways move all terms to one side first so the other side equals **0**.',
          formulaOrKeyRule: 'ax² + bx + c = 0',
          teacherExplanation: 'Identify a (coefficient of x²), b (coefficient of x), and c (constant number) including their signs.',
        },
        {
          stepNumber: 2,
          heading: 'Method 1: Factorisation',
          boardText: 'Find two numbers **p** and **q** such that:\n- `p × q = a × c`\n- `p + q = b`\n\nSplit the middle term, factor in pairs, then set each bracket to zero.',
          formulaOrKeyRule: 'If (x − r₁)(x − r₂) = 0, then x = r₁ or x = r₂',
          teacherExplanation: 'Factorisation is fastest when the roots are simple integers or fractions.',
        },
        {
          stepNumber: 3,
          heading: 'Method 2: The Quadratic Formula',
          boardText: 'When factoring is not obvious, apply the quadratic formula directly using a, b, and c:',
          formulaOrKeyRule: 'x = (−b ± √(b² − 4ac)) / (2a)',
          teacherExplanation: 'Compute b² − 4ac inside the square root carefully before splitting into + and − solutions.',
        },
        {
          stepNumber: 4,
          heading: 'Checking Solutions',
          boardText: 'Substitute each root back into the **original** equation. For word problems involving length, time, or people, reject physically impossible negative answers.',
          formulaOrKeyRule: 'Verify both roots & check context units',
          teacherExplanation: 'In real-life garden or area problems, a negative length must be rejected explicitly with a brief reason.',
        },
      ],
      diagram: {
        title: 'Quadratic Formula Components',
        layout: 'formula',
        formulaText: 'x = (−b ± √(b² − 4ac)) ÷ 2a',
        nodes: [
          { label: 'a', detail: 'Coefficient of x² (a ≠ 0)', connectorLabel: '', badge: 'Leading' },
          { label: 'b', detail: 'Coefficient of x (keep sign!)', connectorLabel: '', badge: 'Linear' },
          { label: 'c', detail: 'Constant term (keep sign!)', connectorLabel: '', badge: 'Constant' },
        ],
      },
      workedExample: {
        title: 'Garden Dimension Problem',
        formulaUsed: 'Factorisation: p·q = c, p + q = b',
        problem: 'Solve x² − 5x + 6 = 0.',
        workingSteps: [
          'Identify a = 1, b = −5, c = 6.',
          'Find two numbers that multiply to +6 and add to −5: −2 and −3.',
          'Factorise: (x − 2)(x − 3) = 0.',
          'Set each bracket to zero: x − 2 = 0 or x − 3 = 0.',
        ],
        finalAnswer: 'x = 2 or x = 3',
      },
      quickCheck: {
        question: 'Solve x² − 7x + 12 = 0.',
        answerHint: 'Find two numbers multiplying to +12 and adding to −7.',
        expectedAnswer: '(x − 3)(x − 4) = 0 ⇒ x = 3 or x = 4.',
      },
    };
  }

  // 3. Biology: Photosynthesis
  if (t.includes('photosynthesis')) {
    return {
      title: `${classLevel} Biology: Photosynthesis`,
      learningOutcome:
        'Describe the raw materials, conditions, light-dependent and light-independent stages, equation, and importance of photosynthesis in ecosystems.',
      lessonStyle: 'Process / Cycle',
      realLifeConnection:
        'Ugandan farmers space maize and beans carefully and control weeds so crops capture enough sunlight, water, and carbon dioxide to build starch and higher yields.',
      keyTerms: [
        { term: 'Chlorophyll', meaning: 'Green pigment in chloroplasts that traps sunlight energy.' },
        { term: 'Stomata', meaning: 'Microscopic pores on leaf surfaces that allow CO₂ in and O₂ out.' },
        { term: 'Limiting Factor', meaning: 'The factor in shortest supply (light, CO₂, or temperature) slowing the rate.' },
      ],
      commonMistakes: [
        'Confusing photosynthesis (makes glucose, stores energy) with respiration (breaks glucose down, releases energy).',
        'Forgetting to write sunlight and chlorophyll above/below the arrow in the equation.',
      ],
      steps: [
        {
          stepNumber: 1,
          heading: 'Definition & Overall Equation',
          boardText:
            '**Photosynthesis** is the process by which green plants make glucose (organic food) from carbon dioxide and water using sunlight energy trapped by chlorophyll.\n\n**Word equation:**\nCarbon dioxide + Water → Glucose + Oxygen',
          formulaOrKeyRule: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ (light, chlorophyll)',
          teacherExplanation: 'Oxygen is released as a useful by-product that animals and humans depend on for respiration.',
        },
        {
          stepNumber: 2,
          heading: 'Raw Materials & Conditions',
          boardText:
            '- **Carbon dioxide (CO₂):** enters leaves through stomata by diffusion.\n- **Water (H₂O):** absorbed from soil by root hairs and carried through xylem.\n- **Sunlight:** energy source.\n- **Chlorophyll:** absorbs light inside chloroplasts.',
          formulaOrKeyRule: 'Inputs: CO₂ + H₂O | Conditions: Light + Chlorophyll',
          teacherExplanation: 'If even one condition is missing, a green plant cannot produce starch in its leaves.',
        },
        {
          stepNumber: 3,
          heading: 'Two Main Stages',
          boardText:
            '1. **Light-dependent stage (grana):** Light splits water (photolysis) into hydrogen and oxygen gas; ATP is formed.\n2. **Light-independent / Dark stage (stroma):** Hydrogen combines with CO₂ using ATP to form glucose, later stored as starch.',
          formulaOrKeyRule: 'Stage 1: Photolysis → O₂ + H | Stage 2: CO₂ + H → Glucose',
          teacherExplanation: 'The dark stage does not require darkness—it simply uses energy carried from the light stage rather than light directly.',
        },
      ],
      diagram: {
        title: 'Photosynthesis Process Flow',
        layout: 'horizontal',
        nodes: [
          { label: 'Raw Materials', detail: 'CO₂ (stomata) + H₂O (xylem)', connectorLabel: 'enters leaf' },
          { label: 'Light Stage', detail: 'Chlorophyll splits H₂O → O₂ + H', connectorLabel: 'ATP + H' },
          { label: 'Dark Stage', detail: 'CO₂ reduced to Glucose (C₆H₁₂O₆)', connectorLabel: 'stored as' },
          { label: 'Products Used', detail: 'Starch, respiration, O₂ released', connectorLabel: '' },
        ],
      },
      workedExample: {
        title: 'Testing a Leaf for Starch',
        problem: 'Explain why a potted plant is kept in a dark cupboard for 48 hours before testing a leaf for starch.',
        workingSteps: [
          'In darkness, photosynthesis stops because no light is available.',
          'The plant continues respiring and uses up previously stored starch in the leaves.',
          'This destarches the leaf so any starch found afterward came only from the experiment.',
        ],
        finalAnswer: 'To destarch the leaves so results reflect only the new experiment.',
      },
      quickCheck: {
        question: 'Which gas is released during the light stage of photosynthesis, and from which molecule does it come?',
        answerHint: 'Recall what happens during photolysis inside the chloroplast.',
        expectedAnswer: 'Oxygen gas (O₂), produced from the splitting of water (H₂O) molecules.',
      },
    };
  }

  // 4. Chemistry: Acids, Bases & Salts
  if (t.includes('acid') || t.includes('base') || t.includes('salt')) {
    return {
      title: `${classLevel} Chemistry: Acids, Bases & Salts`,
      learningOutcome:
        'Distinguish acids and bases using indicators, pH values, ions in aqueous solution, and neutralization reactions.',
      lessonStyle: 'Comparison & Contrast',
      realLifeConnection:
        'Ugandan farmers apply agricultural lime (a base) to neutralise acidic soils, while anti-acid tablets relieve excess stomach hydrochloric acid.',
      keyTerms: [
        { term: 'Acid', meaning: 'A substance that releases hydrogen ions (H⁺) in water (pH < 7).' },
        { term: 'Base / Alkali', meaning: 'A substance that reacts with an acid to form salt and water; alkalis dissolve to release OH⁻ ions (pH > 7).' },
        { term: 'Neutralisation', meaning: 'Reaction between an acid and a base producing a salt and water only.' },
      ],
      commonMistakes: [
        'Saying all bases are alkalis — only *soluble* bases are alkalis.',
        'Forgetting to balance equations and include state symbols where asked.',
      ],
      steps: [
        {
          stepNumber: 1,
          heading: 'Identifying Acids & Bases',
          boardText:
            'Acids have **pH 1–6** and turn blue litmus **red**. Bases/alkalis have **pH 8–14** and turn red litmus **blue**. Pure water is neutral (**pH 7**).',
          formulaOrKeyRule: 'pH < 7: Acid | pH = 7: Neutral | pH > 7: Alkali',
          teacherExplanation: 'Universal indicator gives a full colour range from red (strong acid) through green (neutral) to purple (strong alkali).',
        },
        {
          stepNumber: 2,
          heading: 'Neutralisation Reaction',
          boardText: 'Mixing an acid with a base/alkali cancels out excess H⁺ and OH⁻ ions:\n\n`HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)`',
          formulaOrKeyRule: 'Acid + Base → Salt + Water',
          teacherExplanation: 'This single ionic equation (H⁺ + OH⁻ → H₂O) underpins all acid–alkali neutralisations.',
        },
      ],
      diagram: {
        title: 'Acids vs Alkalis Side-by-Side',
        layout: 'comparison',
        comparisonLeftTitle: 'Acids (e.g., HCl, H₂SO₄, Lemon)',
        comparisonRightTitle: 'Alkalis (e.g., NaOH, Limewater)',
        comparisonRows: [
          { aspect: 'Ions in water', left: 'Hydrogen ions (H⁺)', right: 'Hydroxide ions (OH⁻)' },
          { aspect: 'pH Range', left: 'Below 7 (1–6)', right: 'Above 7 (8–14)' },
          { aspect: 'Litmus Test', left: 'Blue litmus → Red', right: 'Red litmus → Blue' },
          { aspect: 'Everyday Example', left: 'Citric acid, vinegar', right: 'Soap, baking soda, lime' },
        ],
        nodes: [
          { label: 'Acids', detail: 'H⁺ ions, pH < 7, blue→red', connectorLabel: 'neutralise' },
          { label: 'Alkalis', detail: 'OH⁻ ions, pH > 7, red→blue', connectorLabel: '' },
        ],
      },
      workedExample: {
        title: 'Treating Acidic Soil',
        problem: 'A farmer tests garden soil and records pH 4.8. Explain what type of substance should be added and why.',
        workingSteps: [
          'pH 4.8 is below 7, meaning the soil is too acidic for many crops.',
          'Add a mild base such as agricultural lime (calcium hydroxide / calcium carbonate).',
          'Neutralisation raises soil pH closer to neutral (6.0–7.0), improving nutrient uptake.',
        ],
        finalAnswer: 'Add agricultural lime (a base) to neutralise excess soil acidity.',
      },
      quickCheck: {
        question: 'Complete the word equation: Sulphuric acid + Sodium hydroxide → ?',
        answerHint: 'Acid + Alkali forms a salt and water.',
        expectedAnswer: 'Sodium sulphate + Water.',
      },
    };
  }

  // 5. Universal Dynamic Fallback Lesson tailored to ANY subject/topic/style
  const inferredLayout: TeachingBoardLayout =
    style === 'Formula & Calculation' || s.includes('phys') || s.includes('math')
      ? 'formula'
      : style === 'Comparison & Contrast'
        ? 'comparison'
        : style === 'Timeline / Chronology' || s.includes('hist')
          ? 'timeline'
          : style === 'Classification / Concept Map' || style === 'Essay / Argument / Literature'
            ? 'hierarchy'
            : style === 'Process / Cycle' || s.includes('bio')
              ? 'horizontal'
              : 'table';

  const cleanTopic = topic.trim() || 'Key Topic';
  const cleanSubject = subject.trim() || 'General CBC';
  const cleanGoal = goal.trim() || suggestGoalForLesson(cleanSubject, style, cleanTopic);

  return {
    title: `${classLevel} ${cleanSubject}: ${cleanTopic}`,
    learningOutcome: `Understand the core principles of ${cleanTopic}, apply them accurately in Ugandan CBC scenarios, and structure clear full-credit examination answers.`,
    lessonStyle: style === 'Auto (Best for Topic)' ? cleanSubject : style,
    realLifeConnection: `Think about where ${cleanTopic} appears in daily Ugandan life—at home, in local markets, farming, community health, schools, or digital technology.`,
    keyTerms: [
      { term: cleanTopic, meaning: `Core curriculum topic studied in ${classLevel} ${cleanSubject}.` },
      { term: 'Command Word', meaning: 'Action verb (State, Describe, Explain, Calculate, Evaluate) deciding how deep your answer must be.' },
      { term: 'Context Link', meaning: 'Always tie your answer back to facts, names, or data in the scenario.' },
    ],
    commonMistakes: [
      'Giving memorised definitions without connecting them to the scenario given.',
      'Leaving out units, balanced equations, dates, or clear supporting reasons.',
      'Stopping early when a question asks you to Explain, Analyse, or Justify.',
    ],
    steps: [
      {
        stepNumber: 1,
        heading: 'Core Idea & Context',
        boardText: `**Topic:** ${cleanTopic} (${classLevel} ${cleanSubject})\n\n**Lesson Focus:** ${cleanGoal}\n\nStart by defining **${cleanTopic}** accurately in one or two crisp sentences before expanding into details.`,
        formulaOrKeyRule: 'Identify concept → Link to scenario → Support with evidence',
        teacherExplanation: 'This built-in offline study framework helps you structure any lesson even without a live AI connection.',
      },
      {
        stepNumber: 2,
        heading: 'Key Principles / Steps / Evidence',
        boardText: `- Break **${cleanTopic}** into 3–4 logical parts (causes & effects, formula steps, comparisons, or stages).\n- Highlight technical terms, units, or key examples examiners reward.\n- Note how each part connects to the next.`,
        formulaOrKeyRule: 'Point + Reason/Mechanism + Example/Evidence',
        teacherExplanation: 'Clear structure earns marks quickly because examiners can immediately see your reasoning.',
      },
      {
        stepNumber: 3,
        heading: 'Applying in Ugandan CBC Examinations',
        boardText: `When answering a scenario item on **${cleanTopic}**:\n1. Read the prompt twice and underline facts or values.\n2. Match your depth to the command word and marks.\n3. Give a realistic, justified recommendation when asked.`,
        formulaOrKeyRule: 'Check command word · Show working · State units/conclusions',
        teacherExplanation: 'Connect the app to the live backend server whenever you want a custom AI-generated chalkboard lesson tailored to this exact topic.',
      },
    ],
    diagram:
      inferredLayout === 'formula'
        ? {
            title: `Structured Problem-Solving Map for ${cleanTopic}`,
            layout: 'formula',
            formulaText: 'Given Data → Correct Formula → Units',
            nodes: [
              { label: '1. Given Values', detail: 'List quantities in SI units', connectorLabel: '→', badge: 'Extract' },
              { label: '2. Governing Rule', detail: 'Write formula before numbers', connectorLabel: '→', badge: 'Model' },
              { label: '3. Solve & Check', detail: 'Intermediate steps + final unit', connectorLabel: '', badge: 'Verify' },
            ],
          }
        : inferredLayout === 'timeline'
          ? {
              title: `Chronological Analysis Guide: ${cleanTopic}`,
              layout: 'timeline',
              nodes: [
                { label: 'Background', detail: 'Conditions before the event', connectorLabel: '', badge: 'Phase 1' },
                { label: 'Key Events', detail: 'Main turning points & actors', connectorLabel: '', badge: 'Phase 2' },
                { label: 'Responses', detail: 'How communities & leaders reacted', connectorLabel: '', badge: 'Phase 3' },
                { label: 'Lasting Impact', detail: 'Relevance to Uganda today', connectorLabel: '', badge: 'Phase 4' },
              ],
            }
          : inferredLayout === 'comparison'
            ? {
                title: `Comparison Matrix: ${cleanTopic}`,
                layout: 'comparison',
                comparisonLeftTitle: 'Aspect A / Strengths',
                comparisonRightTitle: 'Aspect B / Limitations',
                comparisonRows: [
                  { aspect: 'Definition / Role', left: 'Core identifying trait', right: 'Contrasting trait' },
                  { aspect: 'Mechanism / Effect', left: 'Primary outcome', right: 'Alternative outcome' },
                  { aspect: 'Ugandan Example', left: 'Local positive case', right: 'Local challenge/contrast' },
                ],
                nodes: [
                  { label: 'Aspect A', detail: 'Define & give evidence', connectorLabel: 'vs' },
                  { label: 'Aspect B', detail: 'Compare on same criteria', connectorLabel: '' },
                ],
              }
            : inferredLayout === 'hierarchy'
              ? {
                  title: `Concept Breakdown: ${cleanTopic}`,
                  layout: 'hierarchy',
                  nodes: [
                    { label: cleanTopic, detail: 'Central theme / thesis', connectorLabel: '' },
                    { label: 'Core Point 1', detail: 'Definition + evidence', connectorLabel: '' },
                    { label: 'Core Point 2', detail: 'Explanation + example', connectorLabel: '' },
                    { label: 'Core Point 3', detail: 'Application / evaluation', connectorLabel: '' },
                  ],
                }
              : inferredLayout === 'table'
                ? {
                    title: `CBC Study Framework: ${cleanTopic}`,
                    layout: 'table',
                    tableHeaders: ['Dimension', 'What to Include', 'Exam Tip'],
                    tableRows: [
                      ['Key Concept', `Accurate meaning of ${cleanTopic}`, 'Use subject terminology'],
                      ['Evidence / Cause', 'Why or how it happens', 'Use linking words (because, therefore)'],
                      ['Application', 'Ugandan real-life solution', 'Keep advice practical & specific'],
                    ],
                    nodes: [
                      { label: 'Concept', detail: 'Accurate definition', connectorLabel: '→' },
                      { label: 'Evidence', detail: 'Clear reasoning', connectorLabel: '→' },
                      { label: 'Application', detail: 'Local context', connectorLabel: '' },
                    ],
                  }
                : {
                    title: `Step-by-Step Flow: ${cleanTopic}`,
                    layout: 'horizontal',
                    nodes: [
                      { label: '1. Identify', detail: 'Read scenario & facts', connectorLabel: 'then' },
                      { label: '2. Explain', detail: 'Apply curriculum rule', connectorLabel: 'then' },
                      { label: '3. Apply', detail: 'Solve with evidence', connectorLabel: 'then' },
                      { label: '4. Conclude', detail: 'Verify units / answer', connectorLabel: '' },
                    ],
                  },
    workedExample: {
      title: `How to Frame a Full-Credit Answer on ${cleanTopic}`,
      problem: `Describe one practical Ugandan scenario involving ${cleanTopic} and explain how to address it effectively.`,
      workingSteps: [
        `Identify the main principle from ${cleanSubject} relevant to ${cleanTopic}.`,
        'Explain the cause-and-effect link clearly using accurate subject terminology.',
        'Connect directly to a realistic Ugandan home, school, farm, or community setting.',
        'Finish with a justified conclusion or properly checked result with units.',
      ],
      finalAnswer: 'A structured response linking concept → reasoning → scenario evidence → practical conclusion.',
    },
    quickCheck: {
      question: `In your own words, state one key principle of ${cleanTopic} and one real-life example in Uganda.`,
      answerHint: 'Write a clear definition/rule first, then add one concrete everyday example.',
      expectedAnswer: `Any accurate definition of ${cleanTopic} paired with a relevant Ugandan application.`,
    },
  };
}
