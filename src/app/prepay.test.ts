import { describe, expect, it } from 'vitest';
import { compute } from './compute';
import {
  addGroup,
  addMembers,
  addRound,
  removeGroup,
  removeMember,
  setAttendanceMany,
  setEatersMany,
  setPrepayAll,
  setPrepayAmount,
  setPrepayOn,
  setPrepayTo,
  setTotal,
  toggleEater,
  updateGroup,
  updateItem,
  updateRound,
  addMenuItem,
  choosePayer,
} from './edit';
import { newMeeting, type Meeting } from './model';
import { prepaySummary, prepayTransfers } from './prepay';

/** 가람이 총무, 4명이 5만 원씩 미리 냄. 차수는 가람이 결제 */
function trip(spent: number[]): { m: Meeting; id: Record<string, string> } {
  let m = addMembers(newMeeting(), '가람 나래 다온 라온');
  const id = Object.fromEntries(m.members.map((f) => [f.name, f.id])) as Record<string, string>;
  for (const total of spent) {
    m = addRound(m);
    m = updateRound(m, m.rounds.at(-1)!.id, (r) => setTotal(r, total));
  }
  m = setPrepayAll(setPrepayOn(m, true), 50_000);
  return { m, id };
}

function transfers(m: Meeting) {
  const c = compute(m);
  if (!c.ok) throw c.error;
  const name = (x: string) => m.members.find((f) => f.id === x)!.name;
  return c.result.transfers.map((t) => `${name(t.from)}→${name(t.to)} ${t.amount}`);
}

describe('선입금', () => {
  it('모자라면 각자 더 낸다: 21만 원 썼으면 1인 52,500 → 2,500씩 더', () => {
    const { m } = trip([150_000, 60_000]);
    expect(transfers(m)).toEqual(['나래→가람 2500', '다온→가람 2500', '라온→가람 2500']);
    const c = compute(m);
    if (!c.ok) throw c.error;
    expect(prepaySummary(m, c.result)).toMatchObject({ collected: 200_000, spent: 210_000, diff: -10_000 });
  });

  it('남으면 총무가 돌려준다: 18만 원 썼으면 1인 45,000 → 5,000씩 돌려받기', () => {
    const { m } = trip([180_000]);
    expect(transfers(m)).toEqual(['가람→나래 5000', '가람→다온 5000', '가람→라온 5000']);
  });

  it('사람마다 낸 금액이 달라도: 덜 낸 사람은 더, 많이 낸 사람은 돌려받기', () => {
    let { m, id } = trip([200_000]); // 1인 50,000
    m = setPrepayAmount(m, id['나래']!, 30_000);
    m = setPrepayAmount(m, id['다온']!, 70_000);
    m = setPrepayAmount(m, id['라온']!, 0);
    expect(transfers(m)).toEqual(['나래→가람 20000', '라온→가람 50000', '가람→다온 20000']);
  });

  it('총무가 아닌 사람이 결제한 차수도 같이 정산된다', () => {
    let { m, id } = trip([200_000]);
    m = addRound(m);
    m = choosePayer(m, m.rounds.at(-1)!.id, id['나래']!);
    m = updateRound(m, m.rounds.at(-1)!.id, (r) => setTotal(r, 40_000)); // 1인 10,000 → 나래에게
    expect(transfers(m)).toEqual(['가람→나래 10000', '다온→나래 10000', '라온→나래 10000']);
  });

  it('총무 본인 몫은 송금 기록으로 만들지 않는다', () => {
    const { m, id } = trip([100_000]);
    expect(prepayTransfers(m).every((t) => t.from !== id['가람'])).toBe(true);
    expect(prepayTransfers(m)).toHaveLength(3);
  });

  it('총무를 바꾸고, 끌 수 있다', () => {
    let { m, id } = trip([200_000]);
    m = setPrepayTo(m, id['나래']!);
    expect(prepayTransfers(m).map((t) => t.to)).toEqual([id['나래'], id['나래'], id['나래']]);
    m = setPrepayOn(m, false);
    expect(prepayTransfers(m)).toEqual([]);
    expect('prepay' in m).toBe(false);
  });

  it('총무를 모임에서 빼면 선입금도 없어지고, 다른 사람을 빼면 그 사람 금액만 빠진다', () => {
    const { m, id } = trip([200_000]);
    expect(removeMember(m, id['가람']!).prepay).toBeUndefined();
    expect(removeMember(m, id['라온']!).prepay!.amounts).not.toHaveProperty(id['라온']!);
  });
});

