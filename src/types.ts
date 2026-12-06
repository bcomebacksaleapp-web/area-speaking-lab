export type Stage = 'answer' | 'reason' | 'example' | 'action';
export const STAGES: Stage[] = ['answer', 'reason', 'example', 'action'];
export type Level = 1 | 2 | 3 | 4;
export type CategoryId = 'site' | 'civil' | 'procurement' | 'pm' | 'meeting';
export type PracticeMode = 'full' | 'stage' | 'timed';

export interface Scenario {
  id: string;
  category: CategoryId;
  topic: string;
  level: Level;
  question: string;
  thai: string;
  vocab: string[];
  /** AREA practice sequence: sample answer for each stage */
  sample: Record<Stage, string>;
}

export interface VocabItem {
  en: string;
  th: string;
  pron: string;
  example: string;
  cat: CategoryId;
}

export interface CategoryScores {
  structure: number;
  grammar: number;
  vocabulary: number;
  clarity: number;
}

export interface GrammarFix {
  wrong: string;
  right: string;
  thai: string;
}

export interface Feedback {
  source: 'local' | 'ai';
  total: number;
  scores: CategoryScores;
  /** stages that were evaluated (single-stage practice evaluates one) */
  evaluated: Stage[];
  missing: Stage[];
  grammar: GrammarFix[];
  betterSentences: { original: string; better: string; thai: string }[];
  vocabulary: { word: string; thai: string }[];
  notes: string[]; // Thai explanations
  suggested: string; // complete natural English response
}

export interface Session {
  id: string;
  date: string; // ISO
  scenarioId: string;
  question: string;
  level: Level;
  category: CategoryId;
  mode: PracticeMode;
  stagePracticed?: Stage;
  answers: Record<Stage, string>;
  transcript: string; // combined response
  durationSec: number;
  score: number;
  feedback: Feedback;
}

export interface Settings {
  aiEndpoint: string;
  useAi: boolean;
  recognitionLang: 'en-US' | 'en-GB';
  speechRate: number;
  showSamples: boolean;
  /** record audio for replay alongside speech recognition (off by default on iOS, where both at once is unreliable) */
  recordAudio: boolean;
}

export interface AppData {
  version: 1;
  sessions: Session[];
  favorites: string[];
  settings: Settings;
}

export const emptyAnswers = (): Record<Stage, string> => ({ answer: '', reason: '', example: '', action: '' });
