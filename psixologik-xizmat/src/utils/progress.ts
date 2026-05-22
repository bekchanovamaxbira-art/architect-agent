import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Progress } from '../data/types';

const STORAGE_KEY = 'psixologik_xizmat_progress';

export function emptyProgress(): Progress {
  return {
    familiya: '',
    ism: '',
    sharif: '',
    guruh: '',
    yonalish: '',
    testAnswers: {},
    caseAnswers: {},
    testStarted: {},
    caseStarted: {},
    feynmanResults: {},
    cardProgress: {},
    streak: 0,
    lastDate: '',
    adaptiveResults: {},
    finalExamScore: null,
    finalExamAnswers: {},
  };
}

export async function loadProgress(): Promise<Progress> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...emptyProgress(), ...JSON.parse(raw) };
    }
  } catch {
    /* ignore */
  }
  return emptyProgress();
}

export async function saveProgress(p: Progress): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function hasProfile(p: Progress): boolean {
  return !!(p.familiya && p.ism && p.guruh && p.yonalish);
}

export function bumpStreak(p: Progress): Progress {
  const today = new Date().toISOString().slice(0, 10);
  if (p.lastDate === today) return p;

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streak = p.lastDate === yesterday ? p.streak + 1 : 1;

  return { ...p, streak, lastDate: today };
}

export function getTopicTestScore(p: Progress, topicId: string, testCount: number): number {
  const answers = p.testAnswers[topicId] || {};
  return Object.keys(answers).length > 0
    ? Object.values(answers).filter((v, i) => v !== undefined).length
    : 0;
}
