// Личные данные WT. Лежат только в этом браузере: ни в код, ни на сервер не попадают.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SharedExpense } from '../lib/money';

export interface Week {
  id: string;
  weekStart: string;
  hours: number;
  rate: number;
  tips: number;
  net: number | null;
  note: string;
}

export interface Spend {
  id: string;
  date: string;
  amount: number;
  category: string;
  note: string;
}

export const CATEGORIES = ['Жильё', 'Еда', 'Транспорт', 'Связь', 'Развлечения', 'Поездки', 'Прочее'] as const;

interface WtState {
  dates: { departure: string; start: string; end: string };
  done: Record<string, string>; // id шага → дата отметки
  taxPercent: number;
  weeks: Week[];
  spends: Spend[];
  goal: number;

  set: (patch: Partial<WtState>) => void;
  toggleStep: (id: string) => void;
  upsertWeek: (week: Week) => void;
  removeWeek: (id: string) => void;
  addSpend: (spend: Omit<Spend, 'id'>) => void;
  removeSpend: (id: string) => void;
}

const uid = () => crypto.randomUUID();

export const useWt = create<WtState>()(
  persist(
    (set) => ({
      dates: { departure: '', start: '', end: '' },
      done: {},
      taxPercent: 10,
      weeks: [],
      spends: [],
      goal: 0,

      set: (patch) => set(patch),
      toggleStep: (id) =>
        set((s) => {
          const done = { ...s.done };
          if (done[id]) delete done[id];
          else done[id] = new Date().toLocaleDateString('sv');
          return { done };
        }),
      upsertWeek: (week) =>
        set((s) => ({ weeks: [...s.weeks.filter((w) => w.id !== week.id), week].sort((a, b) => a.weekStart.localeCompare(b.weekStart)) })),
      removeWeek: (id) => set((s) => ({ weeks: s.weeks.filter((w) => w.id !== id) })),
      addSpend: (spend) => set((s) => ({ spends: [{ ...spend, id: uid() }, ...s.spends] })),
      removeSpend: (id) => set((s) => ({ spends: s.spends.filter((x) => x.id !== id) })),
    }),
    { name: 'road-trip-wt', version: 1 },
  ),
);

interface SplitState {
  people: string[];
  expenses: SharedExpense[];
  set: (patch: Partial<SplitState>) => void;
}

/** Расходы друзей в поездке. Пока тоже только в браузере того, кто их вводит. */
export const useSplit = create<SplitState>()(
  persist((set) => ({ people: [], expenses: [], set: (patch) => set(patch) }), { name: 'road-trip-split', version: 1 }),
);

export const newId = uid;
