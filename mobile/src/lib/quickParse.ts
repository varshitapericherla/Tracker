// Free, offline type-to-add: "250 uber yesterday" → ₹250 · Transport · yesterday · "Uber".
// Handles the common cases on the phone. Only when it isn't sure does the app ask the AI.
import type { Category } from '@/api/types';
import { addDays, startOfDay } from './format';

export interface QuickEntry {
  amount: number | null;
  received: boolean;
  categoryId: string | null;
  date: Date;
  note: string;
  /** Amount and category both found: no need to ask the AI. */
  confident: boolean;
}

/** Everyday words → the starter category names they usually belong to. */
const KEYWORDS: Record<string, string[]> = {
  transport: ['uber', 'ola', 'rapido', 'auto', 'cab', 'taxi', 'metro', 'bus', 'petrol', 'diesel', 'fuel', 'parking', 'toll', 'bike'],
  food: ['swiggy', 'zomato', 'lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'chai', 'snack', 'snacks', 'pizza', 'burger', 'biryani', 'restaurant', 'cafe', 'food', 'juice', 'icecream'],
  groceries: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'grocery', 'groceries', 'vegetables', 'veggies', 'fruits', 'milk', 'dmart', 'kirana'],
  travel: ['flight', 'train', 'irctc', 'hotel', 'trip', 'airbnb', 'holiday', 'vacation'],
  bills: ['electricity', 'wifi', 'internet', 'broadband', 'recharge', 'bill', 'gas', 'water', 'dth', 'phone'],
  shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'clothes', 'shoes', 'shirt', 'dress', 'shopping'],
  health: ['medicine', 'medicines', 'doctor', 'pharmacy', 'hospital', 'clinic', 'gym', 'pharmeasy', 'tests', 'dentist'],
  fun: ['movie', 'movies', 'netflix', 'party', 'concert', 'game', 'games', 'bowling', 'pvr'],
  personal: ['haircut', 'salon', 'parlour', 'skincare', 'cosmetics', 'laundry'],
  rent: ['rent', 'pg', 'hostel'],
  subscriptions: ['spotify', 'prime', 'hotstar', 'youtube', 'subscription', 'icloud'],
  monthly: ['spotify', 'prime', 'hotstar', 'youtube', 'subscription', 'icloud'],
  'owe me': ['lent', 'owe', 'owes'],
  learning: ['course', 'book', 'books', 'udemy', 'class', 'classes', 'tuition'],
  gifts: ['gift', 'gifts', 'birthday'],
};

const RECEIVED_WORDS = ['got', 'received', 'refund', 'refunded', 'salary', 'cashback', 'returned', 'credited'];
const FILLER = ['rs', 'rs.', 'inr', '₹', 'for', 'on', 'at', 'paid', 'spent', 'to', 'the', 'a', 'in'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "250", "2k", "1,200", "₹99.50", "rs250" → number. */
function readAmount(word: string): number | null {
  const m = word.toLowerCase().replace(/^(₹|rs\.?|inr)/, '').match(/^(\d{1,3}(,\d{2,3})+|\d+)(\.\d{1,2})?(k)?$/);
  if (!m) return null;
  let n = Number((m[1] + (m[3] ?? '')).replace(/,/g, ''));
  if (m[4]) n *= 1000;
  return n > 0 ? n : null;
}

function readMonth(word: string): number {
  return MONTHS.indexOf(word.slice(0, 3));
}

export function quickParse(text: string, categories: Category[], now = new Date()): QuickEntry {
  const today = startOfDay(now);
  const words = text.trim().split(/\s+/).filter(Boolean);
  const used = new Set<number>();
  let amount: number | null = null;
  let date = today;
  let received = false;

  words.forEach((raw, i) => {
    const w = raw.toLowerCase().replace(/[.,!?]+$/, '');
    if (amount === null) {
      const a = readAmount(raw.replace(/[!?]+$/, ''));
      if (a !== null) {
        amount = a;
        used.add(i);
        return;
      }
    }
    if (w === 'today') return used.add(i);
    if (w === 'yesterday' || w === 'yday') {
      date = addDays(today, -1);
      return used.add(i);
    }
    const d = DAYS.indexOf(w);
    if (d >= 0) {
      const back = (today.getDay() - d + 7) % 7 || 7; // the most recent one before today
      date = addDays(today, -back);
      return used.add(i);
    }
    // "3rd", "3 dec", "dec 3"
    const ord = w.match(/^(\d{1,2})(st|nd|rd|th)$/);
    const next = words[i + 1]?.toLowerCase() ?? '';
    const prev = words[i - 1]?.toLowerCase() ?? '';
    const dayNum = ord ? Number(ord[1]) : /^\d{1,2}$/.test(w) && readMonth(next) >= 0 ? Number(w) : null;
    if (dayNum && dayNum <= 31) {
      const month = readMonth(next) >= 0 ? readMonth(next) : today.getMonth();
      let candidate = new Date(today.getFullYear(), month, dayNum);
      if (candidate > today) candidate = new Date(today.getFullYear() - (readMonth(next) >= 0 ? 1 : 0), month - (readMonth(next) >= 0 ? 0 : 1), dayNum);
      date = candidate;
      used.add(i);
      if (readMonth(next) >= 0) used.add(i + 1);
      return;
    }
    if (readMonth(w) >= 0 && /^\d{1,2}$/.test(next) && !/^\d/.test(prev)) {
      let candidate = new Date(today.getFullYear(), readMonth(w), Number(next));
      if (candidate > today) candidate = new Date(today.getFullYear() - 1, readMonth(w), Number(next));
      date = candidate;
      used.add(i);
      used.add(i + 1);
      return;
    }
    if (RECEIVED_WORDS.includes(w)) {
      received = true;
      if (w !== 'refund' && w !== 'salary' && w !== 'cashback') used.add(i);
    }
  });

  // Category: its own name in the text wins, then everyday keywords.
  const lower = words.map((w) => w.toLowerCase().replace(/[.,!?]+$/, ''));
  const joined = ` ${lower.join(' ')} `;
  let category: Category | undefined = categories.find((c) => joined.includes(` ${c.name.toLowerCase()} `));
  if (category) {
    const nameWords = category.name.toLowerCase().split(/\s+/);
    lower.forEach((w, i) => nameWords.includes(w) && used.add(i));
  } else {
    for (const c of categories) {
      const keys = KEYWORDS[c.name.toLowerCase()];
      if (keys && lower.some((w) => keys.includes(w))) {
        category = c;
        break;
      }
    }
  }

  const note = words
    .filter((_, i) => !used.has(i))
    .filter((w) => !FILLER.includes(w.toLowerCase()))
    .join(' ')
    .trim();

  return {
    amount,
    received,
    categoryId: category?.id ?? null,
    date,
    note: note ? note[0].toUpperCase() + note.slice(1) : '',
    confident: amount !== null && !!category,
  };
}