describe('그룹', () => {
  it('그룹째로 참석·불참', () => {
    let m = addRound(addMembers(newMeeting(), '가람 나래 다온 라온 마루'));
    const id = Object.fromEntries(m.members.map((f) => [f.name, f.id])) as Record<string, string>;
    m = addGroup(m, '술파', [id['나래']!, id['라온']!]);
    const group = m.groups![0]!;
    let r = setAttendanceMany(m.rounds[0]!, group.memberIds, false, m.members);
    expect(r.participants.map((p) => p.memberId)).toEqual([id['가람'], id['다온'], id['마루']]);
    r = setAttendanceMany(r, group.memberIds, true, m.members);
    expect(r.participants.map((p) => p.memberId)).toEqual(m.members.map((f) => f.id));
  });

  it('그룹째로 먹은 사람 넣기 (참석한 사람만)', () => {
    let m = addRound(addMembers(newMeeting(), '가람 나래 다온'));
    const id = Object.fromEntries(m.members.map((f) => [f.name, f.id])) as Record<string, string>;
    let r = updateItem(addMenuItem(m.rounds[0]!), 0, { amount: 10_000 });
    r = setAttendanceMany(r, [id['다온']!], false, m.members);
    r = setEatersMany(r, 0, [id['나래']!, id['다온']!], true);
    expect(r.items![0]!.shares).toEqual({ [id['나래']!]: 1 });
    r = toggleEater(r, 0, id['가람']!);
    r = setEatersMany(r, 0, [id['가람']!, id['나래']!], false);
    expect(r.items![0]!.shares).toEqual({});
  });

  it('그룹 고치기·지우기, 멤버를 빼면 그룹에서도 빠진다', () => {
    let m = addMembers(newMeeting(), '가람 나래');
    const [a, b] = m.members.map((f) => f.id);
    m = addGroup(m, '  ', [a!, b!]);
    expect(m.groups![0]!.name).toBe('그룹 1');
    m = updateGroup(m, m.groups![0]!.id, { name: '1팀', memberIds: [a!] });
    expect(m.groups![0]).toMatchObject({ name: '1팀', memberIds: [a] });
    expect(removeMember(addGroup(m, 'x', [a!, b!]), b!).groups!.map((g) => g.memberIds)).toEqual([[a], [a]]);
    expect('groups' in removeGroup(m, m.groups![0]!.id)).toBe(false);
  });
});

describe('선입금 표시', () => {
  it('공유 글 첫 줄 아래에 모은 돈과 남거나 모자란 돈', async () => {
    const { shareText } = await import('./share');
    const { m } = trip([150_000, 60_000]);
    const c = compute(m);
    if (!c.ok) throw c.error;
    expect(shareText(m, c.result).split('\n')[1]).toBe('선입금 200,000원 (총무 가람) · 10,000원 모자람');
  });

  it('표: 선입금 칸은 따로, 이미 보냄 칸에는 보냈어요 도장만', async () => {
    const { tableModel } = await import('./tableImage');
    const { markSent } = await import('./edit');
    let { m, id } = trip([150_000, 60_000]);
    m = markSent(m, { from: id['나래']!, to: id['가람']!, amount: 2_500 });
    const c = compute(m);
    if (!c.ok) throw c.error;
    const model = tableModel(m, c.result);
    expect(model.prepaidTotal).toBe('200,000');
    expect(model.rows.find((r) => r.name === '나래')).toMatchObject({ prepaid: '50,000', sent: '+2,500', balance: '0' });
    expect(model.rows.find((r) => r.name === '다온')).toMatchObject({ prepaid: '50,000', sent: '—', balance: '−2,500' });
  });
});

describe('선입금만 내고 안 온 사람', () => {
  it('송금 횟수 최소 방식이어도 총무가 바로 돌려준다', async () => {
    const { setTransferMode, toggleAttendance } = await import('./edit');
    let { m, id } = trip([150_000]); // 1인 5만 선입금
    m = updateRound(m, m.rounds[0]!.id, (r) => toggleAttendance(r, id['라온']!, m.members)); // 라온 불참 → 3명이 5만씩
    m = setTransferMode(m, 'minimal');
    expect(transfers(m)).toEqual(['가람→라온 50000']);
  });
});

describe('총무가 모아서 나눠 주기', () => {
  it('선입금 총무가 기본 총무, 다른 사람으로 바꿀 수 있다', async () => {
    const { setTransferMode, setHub, choosePayer } = await import('./edit');
    const { hubOf } = await import('./prepay');
    let { m, id } = trip([200_000]);
    m = addRound(m);
    m = choosePayer(m, m.rounds.at(-1)!.id, id['나래']!);
    m = updateRound(m, m.rounds.at(-1)!.id, (r) => setTotal(r, 40_000)); // 나래가 4만 결제, 1인 1만
    m = setTransferMode(m, 'hub');
    expect(hubOf(m)).toBe(id['가람']);
    // 결제한 사람에게 방식이면 다온·라온 → 나래로 가던 돈이 가람을 거친다
    expect(transfers(m)).toEqual(['다온→가람 10000', '라온→가람 10000', '가람→나래 30000']);
    m = setHub(m, id['다온']!);
    expect(transfers(m).every((t) => t.includes('다온'))).toBe(true);
  });
});
