import type { MemberId, SettlementResult, Transfer, Won } from '../engine';
import type { Meeting } from './model';

// 선입금(회비): 각자 총무에게 미리 낸 돈. 계산할 때는 '이미 보낸 송금'과 똑같이 친다.
// 그래서 모자라면 더 내고, 남으면 총무가 돌려주는 송금이 자동으로 나온다.

/** 총무가 모임에 있으면 선입금 설정, 아니면 없음 */
export function activePrepay(m: Meeting): Meeting['prepay'] {
  return m.prepay && m.members.some((f) => f.id === m.prepay!.to) ? m.prepay : undefined;
}

/** 엔진에 넘길 송금 기록: 각자 → 총무. 총무 본인 몫과 0원은 뺀다 */
export function prepayTransfers(m: Meeting): Transfer[] {
  const p = activePrepay(m);
  if (!p) return [];
  return m.members
    .map((f) => ({ from: f.id, to: p.to, amount: p.amounts[f.id] ?? 0 }))
    .filter((t) => t.from !== t.to && t.amount > 0);
}

export interface PrepaySummary {
  to: MemberId;
  /** 모은 돈 (총무 본인 몫 포함) */
  collected: Won;
  /** 총무가 결제한 돈 */
  spent: Won;
  /** 모은 돈 − 총무가 쓴 돈. +면 남음, −면 모자람 */
  diff: Won;
  people: { memberId: MemberId; prepaid: Won; owed: Won }[];
}

export function prepaySummary(m: Meeting, result: SettlementResult): PrepaySummary | undefined {
  const p = activePrepay(m);
  if (!p) return undefined;
  const collected = m.members.reduce((s, f) => s + (p.amounts[f.id] ?? 0), 0);
  const spent = m.rounds.reduce((s, r) => s + (r.payments[p.to] ?? 0), 0);
  return {
    to: p.to,
    collected,
    spent,
    diff: collected - spent,
    people: result.members.map((r) => ({ memberId: r.memberId, prepaid: p.amounts[r.memberId] ?? 0, owed: r.owed })),
  };
}

/** 사람별 선입금 (없으면 0). 표에서 '이미 보냄'과 나눠 보여줄 때 쓴다 */
export function prepaidBy(m: Meeting, id: MemberId): { sent: Won; received: Won } {
  const transfers = prepayTransfers(m);
  return {
    sent: transfers.filter((t) => t.from === id).reduce((s, t) => s + t.amount, 0),
    received: transfers.filter((t) => t.to === id).reduce((s, t) => s + t.amount, 0),
  };
}

/** '총무가 모아서' 방식의 총무: 직접 고른 사람 → 선입금 총무 → 기억한 결제자 → 첫 멤버 */
export function hubOf(m: Meeting): MemberId | undefined {
  const known = (id: MemberId | undefined) => (id && m.members.some((f) => f.id === id) ? id : undefined);
  return known(m.hub) ?? activePrepay(m)?.to ?? known(m.defaultPayer) ?? m.members[0]?.id;
}
