import { dateLabel, dateRangeLabel } from './format';
import type { Meeting, MeetingRound } from './model';

// 며칠에 걸친 정산: 차수마다 날짜가 있고, 날짜를 따로 안 정한 차수는 모임 날짜를 따른다

export const roundDate = (m: Meeting, r: MeetingRound): string => r.date ?? m.date;

/** 차수가 이틀 이상에 걸쳐 있는지. 하루짜리면 날짜로 나눠 보여줄 필요가 없다 */
export function isMultiDay(m: Meeting): boolean {
  return new Set(m.rounds.map((r) => roundDate(m, r))).size > 1;
}

export interface DayGroup {
  date: string;
  /** 그날 차수와 전체에서의 순서(index). 'N차' 번호는 전체 순서를 쓴다 */
  rounds: { round: MeetingRound; index: number }[];
}

/** 날짜 순으로 묶는다. 같은 날 안에서는 원래 순서 */
export function dayGroups(m: Meeting): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  m.rounds.forEach((round, index) => {
    const date = roundDate(m, round);
    const group = groups.get(date) ?? { date, rounds: [] };
    group.rounds.push({ round, index });
    groups.set(date, group);
  });
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 날짜 순으로 안정 정렬. 같은 날이면 원래 순서 그대로 */
export function sortRoundsByDate(m: Meeting, rounds: MeetingRound[]): MeetingRound[] {
  return rounds
    .map((round, index) => ({ round, index, date: roundDate(m, round) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index)
    .map((x) => x.round);
}

/** "2026-12-01" + 1 → "2026-12-02" */
export function addDays(date: string, days: number): string {
  const [y, mo, d] = date.split('-').map(Number);
  if (!y || !mo || !d) return date;
  const next = new Date(Date.UTC(y, mo - 1, d + days));
  return next.toISOString().slice(0, 10);
}

/** 모임 날짜 표시: 하루면 "12월 1일 (화)", 며칠이면 "12월 1일 (화) ~ 3일 (목)" */
export function meetingDateLabel(m: Meeting): string {
  const groups = dayGroups(m);
  if (groups.length < 2) return dateLabel(m.rounds.length ? groups[0]!.date : m.date);
  return dateRangeLabel(groups[0]!.date, groups.at(-1)!.date);
}

/** 고른 날의 차수만 (null이면 전체) */
export function roundsOn(m: Meeting, day: string | null): { round: MeetingRound; index: number }[] {
  return m.rounds.map((round, index) => ({ round, index })).filter(({ round }) => !day || roundDate(m, round) === day);
}
