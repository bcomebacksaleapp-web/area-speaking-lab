export type Framework = 'area' | 'scqa' | 'scqr';
/**
 * AREA: answer/reason/example/action.
 * SCQA: situation/complication/question/finalAnswer (communication: short Answer).
 * SCQR: situation/complication/question/solution (problem solving: multi-step Resolution).
 */
export type Stage = 'answer' | 'reason' | 'example' | 'action' | 'situation' | 'complication' | 'question' | 'finalAnswer' | 'solution';
export const FRAMEWORK_STAGES: Record<Framework, Stage[]> = {
  area: ['answer', 'reason', 'example', 'action'],
  scqa: ['situation', 'complication', 'question', 'finalAnswer'],
  scqr: ['situation', 'complication', 'question', 'solution'],
};
export const stagesOf = (f: Framework | undefined): Stage[] => FRAMEWORK_STAGES[f ?? 'area'];
export type Level = 1 | 2 | 3 | 4;
export type CategoryId = 'site' | 'civil' | 'procurement' | 'pm' | 'meeting';
/** 'think' = plan with SCQR first, then speak the answer with AREA */
export type PracticeMode = 'full' | 'stage' | 'timed' | 'think';

export type PlanKey = 'situation' | 'complication' | 'question' | 'solution';
export const PLAN_KEYS: PlanKey[] = ['situation', 'complication', 'question', 'solution'];
export type Plan = Record<PlanKey, string>;
export const emptyPlan = (): Plan => ({ situation: '', complication: '', question: '', solution: '' });

export interface PlanCheck {
  filled: number; // plan sections written (0-4)
  steps: number; // steps found in the Resolution
  coverage: number | null; // share of English plan keywords that were spoken; null if the plan has too few English words
  missing: string[]; // plan keywords not spoken
  notes: string[]; // Thai explanations
}

export interface Scenario {
  id: string;
  framework: Framework;
  category: CategoryId;
  topic: string;
  level: Level;
  question: string;
  thai: string;
  vocab: string[];
  /** sample answer for each stage of this scenario's framework */
  sample: Partial<Record<Stage, string>>;
}

export interface VocabItem {
  en: string;
  th: string;
  pron: string;
  example: string;
  cat: CategoryId;
  /** Thai reading aid (from SITE VOCAB), e.g. สแกฟ-โฟล-ดิ้ง */
  reading?: string;
  /** 'site' = term that came from the SITE VOCAB app */
  src?: 'site';
  /** term exists in both apps */
  shared?: boolean;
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
  /** only for think-then-speak sessions */
  plan?: PlanCheck;
  /** missing on feedback saved before SCQA existed */
  framework?: Framework;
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
  /** missing on sessions saved before SCQR existed (= 'area') */
  framework?: Framework;
  mode: PracticeMode;
  stagePracticed?: Stage;
  answers: Record<Stage, string>;
  /** SCQR plan written before speaking (mode 'think') */
  plan?: Plan;
  /** last change (ISO); used to merge devices. Missing on old sessions = `date`. */
  updatedAt?: string;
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
  /** Thai read-aloud style (pitch/rate preset) and preferred voice name ('' = auto, male first) */
  thaiStyle: 'normal' | 'playful' | 'calm' | 'serious' | 'excited' | 'deep';
  thaiVoice: string;
  /** preferred English read-aloud voice (voiceURI), '' = automatic */
  enVoice: string;
}

export interface AppData {
  version: 1;
  sessions: Session[];
  favorites: string[];
  /** when favorites last changed (ISO), for cloud sync */
  favoritesAt?: string;
  /** sessions deleted on this device (id -> ISO), so a deletion also reaches other devices */
  deleted?: Record<string, string>;
  /** vocabulary marked as learned (English term as shown in VOCAB) — shared with SITE VOCAB */
  known?: string[];
  /** per-term change stamps for favourites/known, merged with SITE VOCAB through users/{uid}/shared/vocab */
  vocabStamps?: VocabStamps;
  settings: Settings;
}

/** key = lower-case English term; newest `t` (ISO) wins per key */
export type StampMap = Record<string, { v: boolean; t: string }>;
export interface VocabStamps { known: StampMap; fav: StampMap }

export const emptyAnswers = (): Record<Stage, string> => ({ answer: '', reason: '', example: '', action: '', situation: '', complication: '', question: '', finalAnswer: '', solution: '' });
export const emptySecs = (): Record<Stage, number> => ({ answer: 0, reason: 0, example: 0, action: 0, situation: 0, complication: 0, question: 0, finalAnswer: 0, solution: 0 });
