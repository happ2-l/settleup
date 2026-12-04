import { describe, expect, it } from 'vitest';
import { addDays, dayGroups, isMultiDay, roundDate, sortRoundsByDate } from './days';
import { addMembers, addRound, setMeetingDate, setRoundDate } from './edit';
import { dateRangeLabel, shortDateLabel } from './format';
import { newMeeting, type Meeting } from './model';

function trip(): Meeting {
  let m = addMembers({ ...newMeeting(), date: '2026-12-01' }, '가람 나래');
  m = addRound(m); // 12/1
  m = addRound(m); // 12/1
  m = addRound(m, '2026-12-02');
  m = addRound(m); // 마지막 차수와 같은 날 → 12/2
  return m;
}

describe('날짜', () => {
  it('날짜 더하기는 달·해가 바뀌어도 맞다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('짧은 날짜와 기간 표시', () => {
    expect(shortDateLabel('2026-12-01')).toBe('12/1 (화)');
    expect(dateRangeLabel('2026-12-01', '2026-12-03')).toBe('12월 1일 (화) ~ 3일 (목)');
    expect(dateRangeLabel('2026-11-30', '2026-12-02')).toBe('11월 30일 (월) ~ 12월 2일 (수)');
    expect(dateRangeLabel('2026-12-01', '2026-12-01')).toBe('12월 1일 (화)');
  });
});

describe('날짜별 차수', () => {
  it('새 차수는 마지막 차수와 같은 날, 모임 날짜와 같으면 따로 저장하지 않는다', () => {
    const m = trip();
    expect(m.rounds.map((r) => r.date)).toEqual([undefined, undefined, '2026-12-02', '2026-12-02']);
    expect(isMultiDay(m)).toBe(true);
    expect(dayGroups(m).map((g) => [g.date, g.rounds.map((x) => x.index)])).toEqual([
      ['2026-12-01', [0, 1]],
      ['2026-12-02', [2, 3]],
    ]);
  });

  it('하루짜리는 날짜로 나누지 않는다', () => {
    expect(isMultiDay(addRound(addRound(addMembers(newMeeting(), '가람'))))).toBe(false);
  });

  it('차수 날짜를 바꾸면 날짜 순으로 다시 줄 선다', () => {
    let m = trip();
    const last = m.rounds[3]!.id;
    m = setRoundDate(m, last, '2026-11-30');
    expect(m.rounds[0]!.id).toBe(last);
    expect(m.rounds.map((r) => roundDate(m, r))).toEqual(['2026-11-30', '2026-12-01', '2026-12-01', '2026-12-02']);
    // 모임 날짜로 되돌리면 따로 저장한 날짜는 지운다
    m = setRoundDate(m, last, '2026-12-01');
    expect('date' in m.rounds.find((r) => r.id === last)!).toBe(false);
  });

  it('앞쪽 날짜를 끼워 넣어도 날짜 순', () => {
    const m = addRound(trip(), '2026-11-30');
    expect(m.rounds.map((r) => roundDate(m, r))).toEqual(['2026-11-30', '2026-12-01', '2026-12-01', '2026-12-02', '2026-12-02']);
  });

  it('하루짜리 모임 날짜를 바꾸면 차수가 다 같이 옮겨 간다', () => {
    const m = setMeetingDate(addRound(addRound(addMembers({ ...newMeeting(), date: '2026-12-01' }, '가람'))), '2026-12-05');
    expect(m.rounds.map((r) => roundDate(m, r))).toEqual(['2026-12-05', '2026-12-05']);
  });

  it('며칠짜리 모임 날짜를 바꿔도 각 차수 날짜는 그대로', () => {
    const before = trip();
    const m = setMeetingDate(before, '2026-11-30');
    expect(m.rounds.map((r) => roundDate(m, r))).toEqual(before.rounds.map((r) => roundDate(before, r)));
    expect(m.date).toBe('2026-11-30');
  });

  it('정렬은 같은 날 안에서 원래 순서를 지킨다', () => {
    const m = trip();
    const shuffled = [m.rounds[2]!, m.rounds[0]!, m.rounds[3]!, m.rounds[1]!];
    expect(sortRoundsByDate(m, shuffled).map((r) => r.id)).toEqual([m.rounds[0]!.id, m.rounds[1]!.id, m.rounds[2]!.id, m.rounds[3]!.id]);
  });
});
