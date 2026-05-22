export interface TheorySection {
  id: string;
  icon: string;
  title: string;
  short: string;
  bullets: string[];
  tags: string[];
  color: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
}

export interface TestQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  scenario: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FeynmanConcept {
  id: string;
  concept: string;
  prompt: string;
  reference: string;
}

export interface Topic {
  id: string;
  number: number;
  short: string;
  title: string;
  subtitle: string;
  emoji: string;
  color: string;
  context: string;
  theory: TheorySection[];
  flashcards: Flashcard[];
  tests: TestQuestion[];
  cases: CaseStudy[];
  feynman: FeynmanConcept[];
}

export interface Progress {
  familiya: string;
  ism: string;
  sharif: string;
  guruh: string;
  yonalish: string;
  testAnswers: Record<string, Record<string, number>>;
  caseAnswers: Record<string, Record<string, number>>;
  testStarted: Record<string, boolean>;
  caseStarted: Record<string, boolean>;
  feynmanResults: Record<string, Record<string, FeynmanResult>>;
  cardProgress: Record<string, Record<string, CardSM2>>;
  streak: number;
  lastDate: string;
  adaptiveResults: Record<string, AdaptiveResult>;
  finalExamScore: number | null;
  finalExamAnswers: Record<string, number>;
}

export interface FeynmanResult {
  score: number;
  verdict: string;
  feedback: string;
  missing: string[];
  strengths: string[];
  source: string;
}

export interface CardSM2 {
  ef: number;
  interval: number;
  repetitions: number;
  nextReview: number;
}

export interface AdaptiveResult {
  questions: AdaptiveQuestion[];
  answers: Record<number, number>;
  score: number;
}

export interface AdaptiveQuestion {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}
