import { useMemo } from 'react';
import { blockForWeek, getWeek, lastLoadedWeek, PROGRAM } from '@/program/program';
import { diffDays } from '@/domain/dates';
import { dayIndexOf, programDay, sessionsOn, startDate, todayISO, weekOf } from '@/domain/schedule';
import { useStore } from './store';

/** Whole state (data + actions). Metric functions accept it as LockInState. */
export const useAppState = () => useStore();

export function useToday() {
  const devDate = useStore((s) => s.settings.devDate);
  return useMemo(() => todayISO({ settings: { devDate } as never }), [devDate]);
}

export function useTodayContext() {
  const state = useStore();
  const today = todayISO(state);
  const start = startDate(state);
  const week = weekOf(state, today);
  const dayIdx = dayIndexOf(state, today);
  const beforeStart = today < start;
  const weekData = getWeek(week);
  const block = blockForWeek(Math.max(1, Math.min(week, PROGRAM.totalWeeks)));
  return {
    state,
    today,
    start,
    week,
    dayIdx,
    beforeStart,
    daysUntilStart: diffDays(start, today),
    weekData,
    block,
    template: programDay(state, today),
    sessions: sessionsOn(state, today),
    afterLoaded: week > lastLoadedWeek(),
    afterProgram: week > PROGRAM.totalWeeks,
    deload: !!weekData?.deload,
  };
}
