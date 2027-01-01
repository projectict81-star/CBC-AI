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

import type { StepVisualHint } from '../components/StepIllustration';

export interface TeachingBoardStep {
  stepNumber: number;
  heading: string;
  boardText: string;
  formulaOrKeyRule: string;
  teacherExplanation: string;
  visualHint?: StepVisualHint;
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
            '**Density** tells you how tightly packed the matter (mass) inside a substance is compared to the space (volume) it takes up.\n\n- **Imagine** holding a small iron stone in one hand and a big piece of dry wood of the **exact same size** in the other. The iron feels much heavier because its particles are packed much more tightly together.\n- Because the amount of space is the same, **more packed mass = higher density**.\n- Density depends on the **material itself**, not how big the piece is. A tiny drop of pure water and a full 20-litre jerrican of pure water have the **same density** (1 g/cm³).',
          formulaOrKeyRule: 'Density = Mass ÷ Volume   →   ρ = m / V',
          teacherExplanation:
            'Think of two identical 20-litre jerricans: one filled with water and another filled with cooking oil or dry sand. They take up the exact same space (volume), yet the sand jerrican is hardest to lift because sand has the highest density, water is in the middle, and oil is lightest (lowest density).',
          visualHint: 'density-particles',
        },
        {
          stepNumber: 2,
          heading: 'Units & Essential Conversions',
          boardText:
            'Always keep mass and volume units matched as a **pair**:\n\n- **Lab pair:** mass in **grams (g)** with volume in **cm³** → density in **g/cm³**\n- **SI standard pair:** mass in **kilograms (kg)** with volume in **m³** → density in **kg/m³**\n\n**How to convert between them (memorise this!):**\n- `g/cm³ → kg/m³`: **multiply by 1,000** (e.g. `2.5 g/cm³ × 1,000 = 2,500 kg/m³`)\n- `kg/m³ → g/cm³`: **divide by 1,000** (e.g. `800 kg/m³ ÷ 1,000 = 0.8 g/cm³`)\n\n**Why 1,000?** Because `1 kg = 1,000 g` AND `1 m³ = 1,000,000 cm³`. Dividing `1,000,000 ÷ 1,000` leaves **1,000**!',
          formulaOrKeyRule: '1 g/cm³ = 1,000 kg/m³   |   Water = 1 g/cm³ = 1,000 kg/m³',
          teacherExplanation:
            'If a question gives mass in grams and volume in cm³, calculate in g/cm³ first — it is cleaner and prevents silly zero mistakes. Only multiply by 1,000 at the end if the question asks for kg/m³.',
          visualHint: 'density-units',
        },
        {
          stepNumber: 3,
          heading: 'Rearranging the Formula',
          boardText:
            'Sometimes a question gives you **density** and asks for **mass** or **volume**. Use the Density Triangle below:\n\n1. **To find Density (ρ):** cover `ρ` → `m` is above `V`, so **`ρ = m ÷ V`**\n2. **To find Mass (m):** cover `m` → `ρ` and `V` are side by side, so **`m = ρ × V`**\n3. **To find Volume (V):** cover `V` → `m` is above `ρ`, so **`V = m ÷ ρ`**',
          formulaOrKeyRule: 'm = ρ × V   |   V = m ÷ ρ   |   ρ = m ÷ V',
          teacherExplanation:
            'Quick check so you never mix them up: mass (m) is always the top number in the triangle. Example: if density is 2 g/cm³ and volume is 5 cm³, mass must be 2 × 5 = 10 g (every single cm³ weighs 2 g!).',
          visualHint: 'density-triangle',
        },
        {
          stepNumber: 4,
          heading: 'Measuring an Irregular Solid (Displacement Method)',
          boardText:
            'For a neat box (regular solid), measure `Volume = Length × Width × Height`. But how do you measure a bumpy **stone**? Use **water displacement**:\n\n1. Weigh the **dry** stone first on a beam balance to get mass **m**.\n2. Pour water into a measuring cylinder and read initial volume **V₁** at the **bottom of the meniscus** (eye level).\n3. Tie a thin thread to the stone and **gently** lower it until fully covered — read new volume **V₂**.\n4. Subtract to get stone volume only: **`V = V₂ − V₁`**.\n5. Divide mass by stone volume: **`ρ = m ÷ (V₂ − V₁)`**.',
          formulaOrKeyRule: 'V_stone = V₂ − V₁   →   ρ = m ÷ (V₂ − V₁)',
          teacherExplanation:
            'We weigh the stone BEFORE putting it in water because wet stone carries extra water drops that make mass look bigger than it really is. And we lower gently so no water splashes out.',
          visualHint: 'displacement-cylinder',
        },
        {
          stepNumber: 5,
          heading: 'Floating, Sinking & Real-Life Applications',
          boardText:
            'Compare the object’s density with the **liquid’s density** (pure water = **1.0 g/cm³**):\n\n- **Floats:** if `ρ_object < ρ_liquid` (e.g., dry wood `0.8 g/cm³`, cooking oil `0.9 g/cm³`, ice `0.92 g/cm³` float on water).\n- **Sinks:** if `ρ_object > ρ_liquid` (e.g., stone `2.5 g/cm³`, iron nail `7.8 g/cm³` sink in water).\n\n**Why does a big steel ship float on Lake Victoria?** Because the ship is **hollow** and full of air! Its *average* density (steel + air ÷ huge total volume) is **less than 1.0 g/cm³**.',
          formulaOrKeyRule: 'ρ_object < 1.0 g/cm³ ⇒ floats   |   ρ_object > 1.0 g/cm³ ⇒ sinks',
          teacherExplanation:
            'That is also why a heavy solid iron ball sinks instantly, yet the same mass of iron shaped like a wide bowl floats easily.',
          visualHint: 'floating-sinking',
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
          visualHint: 'quadratic-parabola',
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
          visualHint: 'photosynthesis-leaf',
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
          visualHint: 'ph-scale',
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

/**
 * Smart offline / static-host lesson Q&A helper so the "Ask a Question" section
 * on the Teaching Board ALWAYS answers students clearly even without a live backend.
 */
export function answerBoardQuestionLocally(params: {
  question: string;
  lesson: TeachingBoardLesson;
  activeStep: TeachingBoardStep | undefined;
  subject: string;
  topic: string;
}): string {
  const q = params.question.toLowerCase().trim();
  const { lesson, activeStep, topic } = params;
  const isDensity = topic.toLowerCase().includes('density');

  if (isDensity) {
    if (q.includes('1000') || q.includes('1,000') || q.includes('convert') || q.includes('unit')) {
      return `**Why do we multiply by 1,000 when changing g/cm³ to kg/m³?**\n\nLook at both units separately:\n- \`1 kg = 1,000 g\`\n- \`1 m = 100 cm\`, so \`1 m³ = 100 × 100 × 100 = 1,000,000 cm³\`.\n\nIf **1 cm³** of water has mass **1 g**, then a giant **1 m³** tank (1,000,000 cm³) holds **1,000,000 g** of water. Divide by 1,000 to change grams to kilograms: **1,000,000 ÷ 1,000 = 1,000 kg**!\n\n- **g/cm³ → kg/m³:** multiply by **1,000**\n- **kg/m³ → g/cm³:** divide by **1,000**\n- Example: \`2.5 g/cm³ = 2,500 kg/m³\`.`;
    }
    if (q.includes('ship') || q.includes('boat') || q.includes('float') || q.includes('sink')) {
      return `**Why does a steel ship float when a small stone or iron nail sinks?**\n\nFloating depends on **average density**, not just the material:\n- A solid stone has no trapped air → its density (about **2.5 g/cm³**) is **greater** than water (**1.0 g/cm³**), so it sinks.\n- A ship is shaped like a big **hollow bowl** filled mostly with **air**. Air makes the total volume huge while keeping mass relatively small, so **average density = total mass ÷ total volume < 1.0 g/cm³** — it floats!`;
    }
    if (q.includes('v1') || q.includes('v2') || q.includes('stone') || q.includes('cylinder') || q.includes('displace') || q.includes('irregular')) {
      return `**How does V₁ and V₂ find the stone’s volume?**\n\n- **V₁** is the water level **before** putting the stone in (e.g., \`40 cm³\`).\n- **V₂** is the water level **after** lowering the stone completely under water (e.g., \`100 cm³\`).\n- The stone pushes water up by its own exact size, so **Volume of stone = V₂ − V₁** (\`100 − 40 = 60 cm³\`).\n- Tip: Read at the **bottom of the curved meniscus** at eye level and weigh the stone while **dry**!`;
    }
    if (q.includes('rearrange') || q.includes('triangle') || q.includes('find mass') || q.includes('find volume')) {
      return `**Easy way to rearrange the density formula:**\n\nPut **m** on top, and **ρ** and **V** side by side at the bottom:\n- Want **density (ρ)**? \`ρ = m ÷ V\`\n- Want **mass (m)**? \`m = ρ × V\`\n- Want **volume (V)**? \`V = m ÷ ρ\`\n\n**Quick test:** If oil has density \`0.8 g/cm³\` and volume \`10 cm³\`, mass = \`0.8 × 10 = 8 g\`.`;
    }
    if (q.includes('mass') && q.includes('volume')) {
      return `**Mass vs Volume vs Density (simple picture):**\n\n- **Mass (m):** how much *stuff* is inside (measured on a balance in g or kg).\n- **Volume (V):** how much *space* it takes up (cm³, m³, or litres).\n- **Density (ρ):** how *tightly packed* the mass is inside each unit of space (\`ρ = m ÷ V\`).`;
    }
  }

  if (q.includes('simple') || q.includes('simpler') || q.includes('don’t understand') || q.includes("don't understand") || q.includes('confused')) {
    if (activeStep) {
      return `**Let’s simplify Step ${activeStep.stepNumber}: ${activeStep.heading}**\n\nIn the simplest words:\n${activeStep.teacherExplanation}\n\n**One rule to remember:** \`${activeStep.formulaOrKeyRule}\`\n\nRead just that single rule aloud, look at the diagram above, and ask me if any word inside it still feels tricky!`;
    }
  }

  if (q.includes('mistake') || q.includes('wrong') || q.includes('lose mark')) {
    const mistakes = lesson.commonMistakes?.length
      ? lesson.commonMistakes.map((m) => `- ${m}`).join('\n')
      : '- Always double-check units, definitions, and link back to the scenario.';
    return `**Common mistakes to avoid on ${lesson.title}:**\n\n${mistakes}`;
  }

  if (q.includes('example') || q.includes('worked') || q.includes('how to solve')) {
    const ws = lesson.workedExample.workingSteps.map((s, i) => `${i + 1}. ${s}`).join('\n');
    return `**Worked Example — ${lesson.workedExample.title || topic}:**\n\n*Problem:* ${lesson.workedExample.problem}\n\n${ws}\n\n**Final Answer:** ${lesson.workedExample.finalAnswer}`;
  }

  if (lesson.keyTerms?.length) {
    const matchedTerm = lesson.keyTerms.find((t) => q.includes(t.term.toLowerCase().split(' ')[0]));
    if (matchedTerm) {
      return `**${matchedTerm.term}:** ${matchedTerm.meaning}\n\n${activeStep ? `**How it fits Step ${activeStep.stepNumber}:** ${activeStep.teacherExplanation}` : ''}`;
    }
  }

  if (q.includes('why') || q.includes('rule') || q.includes('formula')) {
    if (activeStep) {
      return `**Why this rule works (${activeStep.heading}):**\n\n**Rule:** \`${activeStep.formulaOrKeyRule}\`\n\n${activeStep.teacherExplanation}\n\n${lesson.realLifeConnection ? `**Real-life Uganda link:** ${lesson.realLifeConnection}` : ''}`;
    }
  }

  return `**Here is how to understand "${params.question.trim()}" in ${topic}:**\n\n${
    activeStep
      ? `- **Current Step (${activeStep.heading}):** ${activeStep.teacherExplanation}\n- **Key Rule:** \`${activeStep.formulaOrKeyRule}\`\n`
      : ''
  }- **Worked Example Idea:** ${lesson.workedExample.finalAnswer}\n- **Try next:** Ask *"Explain simpler"*, *"Why does this rule work?"*, *"Give another example"*, or name the exact word/symbol confusing you.\n\n*(Tip: Connect to the live server for full open-ended AI tutoring on any question!)*`;
}
