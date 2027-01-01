import type {
  CompleteExamGradeResult,
  CompleteExamItem,
  CompleteExamPaper,
  CompleteItemGradeResult,
  SubquestionGradeResult,
} from './examSimulatorTypes';
import { getSubquestionKey } from './examSimulatorTypes';

export function buildOfflinePracticePaper(params: {
  classLevel: string;
  educationLevel: string;
  subject: string;
  topic: string;
  durationMinutes: number;
  itemCount: number;
}): CompleteExamPaper {
  const s = params.subject.toLowerCase();
  const t = params.topic.toLowerCase();
  const count = Math.max(1, Math.min(3, params.itemCount || 2));

  let items: CompleteExamItem[] = [];

  if (s.includes('bio') || t.includes('enzyme') || t.includes('nutrition') || t.includes('digest')) {
    items = [
      {
        itemNumber: 'Item 1',
        section: 'Section A',
        scenarioTitle: 'Poor Growth & Digestion at a Secondary School Dining Hall',
        scenarioText:
          'At St. Mary’s Secondary School in Wakiso, the nurse observed that several S4 learners who eat mostly posho with very little protein, vegetables, or water complain of fatigue, bleeding gums, and slow digestion. A Biology club then tested amylase enzyme activity on starch solution at different temperatures and recorded the time taken for starch to disappear completely (tested with iodine solution).',
        supportMaterial:
          '| Temperature (°C) | 10°C | 25°C | 37°C | 50°C | 70°C |\n| :--- | :---: | :---: | :---: | :---: | :---: |\n| Time for starch to disappear (min) | 18 | 8 | 3 | 9 | Never disappeared |',
        competencyFocus: 'Apply knowledge of human nutrition, deficiency diseases, and enzyme action to explain observations and recommend solutions.',
        topic: 'Nutrition & Enzymes',
        totalMarks: 16,
        subquestions: [
          {
            label: 'a',
            prompt: 'Identify the main nutrient deficiency likely causing bleeding gums and the enzyme involved in breaking down starch in the mouth.',
            commandWord: 'IDENTIFY',
            marks: 3,
            expectedGuide: 'Bleeding gums indicates Vitamin C (ascorbic acid) deficiency causing scurvy. The enzyme that breaks down starch in the mouth is salivary amylase (ptyalin).',
            answerHint: 'Name the specific vitamin found in fresh fruits and the starch-digesting enzyme in saliva.',
          },
          {
            label: 'b',
            prompt: 'Using the table above, explain why starch disappeared fastest at 37°C and never disappeared at 70°C.',
            commandWord: 'EXPLAIN',
            marks: 5,
            expectedGuide: 'At 37°C (optimum temperature for human enzymes), molecules have high kinetic energy leading to maximum enzyme-substrate collisions and fastest breakdown (3 min). At 70°C, high heat denatures amylase by permanently changing its active site shape so starch can no longer bind.',
            answerHint: 'Link 37°C to optimum temperature/active site collisions and 70°C to denaturation.',
          },
          {
            label: 'c',
            prompt: 'Explain how the learners can confirm experimentally that starch is completely digested at the end of the 37°C test.',
            commandWord: 'EXPLAIN',
            marks: 4,
            expectedGuide: 'Add iodine solution to a sample on a white tile: if starch is gone, iodine remains brown/yellow instead of turning blue-black. Optionally test with Benedict’s solution and heat to confirm reducing sugar (maltose) turned brick-red/orange.',
            answerHint: 'State the reagent used and the exact positive vs negative colour change.',
          },
          {
            label: 'd',
            prompt: 'Recommend two practical, affordable improvements to the school menu and explain how each solves the health problem described.',
            commandWord: 'SUGGEST',
            marks: 4,
            expectedGuide: 'Add beans/groundnuts/silverfish (mukene) for protein to repair tissues and build enzymes; add fresh greens/oranges/mangoes/tomatoes for Vitamin C (prevents scurvy/bleeding gums) and fibre; encourage clean drinking water for digestion and transport.',
            answerHint: 'Choose foods available locally in Uganda and explain what each nutrient fixes.',
          },
        ],
      },
      {
        itemNumber: 'Item 2',
        section: 'Section B',
        scenarioTitle: 'Chlorosis and Low Yields in a School Maize Plot',
        scenarioText:
          'Learners in Gulu noticed that maize plants grown in a shaded corner behind a classroom had thin, pale-yellow leaves and produced much smaller cobs than maize planted in the open garden receiving full morning and afternoon sunlight.',
        supportMaterial:
          'Observations: Shaded plot = pale yellow leaves, weak stems, low starch test intensity. Open plot = dark green leaves, thick stems, strong blue-black starch result.',
        competencyFocus: 'Relate photosynthesis requirements and limiting factors to crop production.',
        topic: 'Plant Nutrition & Photosynthesis',
        totalMarks: 14,
        subquestions: [
          {
            label: 'a',
            prompt: 'State the balanced chemical equation (or word equation with conditions) for photosynthesis.',
            commandWord: 'STATE',
            marks: 3,
            expectedGuide: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ (in the presence of sunlight and chlorophyll). Carbon dioxide + water → glucose + oxygen.',
            answerHint: 'Remember to include sunlight and chlorophyll on the arrow.',
          },
          {
            label: 'b',
            prompt: 'Explain why maize plants in the shaded corner had pale leaves and low starch content.',
            commandWord: 'EXPLAIN',
            marks: 5,
            expectedGuide: 'Insufficient sunlight acts as a limiting factor, reducing the rate of photosynthesis. Less light energy is trapped by chlorophyll, so less glucose is synthesised and converted into starch. Lack of light also causes etiolation/reduced chlorophyll development (pale yellowing).',
            answerHint: 'Use the term limiting factor and link light → glucose → starch.',
          },
          {
            label: 'c',
            prompt: 'Describe two leaf adaptations that enable green plants in the open plot to capture sunlight efficiently.',
            commandWord: 'DESCRIBE',
            marks: 6,
            expectedGuide: 'Broad flat lamina increases surface area for light absorption; thin leaf shortens diffusion distance for CO₂; presence of many chloroplasts in palisade mesophyll near upper surface maximises light trapping; transparent waxy cuticle lets light pass through while preventing excess water loss; stomata allow gas exchange.',
            answerHint: 'Name the structural feature AND state how it helps photosynthesis.',
          },
        ],
      },
    ];
  } else if (s.includes('phys')) {
    items = [
      {
        itemNumber: 'Item 1',
        section: 'Section A',
        scenarioTitle: 'Checking Stone Density for a School Construction Project',
        scenarioText:
          'A school builder in Mukono wants to confirm whether a sample rock delivered for foundation construction is genuine dense granite. In the Physics laboratory, students weigh the dry stone sample on a balance and record a mass of 270 g. They pour water into a measuring cylinder to the 50 cm³ mark, then gently lower the stone tied to a thin thread until it is submerged. The water level rises to 150 cm³.',
        supportMaterial:
          'Given: Mass of dry stone = 270 g · Initial water reading V₁ = 50 cm³ · Final reading V₂ = 150 cm³ · Pure water density = 1.0 g/cm³ (1,000 kg/m³).',
        competencyFocus: 'Apply density measurement methods, unit conversion, and flotation rules.',
        topic: 'Density & Measurement',
        totalMarks: 16,
        subquestions: [
          {
            label: 'a',
            prompt: 'Determine the volume of the stone sample from the measuring cylinder readings.',
            commandWord: 'CALCULATE',
            marks: 3,
            expectedGuide: 'V = V₂ − V₁ = 150 cm³ − 50 cm³ = 100 cm³.',
            answerHint: 'Subtract the initial water volume from the final reading.',
          },
          {
            label: 'b',
            prompt: 'Calculate the density of the stone in BOTH g/cm³ and kg/m³. Show clear working.',
            commandWord: 'CALCULATE',
            marks: 5,
            expectedGuide: 'ρ = m / V = 270 g ÷ 100 cm³ = 2.7 g/cm³. Convert to SI units: 2.7 × 1,000 = 2,700 kg/m³.',
            answerHint: 'Divide mass by volume first, then multiply by 1,000 to get kg/m³.',
          },
          {
            label: 'c',
            prompt: 'Explain two precautions the students must follow to avoid errors during the displacement experiment.',
            commandWord: 'EXPLAIN',
            marks: 4,
            expectedGuide: 'Weigh the stone while dry so trapped water does not increase mass. Lower gently with a thin thread to prevent splashing out water. Read the bottom of the meniscus at eye level to avoid parallax error.',
            answerHint: 'Think about mass reading, splashing, and eye-level meniscus reading.',
          },
          {
            label: 'd',
            prompt: 'Predict whether the stone will float or sink in pure water, and explain why a hollow steel boat can float even though solid steel sinks.',
            commandWord: 'EXPLAIN',
            marks: 4,
            expectedGuide: 'The stone sinks because 2.7 g/cm³ > 1.0 g/cm³ (water). A hollow steel boat traps a large volume of air, making its average density (total mass ÷ total volume) less than water (1.0 g/cm³), so it floats.',
            answerHint: 'Compare densities with 1.0 g/cm³ and mention average density of hollow shapes.',
          },
        ],
      },
    ];
  } else if (s.includes('math')) {
    items = [
      {
        itemNumber: 'Item 1',
        section: 'Section A',
        scenarioTitle: 'Fencing a Rectangular School Vegetable Plot',
        scenarioText:
          'A school agricultural club in Mbarara wants to fence a rectangular plot for growing cabbages. The length of the plot is 5 metres longer than its width x metres. The total area enclosed by the fence is 84 m².',
        supportMaterial: 'Let width = x metres, length = (x + 5) metres, Area = 84 m².',
        competencyFocus: 'Formulate and solve quadratic equations from real-life Ugandan scenarios.',
        topic: 'Quadratic Equations',
        totalMarks: 16,
        subquestions: [
          {
            label: 'a',
            prompt: 'Form a quadratic equation in standard form (ax² + bx + c = 0) representing the area of the plot.',
            commandWord: 'FORMULATE',
            marks: 4,
            expectedGuide: 'Area = length × width ⇒ x(x + 5) = 84 ⇒ x² + 5x − 84 = 0.',
            answerHint: 'Multiply width by length, set equal to 84, then move 84 to the left.',
          },
          {
            label: 'b',
            prompt: 'Solve your quadratic equation to find the possible values of x.',
            commandWord: 'CALCULATE',
            marks: 6,
            expectedGuide: 'Factors of −84 adding to +5 are +12 and −7: (x + 12)(x − 7) = 0 ⇒ x = −12 or x = 7.',
            answerHint: 'Factorise or apply x = (−b ± √(b² − 4ac)) / 2a.',
          },
          {
            label: 'c',
            prompt: 'State the actual dimensions (width and length) of the plot and explain why one root is rejected.',
            commandWord: 'JUSTIFY',
            marks: 3,
            expectedGuide: 'Reject x = −12 because physical width cannot be negative. Width = 7 m, Length = 7 + 5 = 12 m.',
            answerHint: 'Check whether a negative length makes sense in real life.',
          },
          {
            label: 'd',
            prompt: 'Calculate the total cost of fencing all four sides if wire mesh costs UGX 8,500 per metre.',
            commandWord: 'CALCULATE',
            marks: 3,
            expectedGuide: 'Perimeter = 2(12 + 7) = 38 m. Cost = 38 × 8,500 = UGX 323,000.',
            answerHint: 'Find perimeter first, then multiply by UGX 8,500.',
          },
        ],
      },
    ];
  } else if (s.includes('chem')) {
    items = [
      {
        itemNumber: 'Item 1',
        section: 'Section A',
        scenarioTitle: 'Acidic Farm Soil & Water Treatment',
        scenarioText:
          'Farmers near a hillside reported stunted bean growth. Soil tests showed a pH of 4.6. A student added universal indicator to a soil-water extract and observed an orange-red colour. The extension officer advised applying agricultural lime (calcium hydroxide).',
        supportMaterial: 'Sample pH readings: Soil A = 4.6 (orange-red) · Rainwater = 6.8 (green) · Limewater = 12.0 (violet).',
        competencyFocus: 'Apply pH scale, indicators, and neutralisation reactions to agriculture.',
        topic: 'Acids, Bases & Salts',
        totalMarks: 15,
        subquestions: [
          {
            label: 'a',
            prompt: 'Classify Soil A and limewater as acidic, neutral, or alkaline, giving reasons from the pH values.',
            commandWord: 'CLASSIFY',
            marks: 3,
            expectedGuide: 'Soil A (pH 4.6 < 7) is acidic (high H⁺ concentration). Limewater (pH 12.0 > 7) is alkaline (contains OH⁻ ions).',
            answerHint: 'Compare each pH value against neutral pH 7.',
          },
          {
            label: 'b',
            prompt: 'Write a balanced chemical equation for neutralising hydrochloric acid (HCl) using calcium hydroxide (Ca(OH)₂).',
            commandWord: 'STATE',
            marks: 4,
            expectedGuide: '2HCl(aq) + Ca(OH)₂(aq) → CaCl₂(aq) + 2H₂O(l).',
            answerHint: 'Acid + Base → Salt + Water, then balance H, O, and Cl.',
          },
          {
            label: 'c',
            prompt: 'Explain why applying agricultural lime improves bean growth in Soil A.',
            commandWord: 'EXPLAIN',
            marks: 4,
            expectedGuide: 'Agricultural lime is a base that neutralises excess H⁺ ions in acidic soil, raising pH closer to neutral (6.0–7.0), where nutrients are easily absorbed and root microbes thrive.',
            answerHint: 'Link neutralisation to pH rise and better nutrient uptake.',
          },
          {
            label: 'd',
            prompt: 'Suggest two safety precautions farmers should observe when handling powdered lime.',
            commandWord: 'SUGGEST',
            marks: 4,
            expectedGuide: 'Wear gloves and dust mask/eye protection because lime is alkaline/corrosive and irritates skin, eyes, and lungs; avoid applying on very windy days and store dry away from children.',
            answerHint: 'Think about skin/eye irritation and wind drift.',
          },
        ],
      },
    ];
  }

  // Fallback universal complete-item paper tailored to ANY other subject/topic
  if (items.length === 0) {
    const cleanTopic = params.topic.trim() || 'Core Syllabus Topic';
    items = [
      {
        itemNumber: 'Item 1',
        section: 'Section A',
        scenarioTitle: `Applied Ugandan Case Study: ${cleanTopic}`,
        scenarioText: `A secondary school community in Uganda is reviewing challenges connected to ${cleanTopic} in ${params.subject}. Learners have been asked to identify the core principle behind the situation, explain how evidence shapes the outcome, and propose practical recommendations suitable for local resources and conditions.`,
        supportMaterial: `Focus Level: ${params.classLevel} (${params.educationLevel}) · Subject: ${params.subject} · Topic: ${cleanTopic}`,
        competencyFocus: `Apply ${params.subject} principles and CBC problem-solving skills to ${cleanTopic}.`,
        topic: cleanTopic,
        totalMarks: 16,
        subquestions: [
          {
            label: 'a',
            prompt: `Identify and briefly define the main concept from ${cleanTopic} that applies to this situation.`,
            commandWord: 'IDENTIFY',
            marks: 3,
            expectedGuide: `Give an accurate ${params.subject} definition of ${cleanTopic} using precise curriculum terminology and link it directly to the scenario.`,
            answerHint: 'Define the key term clearly first, then state how it relates to the situation.',
          },
          {
            label: 'b',
            prompt: `Explain two key causes, mechanisms, or factors involved in ${cleanTopic}.`,
            commandWord: 'EXPLAIN',
            marks: 5,
            expectedGuide: `State two distinct points using linking words ("because", "therefore", "as a result") and support each with relevant ${params.subject} facts or examples.`,
            answerHint: 'Write two separate explained points instead of repeating one idea.',
          },
          {
            label: 'c',
            prompt: `Analyse one likely consequence or challenge if issues related to ${cleanTopic} are ignored.`,
            commandWord: 'ANALYSE',
            marks: 4,
            expectedGuide: 'Explain the cause-and-effect impact on learners, households, environment, or the wider Ugandan community using logical evidence.',
            answerHint: 'Trace from cause → immediate impact → long-term consequence.',
          },
          {
            label: 'd',
            prompt: 'Suggest two realistic, justified recommendations suited to Ugandan schools or communities.',
            commandWord: 'SUGGEST',
            marks: 4,
            expectedGuide: 'Provide two practical low-cost actions and explain WHY each directly resolves the root cause identified.',
            answerHint: 'Avoid vague advice—explain how each action solves the problem.',
          },
        ],
      },
    ];
  }

  const selectedItems = items.slice(0, count);
  const totalMarks = selectedItems.reduce((sum, item) => sum + item.totalMarks, 0);

  return {
    paperId: `offline_paper_${Date.now()}`,
    title: `${params.classLevel} ${params.subject} Practice Paper — ${params.topic.trim() || 'Core Topics'}`,
    subject: params.subject,
    educationLevel: params.educationLevel,
    classLevel: params.classLevel,
    durationMinutes: params.durationMinutes,
    totalMarks,
    instructions: [
      'Attempt ALL items and subquestions in the spaces provided.',
      'Read each scenario and support table/data carefully before answering.',
      'For calculations, always show formula, substitution, working steps, and SI units.',
      'Built-in practice exam — runs directly in your browser without a live AI server.',
    ],
    disclaimer: 'Built-in CBC practice examination (NOT an official UNEB paper).',
    items: selectedItems,
  };
}

