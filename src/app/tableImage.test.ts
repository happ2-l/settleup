import { describe, expect, it } from 'vitest';
import { compute } from './compute';
import { markSent } from './edit';
import { sampleMeeting } from './model';
import { tableModel } from './tableImage';

describe('표 이미지에 들어갈 내용', () => {
  it('사람 × 차수 부담액, 예외, 불참, 합계', () => {
    const meeting = sampleMeeting();
    const computed = compute(meeting);
    if (!computed.ok) throw computed.error;
    const model = tableModel(meeting, computed.result);

    expect(model.rounds).toEqual([
      { no: '1차', place: '고깃집', total: '160,000' },
      { no: '2차', place: '술집', total: '60,000' },
    ]);
    const row = (name: string) => model.rows.find((r) => r.name === name)!;
    expect(row('철수')).toMatchObject({ cells: [{ amount: '40,000', tags: '' }, { amount: '20,000', tags: '' }], owed: '60,000', paid: '160,000', balance: '+100,000', sign: 1 });
    expect(row('지은')).toMatchObject({ cells: [{ amount: '20,000', tags: '술X' }, null], paid: '—', balance: '−20,000', sign: -1 });
    expect(row('현우').cells[0]).toEqual({ amount: '20,000', tags: '반만' });
    expect(model).toMatchObject({ owedTotal: '220,000', paidTotal: '220,000', hasSent: false });
  });

  it('보낸 기록이 있으면 이미 보냄 칸', () => {
    const meeting = markSent(sampleMeeting(), { from: 's2', to: 's0', amount: 40_000 });
    const computed = compute(meeting);
    if (!computed.ok) throw computed.error;
    const model = tableModel(meeting, computed.result);
    expect(model.hasSent).toBe(true);
    expect(model.rows.find((r) => r.name === '민수')).toMatchObject({ sent: '+40,000', balance: '−20,000' });
    expect(model.rows.find((r) => r.name === '철수')).toMatchObject({ sent: '−40,000' });
  });
});

describe('며칠짜리 표', () => {
  const trip = () => {
    const m = sampleMeeting();
    // 2차를 다음 날로
    return { ...m, date: '2026-12-01', rounds: [m.rounds[0]!, { ...m.rounds[1]!, date: '2026-12-02' }] };
  };

  it('전체 보기는 날짜 줄과 전체 합계', () => {
    const meeting = trip();
    const computed = compute(meeting);
    if (!computed.ok) throw computed.error;
    const model = tableModel(meeting, computed.result);
    expect(model.scope).toBe('all');
    expect(model.days).toEqual([
      { label: '12/1 (화)', span: 1 },
      { label: '12/2 (수)', span: 1 },
    ]);
    expect(model.dateText).toBe('12월 1일 (화) ~ 2일 (수)');
    expect(model.owedTotal).toBe('220,000');
  });

  it('하루만 고르면 그날 차수와 그날 부담·낸 돈만', () => {
    const meeting = trip();
    const computed = compute(meeting);
    if (!computed.ok) throw computed.error;
    const model = tableModel(meeting, computed.result, '2026-12-02');
    expect(model).toMatchObject({ scope: 'day', days: [], dateText: '12월 2일 (수)', owedTotal: '60,000', paidTotal: '60,000', hasSent: false });
    expect(model.rounds).toEqual([{ no: '2차', place: '술집', total: '60,000' }]);
    expect(model.rows.find((r) => r.name === '영희')).toMatchObject({ owed: '20,000', paid: '60,000' });
    expect(model.rows.find((r) => r.name === '지은')).toMatchObject({ cells: [null], owed: '0', paid: '—' });
  });

  it('하루짜리 모임이면 날짜를 골라도 전체', () => {
    const meeting = sampleMeeting();
    const computed = compute(meeting);
    if (!computed.ok) throw computed.error;
    expect(tableModel(meeting, computed.result, meeting.date).scope).toBe('all');
  });
});
