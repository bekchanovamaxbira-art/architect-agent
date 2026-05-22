import type { Topic } from './types';
import * as t1 from './topic1';
import * as t2 from './topic2';
import * as t3 from './topic3';
import * as t4 from './topic4';
import * as t5 from './topic5';

export const ALL_TOPIC_IDS = ['topic1', 'topic2', 'topic3', 'topic4', 'topic5'] as const;

export const subjectTitle = "Ta'lim muassasalarida psixologik xizmat";

export const topics: Topic[] = [
  {
    id: 'topic1',
    number: 1,
    short: '1-Mavzu',
    title: t1.topicTitle,
    subtitle: t1.topicSubtitle,
    emoji: '\ud83d\udee1',
    color: '#f59e0b',
    context: t1.topicShortContext,
    theory: t1.theorySections,
    flashcards: t1.flashcards,
    tests: t1.testQuestions,
    cases: t1.caseStudies,
    feynman: t1.feynmanConcepts,
  },
  {
    id: 'topic2',
    number: 2,
    short: '2-Mavzu',
    title: t2.topicTitle,
    subtitle: t2.topicSubtitle,
    emoji: '\ud83d\udcac',
    color: '#a78bfa',
    context: t2.topicShortContext,
    theory: t2.theorySections,
    flashcards: t2.flashcards,
    tests: t2.testQuestions,
    cases: t2.caseStudies,
    feynman: t2.feynmanConcepts,
  },
  {
    id: 'topic3',
    number: 3,
    short: '3-Mavzu',
    title: t3.topicTitle,
    subtitle: t3.topicSubtitle,
    emoji: '\ud83d\udee0',
    color: '#22d3ee',
    context: t3.topicShortContext,
    theory: t3.theorySections,
    flashcards: t3.flashcards,
    tests: t3.testQuestions,
    cases: t3.caseStudies,
    feynman: t3.feynmanConcepts,
  },
  {
    id: 'topic4',
    number: 4,
    short: '4-Mavzu',
    title: t4.topicTitle,
    subtitle: t4.topicSubtitle,
    emoji: '\ud83d\udc68\u200d\ud83c\udfeb',
    color: '#ec4899',
    context: t4.topicShortContext,
    theory: t4.theorySections,
    flashcards: t4.flashcards,
    tests: t4.testQuestions,
    cases: t4.caseStudies,
    feynman: t4.feynmanConcepts,
  },
  {
    id: 'topic5',
    number: 5,
    short: '5-Mavzu',
    title: t5.topicTitle,
    subtitle: t5.topicSubtitle,
    emoji: '\ud83d\udd0d',
    color: '#10b981',
    context: t5.topicShortContext,
    theory: t5.theorySections,
    flashcards: t5.flashcards,
    tests: t5.testQuestions,
    cases: t5.caseStudies,
    feynman: t5.feynmanConcepts,
  },
];

export function getTopic(topicId: string): Topic {
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) throw new Error(`Unknown topic ${topicId}`);
  return topic;
}
