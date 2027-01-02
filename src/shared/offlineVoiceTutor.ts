/**
 * Curriculum-aligned local tutor engine used when VoiceTutorPage runs in
 * Browser Voice Practice Mode (for example on static GitHub Pages without
 * a live Node.js WebSocket backend). Responses are concise and natural for
 * browser SpeechSynthesis playback.
 */

import type {
  VoiceEducationLevelId,
  VoiceLanguageCode,
  VoiceLearningModeId,
} from './voiceTutorTypes';

export interface LocalQuizItem {
  question: string;
  answerKeywords: string[];
  correctDisplay: string;
  hint: string;
  explanation: string;
}

export interface LocalVoiceQuizState {
  subject: string;
  index: number;
  score: number;
  completed: boolean;
  items: LocalQuizItem[];
}

export interface LocalVoiceReply {
  text: string;
  quizState: LocalVoiceQuizState | null;
}

const QUIZ_BANK: Record<string, LocalQuizItem[]> = {
  Mathematics: [
    {
      question: 'Question 1: Solve for x if 2x plus 5 equals 13.',
      answerKeywords: ['4', 'four'],
      correctDisplay: 'x = 4',
      hint: 'First subtract 5 from 13 to get 8, then divide by 2.',
      explanation: '2x = 13 minus 5, which is 8. Dividing both sides by 2 gives x = 4.',
    },
    {
      question: 'Question 2: What is 25 percent of 200?',
      answerKeywords: ['50', 'fifty'],
      correctDisplay: '50',
      hint: '25 percent is one quarter. Divide 200 by 4.',
      explanation: 'One quarter of 200 is 50.',
    },
    {
      question: 'Question 3: A rectangle is 8 centimetres long and 5 centimetres wide. What is its area?',
      answerKeywords: ['40', 'forty'],
      correctDisplay: '40 cm²',
      hint: 'Multiply length by width.',
      explanation: 'Area equals 8 times 5, which is 40 square centimetres.',
    },
    {
      question: 'Question 4: Simplify the ratio 12 to 18 to its lowest terms.',
      answerKeywords: ['2:3', '2 to 3', 'two to three'],
      correctDisplay: '2:3',
      hint: 'Divide both numbers by their highest common factor, 6.',
      explanation: '12 divided by 6 is 2, and 18 divided by 6 is 3, giving 2 to 3.',
    },
    {
      question: 'Question 5: What is the sum of interior angles in any triangle?',
      answerKeywords: ['180', 'one hundred eighty', 'hundred and eighty'],
      correctDisplay: '180 degrees',
      hint: 'Think of a straight line angle.',
      explanation: 'The three interior angles of any triangle always add up to 180 degrees.',
    },
  ],
  Physics: [
    {
      question: 'Question 1: What is the formula connecting density, mass, and volume?',
      answerKeywords: ['mass divided by volume', 'mass over volume', 'm/v', 'm over v'],
      correctDisplay: 'Density = Mass ÷ Volume',
      hint: 'It compares how much matter fits into each unit of space.',
      explanation: 'Density equals mass divided by volume, written as rho equals m over V.',
    },
    {
      question: 'Question 2: What is the SI unit of density?',
      answerKeywords: ['kg/m', 'kilogram per cubic', 'kilograms per cubic'],
      correctDisplay: 'kg/m³',
      hint: 'Combine the SI unit of mass with the SI unit of volume.',
      explanation: 'The SI unit of density is kilograms per cubic metre, written as kg/m³.',
    },
    {
      question: 'Question 3: Pure water has a density of 1 gram per cubic centimetre. Will dry wood of density 0.8 float or sink?',
      answerKeywords: ['float'],
      correctDisplay: 'Float',
      hint: 'Compare 0.8 with 1.0.',
      explanation: 'Because 0.8 is less than 1.0, dry wood floats on water.',
    },
  ],
  Biology: [
    {
      question: 'Question 1: Which green pigment in plant leaves traps sunlight for photosynthesis?',
      answerKeywords: ['chlorophyll'],
      correctDisplay: 'Chlorophyll',
      hint: 'It is found inside chloroplasts and gives leaves their green colour.',
      explanation: 'Chlorophyll absorbs sunlight energy to drive photosynthesis.',
    },
    {
      question: 'Question 2: Which gas do green plants release as a by-product during photosynthesis?',
      answerKeywords: ['oxygen', 'o2'],
      correctDisplay: 'Oxygen',
      hint: 'Humans and animals breathe this gas in to survive.',
      explanation: 'Light splits water molecules during photosynthesis, releasing oxygen gas.',
    },
    {
      question: 'Question 3: What tiny pores on the underside of a leaf allow carbon dioxide to enter?',
      answerKeywords: ['stomata', 'stoma'],
      correctDisplay: 'Stomata',
      hint: 'Their opening and closing are controlled by guard cells.',
      explanation: 'Stomata let carbon dioxide in and oxygen and water vapour out.',
    },
  ],
  Chemistry: [
    {
      question: 'Question 1: On the pH scale, what number represents a neutral substance like pure water?',
      answerKeywords: ['7', 'seven'],
      correctDisplay: 'pH 7',
      hint: 'It sits right in the middle between 0 and 14.',
      explanation: 'pH 7 is neutral. Below 7 is acidic and above 7 is alkaline.',
    },
    {
      question: 'Question 2: What colour does blue litmus paper turn when dipped into an acid?',
      answerKeywords: ['red'],
      correctDisplay: 'Red',
      hint: 'Think of lemon juice or vinegar.',
      explanation: 'Acids turn blue litmus paper red.',
    },
    {
      question: 'Question 3: When an acid reacts with a base, what two products are formed?',
      answerKeywords: ['salt', 'water'],
      correctDisplay: 'Salt and water',
      hint: 'This reaction is called neutralisation.',
      explanation: 'An acid plus a base always produces a salt and water.',
    },
  ],
  Geography: [
    {
      question: 'Question 1: Which large freshwater lake forms part of southern Uganda’s border?',
      answerKeywords: ['victoria'],
      correctDisplay: 'Lake Victoria',
      hint: 'It is the largest lake in Africa by surface area.',
      explanation: 'Lake Victoria is Africa’s largest lake and borders Uganda, Kenya, and Tanzania.',
    },
    {
      question: 'Question 2: What is the main reason much of Uganda experiences two rainy seasons each year?',
      answerKeywords: ['equator', 'itcz', 'sun', 'rain belt'],
      correctDisplay: 'Nearness to the Equator (overhead sun / ITCZ passes twice)',
      hint: 'Think about the imaginary line crossing Uganda near Kayabwe.',
      explanation: 'Because the Equator crosses Uganda, the overhead sun and rain belt pass over twice a year.',
    },
    {
      question: 'Question 3: Name one important benefit of conserving wetlands in Uganda.',
      answerKeywords: ['filter', 'flood', 'water', 'habitat', 'fish', 'biodiversity', 'clean'],
      correctDisplay: 'Water filtration, flood control, and wildlife habitat',
      hint: 'Think about what wetlands do to dirty runoff and heavy rain.',
      explanation: 'Wetlands naturally filter water, reduce flooding, and support fish and biodiversity.',
    },
  ],
  History: [
    {
      question: 'Question 1: In what year did Uganda gain political independence from Britain?',
      answerKeywords: ['1962'],
      correctDisplay: '1962 (9 October 1962)',
      hint: 'It was in the early 1960s, on the 9th of October.',
      explanation: 'Uganda gained independence on 9 October 1962.',
    },
    {
      question: 'Question 2: Which agreement of 1900 reshaped land ownership and governance in Buganda?',
      answerKeywords: ['buganda agreement', '1900'],
      correctDisplay: 'The 1900 Buganda Agreement',
      hint: 'It introduced mailo land and the hut tax.',
      explanation: 'The 1900 Buganda Agreement established mailo land tenure and British colonial oversight.',
    },
  ],
  General: [
    {
      question: 'Question 1: What is the difference between mass and density?',
      answerKeywords: ['volume', 'space', 'packed'],
      correctDisplay: 'Density compares mass per unit volume',
      hint: 'Density adds one extra measurement besides mass.',
      explanation: 'Mass is how much matter is in an object, while density is mass divided by volume.',
    },
    {
      question: 'Question 2: Which gas do green plants release during photosynthesis?',
      answerKeywords: ['oxygen', 'o2'],
      correctDisplay: 'Oxygen',
      hint: 'Animals breathe it in.',
      explanation: 'Green plants release oxygen as a by-product of photosynthesis.',
    },
    {
      question: 'Question 3: In what year did Uganda gain independence?',
      answerKeywords: ['1962'],
      correctDisplay: '1962',
      hint: 'Ninth of October in the early sixties.',
      explanation: 'Uganda became independent on 9 October 1962.',
    },
  ],
};

