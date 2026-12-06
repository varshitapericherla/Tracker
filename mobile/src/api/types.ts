// Shapes returned by the backend (see backend/.../*Controller.java).

export type Tag = 'NEED' | 'WANT' | 'GROWTH' | 'INVEST';
export type CategoryType = 'EXPENSE' | 'LENDING' | 'INVESTMENT';
export type PeriodKind = 'WEEK' | 'MONTH' | 'YEAR';

export const TAGS: { id: Tag; label: string }[] = [
  { id: 'NEED', label: 'Need' },
  { id: 'WANT', label: 'Want' },
  { id: 'GROWTH', label: 'Growth' },
  { id: 'INVEST', label: 'Invest' },
];

export const tagLabel = (t: Tag | null | undefined) => TAGS.find((x) => x.id === t)?.label ?? '';

export interface User {
  id: string;
  email: string;
  name: string;
  currency: string;
  monthlyBudget: number | null;
  cycleStartDay: number;
  theme: 'dark' | 'light' | 'auto';
  accent: 'lime' | 'lavender';
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  type: CategoryType;
  monthlyLimit: number | null;
  defaultTag: Tag | null;
  sortOrder: number;
}

export interface Transaction {
  id: string;
  categoryId: string;
  amount: number; // positive = spent, negative = received
  occurredAt: string; // ISO instant
  note: string | null;
  tag: Tag | null;
  source: 'MANUAL' | 'IMPORT' | 'AI';
  clientId: string | null;
}

export interface CategorySpend {
  categoryId: string;
  name: string;
  emoji: string;
  color: string;
  spent: number;
  limit: number | null;
  entries: number;
}

export interface Insights {
  kind: PeriodKind;
  start: string; // yyyy-mm-dd
  end: string; // exclusive
  spent: number;
  received: number;
  budget: number | null;
  budgetLeft: number | null;
  safeToSpendPerDay: number | null;
  daysLeft: number;
  previousSpentSoFar: number;
  byCategory: CategorySpend[];
  byTag: Record<Tag, number>;
  untagged: number;
  owedToYou: number | null;
}

export interface CsvCategory {
  name: string;
  rows: number;
  total: number;
  suggestedCategoryId: string | null;
  suggestedEmoji: string;
}

export interface ImportPreview {
  rows: number;
  from: string | null;
  to: string | null;
  likelyDuplicates: number;
  categories: CsvCategory[];
  errorCount: number;
  errors: string[];
}

export interface ImportMapping {
  csvName: string;
  categoryId?: string;
  create?: { name: string; emoji: string; color: string };
}

export interface ImportResult {
  batchId: string | null;
  imported: number;
  skipped: number;
  categoriesCreated: number;
  errorRows: number;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  rowsImported: number;
  rowsSkipped: number;
  createdAt: string;
}

export interface AiStatus {
  enabled: boolean;
  provider: string;
  usedToday: number;
  dailyLimit: number;
}

export interface AiParsedEntry {
  amount: number;
  received: boolean;
  categoryId: string | null;
  date: string; // yyyy-mm-dd
  note: string | null;
  tag: Tag | null;
}

export interface AiReview {
  start: string;
  end: string; // exclusive
  headline: string;
  points: string[];
  suggestion: string;
  createdAt: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}
