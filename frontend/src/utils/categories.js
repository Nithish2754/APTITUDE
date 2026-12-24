// Legitimate static institutional configuration: aptitude domains, topic taxonomies,
// assessment policies, category access matrix, and test lifecycle helper.

export const FORMAL_EXAM_CATEGORY_NAMES = [
  'Quantitative Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'Data Interpretation'
];

export const PRACTICE_ONLY_CATEGORY_NAMES = ['Puzzle Solving'];

export const VERBAL_TOPIC_STRUCTURE = {
  Grammar: [
    'Parts of Speech',
    'Tenses',
    'Subject-Verb Agreement',
    'Articles',
    'Prepositions',
    'Conjunctions',
    'Active and Passive Voice',
    'Direct and Indirect Speech',
    'Modifiers',
    'Error Identification',
    'Sentence Correction',
    'Fill in the Blanks'
  ],
  Vocabulary: [
    'Synonyms',
    'Antonyms',
    'One Word Substitution',
    'Idioms and Phrases',
    'Phrasal Verbs',
    'Word Usage',
    'Commonly Confused Words',
    'Word Meaning'
  ],
  'Reading Comprehension': [
    'Reading Comprehension',
    'Passage-Based Questions',
    'Main Idea Identification',
    'Inference-Based Questions',
    "Author's Tone",
    'Vocabulary in Context',
    'Statement-Based Comprehension'
  ],
  'Sentence Arrangement and Completion': [
    'Para Jumbles',
    'Sentence Rearrangement',
    'Sentence Completion',
    'Sentence Improvement',
    'Cloze Test',
    'Paragraph Completion'
  ],
  'Critical Reasoning': [
    'Statement and Assumption',
    'Statement and Conclusion',
    'Statement and Argument',
    'Strengthening an Argument',
    'Weakening an Argument',
    'Course of Action'
  ]
};

export const DI_TOPIC_STRUCTURE = {
  'Tabular Data Interpretation': [
    'Simple Tables',
    'Complex Tables',
    'Missing Data Tables',
    'Comparative Tables'
  ],
  'Bar Graphs': [
    'Simple Bar Graphs',
    'Multiple Bar Graphs',
    'Stacked Bar Graphs',
    'Comparative Bar Graphs'
  ],
  'Line Graphs': [
    'Single Line Graphs',
    'Multiple Line Graphs',
    'Trend Analysis'
  ],
  'Pie Charts': [
    'Single Pie Charts',
    'Multiple Pie Charts',
    'Percentage-Based Pie Charts'
  ],
  'Caselet-Based DI': [
    'Paragraph-Based DI',
    'Numerical Caselets',
    'Business Caselets',
    'Population-Based Caselets'
  ],
  'Mixed Data Interpretation': [
    'Table + Bar Graph',
    'Pie Chart + Table',
    'Line Graph + Table',
    'Multiple Chart Analysis'
  ],
  'Data Sufficiency and Missing Data': [
    'Missing Values',
    'Insufficient Information',
    'Data Sufficiency',
    'Comparative Numerical Reasoning'
  ],
  'Other Important Topics': [
    'Data Sufficiency',
    'Missing Data Interpretation',
    'Percentage-Based DI',
    'Ratio-Based DI',
    'Average-Based DI',
    'Comparison-Based DI'
  ]
};

export const PUZZLE_TOPIC_STRUCTURE = {
  'Seating Arrangement': [
    'Linear Seating Arrangement',
    'Circular Seating Arrangement',
    'Square Seating Arrangement',
    'Rectangular Seating Arrangement',
    'Double-Row Seating Arrangement'
  ],
  'Floor-Based Puzzles': [
    'Floor Arrangement',
    'Building Arrangement',
    'Floor and Flat Puzzles'
  ],
  'Scheduling Puzzles': [
    'Day-Based Scheduling',
    'Month-Based Scheduling',
    'Time-Based Scheduling',
    'Event Scheduling'
  ],
  'Ordering and Arrangement': [
    'Ranking and Ordering',
    'Height-Based Puzzles',
    'Age-Based Puzzles',
    'Position-Based Puzzles'
  ],
  'Assignment and Distribution': [
    'Box-Based Puzzles',
    'Colour-Based Puzzles',
    'Person-Object Assignment',
    'Department-Based Assignment',
    'Group Distribution'
  ],
  'Advanced Puzzles': [
    'Blood Relation Puzzles',
    'Direction-Based Puzzles',
    'Conditional Puzzles',
    'Grid-Based Puzzles',
    'Comparison Puzzles',
    'Multi-Variable Puzzles'
  ]
};

export const TOPIC_STRUCTURE_BY_CATEGORY = {
  'Verbal Ability': VERBAL_TOPIC_STRUCTURE,
  'Data Interpretation': DI_TOPIC_STRUCTURE,
  'Puzzle Solving': PUZZLE_TOPIC_STRUCTURE
};