function pickQuizItems(subject: string): LocalQuizItem[] {
  if (QUIZ_BANK[subject]) return QUIZ_BANK[subject];
  const lower = subject.toLowerCase();
  if (lower.includes('math')) return QUIZ_BANK.Mathematics;
  if (lower.includes('phys')) return QUIZ_BANK.Physics;
  if (lower.includes('bio') || lower.includes('agri')) return QUIZ_BANK.Biology;
  if (lower.includes('chem')) return QUIZ_BANK.Chemistry;
  if (lower.includes('geo')) return QUIZ_BANK.Geography;
  if (lower.includes('hist')) return QUIZ_BANK.History;
  return QUIZ_BANK.General;
}

export function getBrowserVoiceGreeting(params: {
  mode: VoiceLearningModeId;
  subject: string;
  educationLevel: VoiceEducationLevelId;
  language: VoiceLanguageCode;
}): LocalVoiceReply {
  const { mode, subject, educationLevel } = params;
  if (mode === 'spoken_quiz') {
    const items = pickQuizItems(subject);
    const quizState: LocalVoiceQuizState = {
      subject,
      index: 0,
      score: 0,
      completed: false,
      items,
    };
    return {
      text: `Welcome to your ${subject} spoken quiz in Browser Practice Mode! I will ask you ${items.length} questions, one at a time. Say "hint" anytime you need help. ${items[0].question}`,
      quizState,
    };
  }
  if (mode === 'teacher_assistant') {
    return {
      text: `Hello teacher! You are in Browser Practice Mode for ${subject}. Ask me for a 40-minute learner-centered activity, large-class questioning tips, or a scenario starter.`,
      quizState: null,
    };
  }
  if (mode === 'general_learning') {
    return {
      text: `Hello! You are in Browser Practice Mode for ${subject} (${educationLevel}). Ask about study memory tips, Uganda's rainy seasons, how computers store data, or say "quiz me".`,
      quizState: null,
    };
  }
  return {
    text: `Hello! Welcome to your ${subject} practice session (${educationLevel}). I am running in Browser Practice Mode on GitHub Pages. Ask about density, photosynthesis, linear equations, acids and bases, or say "quiz me".`,
    quizState: null,
  };
}

