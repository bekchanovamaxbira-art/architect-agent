// All subjects (fanlar) and their yakuniy nazorat tests
import { testQuestions as mehnatTests } from './mehnat';
import { testQuestions as yuridikTests } from './yuridik';
import { testQuestions as pedagogikTests } from './pedagogik';
import { topics } from './topics';

export interface YakuniyQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Subject {
  id: string;
  title: string;
  emoji: string;
  color: string;
  yakuniyTests: YakuniyQuestion[];
  hasMavzular: boolean;
}

// Combine all topic tests into one yakuniy test for psixologik xizmat
const psixologikYakuniy: YakuniyQuestion[] = topics.flatMap((t) =>
  t.tests.map((q) => ({
    id: `y_${t.id}_${q.id}`,
    question: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  })),
);

export const subjects: Subject[] = [
  {
    id: 'psixologik-xizmat',
    title: "Ta'lim muassasalarida psixologik xizmat",
    emoji: '\ud83e\udde0',
    color: '#a78bfa',
    yakuniyTests: psixologikYakuniy,
    hasMavzular: true,
  },
  {
    id: 'mehnat-psixologiyasi',
    title: 'Mehnat psixologiyasi',
    emoji: '\u2699\ufe0f',
    color: '#f59e0b',
    yakuniyTests: mehnatTests,
    hasMavzular: false,
  },
  {
    id: 'yuridik-psixologiya',
    title: 'Yuridik psixologiya',
    emoji: '\u2696\ufe0f',
    color: '#3b82f6',
    yakuniyTests: yuridikTests,
    hasMavzular: false,
  },
  {
    id: 'pedagogik-mahorat',
    title: 'Pedagogik mahorat',
    emoji: '\ud83c\udfeb',
    color: '#10b981',
    yakuniyTests: pedagogikTests,
    hasMavzular: false,
  },
];

export function getSubject(subjectId: string): Subject {
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) throw new Error(`Unknown subject: ${subjectId}`);
  return subject;
}