export const QUESTION_TYPES_BY_CATEGORY = {
  'Quantitative Aptitude': [
    { id: 'single_mcq', label: 'Single-Correct MCQ' },
    { id: 'numerical', label: 'Numerical Answer' }
  ],
  'Logical Reasoning': [
    { id: 'single_mcq', label: 'Single-Correct MCQ' },
    { id: 'multi_mcq', label: 'Multiple-Correct MCQ' }
  ],
  'Verbal Ability': [
    { id: 'single_mcq', label: 'Single-Correct MCQ' },
    { id: 'multi_mcq', label: 'Multiple-Correct MCQ' },
    { id: 'fill_blank', label: 'Fill in the Blanks' },
    { id: 'error_identification', label: 'Error Identification' },
    { id: 'sentence_correction', label: 'Sentence Correction' },
    { id: 'rearrangement', label: 'Sentence Rearrangement / Para Jumbles' },
    { id: 'passage_mcq', label: 'Passage-Based MCQ' },
    { id: 'cloze', label: 'Cloze Test Blank' }
  ],
  'Data Interpretation': [
    { id: 'single_mcq', label: 'Single-Correct MCQ' },
    { id: 'numerical', label: 'Numerical (with Tolerance)' }
  ],
  'Puzzle Solving': [
    { id: 'puzzle_mcq', label: 'Puzzle Question (MCQ)' },
    { id: 'single_mcq', label: 'Single-Correct MCQ' }
  ]
};

// Complete 5-category list exposed to the Student Practice Arena
export const APTITUDE_CATEGORIES = [
  {
    id: 'quant',
    name: 'Quantitative Aptitude',
    color: '#3B4FE8',
    icon: 'Calculator',
    gradient: 'from-blue-500/10 to-blue-600/5',
    border: 'hover:border-blue-500/30',
    text: 'text-blue-500',
    examEligible: true,
    practiceOnly: false,
    subtopics: ['Number System', 'Percentage', 'Profit and Loss', 'Time and Work', 'Time and Distance']
  },
  {
    id: 'logical',
    name: 'Logical Reasoning',
    color: '#7B3FF2',
    icon: 'Brain',
    gradient: 'from-purple-500/10 to-purple-600/5',
    border: 'hover:border-purple-500/30',
    text: 'text-purple-500',
    examEligible: true,
    practiceOnly: false,
    subtopics: ['Calendar', 'Clocks', 'Odd Man Out and Series', 'Syllogisms']
  },
  {
    id: 'verbal',
    name: 'Verbal Ability',
    color: '#00C4CC',
    icon: 'MessageSquare',
    gradient: 'from-cyan-500/10 to-cyan-600/5',
    border: 'hover:border-cyan-500/30',
    text: 'text-cyan-500',
    examEligible: true,
    practiceOnly: false,
    subtopics: Object.keys(VERBAL_TOPIC_STRUCTURE)
  },
  {
    id: 'di',
    name: 'Data Interpretation',
    color: '#F59E0B',
    icon: 'BarChart2',
    gradient: 'from-amber-500/10 to-amber-600/5',
    border: 'hover:border-amber-500/30',
    text: 'text-amber-500',
    examEligible: true,
    practiceOnly: false,
    subtopics: Object.keys(DI_TOPIC_STRUCTURE)
  },
  {
    id: 'puzzle',
    name: 'Puzzle Solving',
    color: '#10B981',
    icon: 'HelpCircle',
    gradient: 'from-emerald-500/10 to-emerald-600/5',
    border: 'hover:border-emerald-500/30',
    text: 'text-emerald-500',
    examEligible: false,
    practiceOnly: true,
    subtopics: Object.keys(PUZZLE_TOPIC_STRUCTURE)
  }
];

// Strictly 4 formal examination & faculty-managed categories (NEVER includes Puzzle Solving or Coding Aptitude)
export const EXAM_ELIGIBLE_CATEGORIES = APTITUDE_CATEGORIES.filter(c => c.examEligible);

export const isExamEligibleCategory = (categoryName) =>
  FORMAL_EXAM_CATEGORY_NAMES.includes(String(categoryName || '').trim());

export const isPracticeOnlyCategory = (categoryName) =>
  PRACTICE_ONLY_CATEGORY_NAMES.includes(String(categoryName || '').trim());

export const ASSESSMENT_RULES = {
  baselinePassPercentage: 60,
  certificateUnlockPercentage: 80,
  maxFullscreenViolations: 3, // Default policy: 2 warnings allowed; 3rd violation auto-submits as Completed
  allowTerminatedAttemptsInLeaderboard: false,
  timerGraceSeconds: 30
};

/**
 * Computes consistent test lifecycle status:
 * Draft | Scheduled | Active | Expired | Completed
 */
export const computeTestLifecycleStatus = (test, nowMs = Date.now()) => {
  if (!test) return 'Draft';
  const rawStatus = test.status || 'Draft';
  if (rawStatus === 'Draft' || rawStatus === 'Completed' || rawStatus === 'Expired') {
    return rawStatus;
  }
  const startMs = test.scheduledAt ? Date.parse(test.scheduledAt) : NaN;
  const endMs = test.deadlineAt ? Date.parse(test.deadlineAt) : NaN;

  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return 'Scheduled';
  }
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return 'Expired';
  }
  if (rawStatus === 'Active' || rawStatus === 'Scheduled') {
    return 'Active';
  }
  return rawStatus;
};