/**
 * Transparent local self-study rubric check for offline / static GitHub Pages exams.
 */
export function gradePaperLocally(
  paper: CompleteExamPaper,
  answers: Record<string, string>
): CompleteExamGradeResult {
  const stopWords = new Set([
    'about', 'above', 'after', 'again', 'along', 'below', 'between', 'could', 'doing', 'during',
    'first', 'found', 'given', 'great', 'their', 'there', 'these', 'thing', 'think', 'those',
    'through', 'using', 'where', 'which', 'while', 'would', 'should', 'because', 'therefore',
  ]);

  let grandTotal = 0;
  let totalEstimated = 0;
  const weakTopics = new Set<string>();
  const strongTopics = new Set<string>();

  const itemResults: CompleteItemGradeResult[] = paper.items.map((item) => {
    let itemScore = 0;
    let itemMarks = 0;

    const subquestionResults: SubquestionGradeResult[] = item.subquestions.map((sq) => {
      const key = getSubquestionKey(item.itemNumber, sq.label);
      const ans = (answers[key] || '').trim();
      itemMarks += sq.marks;

      if (!ans) {
        return {
          itemNumber: item.itemNumber,
          label: sq.label,
          marks: sq.marks,
          estimatedScore: 0,
          correctPoints: [],
          missingPoints: ['No answer submitted for this subquestion.'],
          mistakeExplanation: 'This part was left blank.',
          workedModelAnswer: sq.expectedGuide,
          feedback: 'Always attempt every subquestion to earn partial credit. Study the model answer below.',
          topic: item.topic,
        };
      }

      const keywords = Array.from(
        new Set(
          sq.expectedGuide
            .toLowerCase()
            .replace(/[^a-z0-9°³₂₁\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 4 && !stopWords.has(w))
        )
      ).slice(0, 14);

      const lowerAns = ans.toLowerCase();
      const matched = keywords.filter((kw) => lowerAns.includes(kw));
      const matchRatio = keywords.length > 0 ? matched.length / Math.min(keywords.length, 6) : 0.6;
      const depthBonus = ans.split(/\s+/).length >= 12 ? 0.15 : 0;
      const rawScore = Math.min(1, matchRatio + depthBonus) * sq.marks;
      const score = Math.round(rawScore * 2) / 2;
      itemScore += score;

      const pctSub = sq.marks > 0 ? (score / sq.marks) * 100 : 0;
      return {
        itemNumber: item.itemNumber,
        label: sq.label,
        marks: sq.marks,
        estimatedScore: score,
        correctPoints: matched.length > 0 ? [`Addressed key concepts: ${matched.slice(0, 5).join(', ')}.`] : ['Attempt recorded — compare directly with the model guide below.'],
        missingPoints:
          pctSub < 75
            ? ['Include any missing technical terms, units, equations, or scenario links shown in the model guide.']
            : [],
        mistakeExplanation:
          pctSub < 45
            ? 'Your response is brief or misses several core terms expected for this command word.'
            : '',
        workedModelAnswer: sq.expectedGuide,
        feedback:
          pctSub >= 75
            ? 'Good effort! Compare your exact wording and units with the model guide to polish it further.'
            : 'Review the model answer closely, note what you missed, and retry explaining it in your own words.',
        topic: item.topic,
      };
    });

    grandTotal += itemMarks;
    totalEstimated += itemScore;
    const itemPct = itemMarks > 0 ? (itemScore / itemMarks) * 100 : 0;
    if (itemPct < 65) weakTopics.add(item.topic);
    else strongTopics.add(item.topic);

    return {
      itemNumber: item.itemNumber,
      topic: item.topic,
      scenarioTitle: item.scenarioTitle,
      totalMarks: itemMarks,
      estimatedScore: Math.round(itemScore * 2) / 2,
      itemFeedback: 'Self-study rubric check complete. Always compare your working step by step with the model guides below.',
      subquestionResults,
    };
  });

  const percentage = grandTotal > 0 ? Math.round((totalEstimated / grandTotal) * 100) : 0;
  const overallGradeBand =
    percentage >= 80
      ? 'Exceptional (A)'
      : percentage >= 65
        ? 'Proficient (B)'
        : percentage >= 50
          ? 'Developing (C)'
          : percentage >= 35
            ? 'Basic (D)'
            : 'Needs Support (E)';

  return {
    disclaimer:
      'Estimated local rubric check ONLY — NOT an official UNEB score. Connect to the live server for full AI examiner marking.',
    totalEstimatedScore: Math.round(totalEstimated * 2) / 2,
    totalMarks: grandTotal,
    percentage,
    overallGradeBand,
    overallSummary:
      'Your built-in practice exam has been checked using key concept coverage. Compare every answer carefully against the worked model guides below to strengthen your exam technique.',
    weakTopics: Array.from(weakTopics),
    strongTopics: Array.from(strongTopics),
    revisionRecommendations: [
      'Compare every subquestion against the worked model guide and rewrite any missed key terms or units.',
      'Practice matching answer depth to each command word (Identify vs Explain vs Suggest).',
      'Use the Teaching Board to revisit any topic marked for more practice.',
    ],
    itemResults,
  };
}