export function buildLocalVoiceReply(params: {
  userText: string;
  mode: VoiceLearningModeId;
  subject: string;
  educationLevel: VoiceEducationLevelId;
  quizState: LocalVoiceQuizState | null;
}): LocalVoiceReply {
  const raw = params.userText.trim();
  const q = raw.toLowerCase();
  const { mode, subject, quizState } = params;

  // Handle active spoken quiz
  if (quizState && !quizState.completed) {
    const current = quizState.items[quizState.index];
    if (q.includes('hint') || q.includes('help') || q.includes('stuck')) {
      return {
        text: `Here is a hint: ${current.hint} Go ahead and try answering!`,
        quizState,
      };
    }
    if (q.includes('stop quiz') || q.includes('exit quiz')) {
      return {
        text: `Quiz stopped. You scored ${quizState.score} out of ${quizState.index}. You can start another quiz anytime by saying "quiz me".`,
        quizState: null,
      };
    }
    if (q.includes('skip') || q.includes('next') || q.includes("don't know") || q.includes('pass')) {
      const nextIdx = quizState.index + 1;
      if (nextIdx >= quizState.items.length) {
        return {
          text: `The answer was ${current.correctDisplay}. ${current.explanation} Quiz complete! Your final score is ${quizState.score} out of ${quizState.items.length}. Say "quiz me" to try again.`,
          quizState: { ...quizState, index: nextIdx, completed: true },
        };
      }
      return {
        text: `No problem! The answer is ${current.correctDisplay}. ${current.explanation} Moving on: ${quizState.items[nextIdx].question}`,
        quizState: { ...quizState, index: nextIdx },
      };
    }

    const isCorrect = current.answerKeywords.some((kw) => q.includes(kw));
    const nextScore = quizState.score + (isCorrect ? 1 : 0);
    const nextIdx = quizState.index + 1;
    const prefix = isCorrect
      ? `Well done, that is correct! ${current.explanation}`
      : `Good try! The correct answer is ${current.correctDisplay}. ${current.explanation}`;

    if (nextIdx >= quizState.items.length) {
      return {
        text: `${prefix} That finishes the quiz! You scored ${nextScore} out of ${quizState.items.length}. Say "quiz me" whenever you want another round.`,
        quizState: { ...quizState, index: nextIdx, score: nextScore, completed: true },
      };
    }
    return {
      text: `${prefix} Ready for the next one? ${quizState.items[nextIdx].question}`,
      quizState: { ...quizState, index: nextIdx, score: nextScore },
    };
  }

  // Trigger a spoken quiz from any mode
  if (q.includes('quiz') || q.includes('test me') || q.includes('ask me a question')) {
    const detectedSubject = q.includes('chem')
      ? 'Chemistry'
      : q.includes('bio')
        ? 'Biology'
        : q.includes('phys')
          ? 'Physics'
          : q.includes('geo')
            ? 'Geography'
            : q.includes('hist')
              ? 'History'
              : q.includes('math') || q.includes('fraction') || q.includes('ratio')
                ? 'Mathematics'
                : subject;
    const items = pickQuizItems(detectedSubject);
    return {
      text: `Great, let's start a ${items.length}-question ${detectedSubject} spoken quiz! Say "hint" if you get stuck. ${items[0].question}`,
      quizState: {
        subject: detectedSubject,
        index: 0,
        score: 0,
        completed: false,
        items,
      },
    };
  }

  // Topic-specific clear spoken explanations
  if (q.includes('photosynthesis')) {
    return {
      text: 'Photosynthesis is how green plants make their own food using sunlight. Picture maize or bean plants in a school garden: roots pull up water, leaves take in carbon dioxide through tiny pores called stomata, and green chlorophyll traps sunlight to turn them into glucose sugar while releasing oxygen gas.',
      quizState: null,
    };
  }
  if (q.includes('density') || q.includes('mass') || q.includes('volume')) {
    return {
      text: 'Mass tells you how much matter is inside an object, measured in grams or kilograms. Density compares that mass to the space it takes up, using the formula density equals mass divided by volume. Imagine two identical jerricans: sand is heavier than water because sand particles are packed much more tightly, giving sand a higher density.',
      quizState: null,
    };
  }
  if (q.includes('linear equation') || q.includes('solve for x')) {
    return {
      text: 'To solve a linear equation, keep both sides balanced and isolate x step by step. For example, in 2x plus 5 equals 13, first subtract 5 from both sides to get 2x equals 8. Then divide both sides by 2, so x equals 4. Always plug 4 back in to check your answer!',
      quizState: null,
    };
  }
  if (q.includes('acid') || q.includes('base') || q.includes('alkali') || q.includes('neutral')) {
    return {
      text: 'Acids have a pH below 7 and turn blue litmus paper red, like lemon juice. Bases and alkalis have a pH above 7 and turn red litmus blue, like soap or agricultural lime. When an acid reacts with a base, they neutralise each other to form a salt and water.',
      quizState: null,
    };
  }
  if (q.includes('rainy season') || q.includes('climate') || q.includes('equator')) {
    return {
      text: 'Many regions of Uganda get two rainy seasons a year because the Equator runs right through the country. As the apparent position of the overhead sun moves north and south across the Equator, the moist rain belt passes over Uganda twice, usually around March to May and September to November.',
      quizState: null,
    };
  }
  if (q.includes('remember') || q.includes('revise') || q.includes('study tip') || q.includes('memory')) {
    return {
      text: 'Here are three strong revision habits: First, use active recall by closing your book and explaining the topic aloud in your own words. Second, space your practice over several days instead of cramming the night before. Third, solve real scenario questions and check why each step works.',
      quizState: null,
    };
  }
  if (q.includes('computer') || q.includes('binary') || q.includes('pictures and sounds')) {
    return {
      text: 'Computers store everything as binary numbers made only of zeros and ones. Pictures are split into tiny coloured dots called pixels, and each colour is stored as a number. Sounds are sampled thousands of times per second, turning each wave height into a binary number.',
      quizState: null,
    };
  }
  if (q.includes('40-minute') || q.includes('lesson') || q.includes('activity') || mode === 'teacher_assistant') {
    if (q.includes('large class') || q.includes('50')) {
      return {
        text: 'For a class of 50 learners, use think-pair-share so every student speaks, not just two volunteers. Try quick hand signals or mini chalkboards for instant checks, and group students in fours with assigned roles like reader, recorder, and presenter.',
        quizState: null,
      };
    }
    return {
      text: `Here is a simple 40-minute CBC lesson plan for ${subject}: Spend 5 minutes on a real-life Ugandan hook question. Next, 10 minutes explaining the core concept with a board diagram. Give groups 15 minutes for a scenario task. Finish with 10 minutes of peer sharing and one quick exit-check question.`,
      quizState: null,
    };
  }

  return {
    text: `You asked about "${raw}". In Browser Practice Mode I can give built-in spoken help on ${subject} topics like density, photosynthesis, linear equations, acids and bases, Uganda's climate, revision tips, and lesson activities — or say "quiz me" for an interactive spoken quiz! For open-ended real-time AI voice on any topic, connect this site to the hosted CBC AI backend server.`,
    quizState: null,
  };
}
