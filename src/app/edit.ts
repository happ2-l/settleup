import type { Item, MemberId, Participant, Transfer } from '../engine';
import { ALCOHOL, shortId, type Friend, type FriendGroup, type Meeting, type MeetingRound, type PayInfo, type TransferMode } from './model';
import { isMultiDay, roundDate, sortRoundsByDate } from './days';
import { cleanPay } from './pay';

// 화면에서 쓰는 수정 함수들. 모두 새 객체를 돌려준다.

const touch = (m: Meeting): Meeting => ({ ...m, updatedAt: Date.now() });

function omit<T extends object, K extends keyof T>(obj: T, key: K): Omit<T, K> {
  const { [key]: _, ...rest } = obj;
  return rest;
}

function omitKey<V>(record: Record<string, V>, key: string): Record<string, V> {
  const { [key]: _, ...rest } = record;
  return rest;
}

// ── 멤버 ──────────────────────────────────────────────

/** "철수 영희, 민수"처럼 여러 명을 한 번에 추가. 새 멤버는 기존 차수에도 참석자로 들어간다 */
export function addMembers(m: Meeting, text: string): Meeting {
  const taken = new Set(m.members.map((f) => f.name));
  const ids = new Set(m.members.map((f) => f.id));
  const fresh: Friend[] = [];
  for (const name of text.split(/[\s,]+/).filter(Boolean)) {
    if (taken.has(name)) continue;
    taken.add(name);
    let id = shortId();
    while (ids.has(id)) id = shortId();
    ids.add(id);
    fresh.push({ id, name });
  }
  if (fresh.length === 0) return m;
  return touch({
    ...m,
    members: [...m.members, ...fresh],
    rounds: m.rounds.map((r) => ({ ...r, participants: [...r.participants, ...fresh.map((f) => ({ memberId: f.id }))] })),
  });
}

export function updateMember(m: Meeting, id: MemberId, patch: { name?: string; pay?: PayInfo }): Meeting {
  return touch({
    ...m,
    members: m.members.map((f) => {
      if (f.id !== id) return f;
      const next: Friend = { ...f, ...(patch.name !== undefined && patch.name.trim() ? { name: patch.name.trim() } : {}) };
      if (patch.pay === undefined) return next;
      const pay = cleanPay(patch.pay);
      return pay ? { ...next, pay } : omit(next, 'pay');
    }),
  });
}

/** 멤버를 빼면 모든 차수의 참석자·메뉴·결제와 송금 기록에서도 빠진다 */
export function removeMember(m: Meeting, id: MemberId): Meeting {
  const members = m.members.filter((f) => f.id !== id);
  const { defaultPayer, prepay, groups, hub, ...rest } = m;
  const nextPrepay = prepay && prepay.to !== id ? { ...prepay, amounts: omitKey(prepay.amounts, id) } : undefined;
  return touch({
    ...rest,
    ...(defaultPayer && defaultPayer !== id ? { defaultPayer } : {}),
    ...(hub && hub !== id ? { hub } : {}),
    ...(nextPrepay ? { prepay: nextPrepay } : {}),
    ...(groups ? { groups: groups.map((g) => ({ ...g, memberIds: g.memberIds.filter((x) => x !== id) })) } : {}),
    members,
    rounds: m.rounds.map((r) => {
      const next = withoutParticipant(r, id);
      if (!(id in r.payments)) return next;
      if (r.multiPay) return { ...next, payments: omitKey(r.payments, id) };
      return { ...next, payments: members[0] ? { [members[0].id]: charged(r) } : {} };
    }),
    repayments: m.repayments.filter((t) => t.from !== id && t.to !== id),
  });
}

// ── 차수 ──────────────────────────────────────────────

/** 차수 추가. 날짜를 안 주면 마지막 차수와 같은 날 */
export function addRound(m: Meeting, date?: string): Meeting {
  const previous = m.rounds.at(-1);
  // 결제자를 한 번 골랐으면 그 사람으로 고정, 아니면 마지막 차수 결제자
  const remembered = m.members.some((f) => f.id === m.defaultPayer) ? m.defaultPayer : undefined;
  const payer = remembered ?? (previous && payerOf(previous)) ?? m.members[0]?.id;
  const day = date ?? (previous ? roundDate(m, previous) : m.date);
  const round: MeetingRound = {
    id: shortId(),
    name: '',
    total: 0,
    participants: m.members.map((f) => ({ memberId: f.id })),
    payments: payer ? { [payer]: 0 } : {},
    ...(day !== m.date ? { date: day } : {}),
  };
  return touch({ ...m, rounds: sortRoundsByDate(m, [...m.rounds, round]) });
}

/** 차수 날짜를 바꾸고 날짜 순으로 다시 줄 세운다. 모임 날짜와 같으면 따로 저장하지 않는다 */
export function setRoundDate(m: Meeting, roundId: string, date: string): Meeting {
  if (!date) return m;
  const rounds = m.rounds.map((r) => {
    if (r.id !== roundId) return r;
    return date === m.date ? omit(r, 'date') : { ...r, date };
  });
  return touch({ ...m, rounds: sortRoundsByDate(m, rounds) });
}

/**
 * 모임 날짜를 바꾼다. 하루짜리면 모든 차수가 같이 옮겨 가고,
 * 며칠짜리면 각 차수는 원래 날짜에 그대로 둔다.
 */
export function setMeetingDate(m: Meeting, date: string): Meeting {
  if (!date) return m;
  if (!isMultiDay(m)) return touch({ ...m, date, rounds: m.rounds.map((r) => omit(r, 'date')) });
  const next = { ...m, date };
  const rounds = m.rounds.map((r) => {
    const day = roundDate(m, r);
    return day === date ? omit(r, 'date') : { ...r, date: day };
  });
  return touch({ ...next, rounds: sortRoundsByDate(next, rounds) });
}

export function updateRound(m: Meeting, roundId: string, fn: (r: MeetingRound) => MeetingRound): Meeting {
  return touch({ ...m, rounds: m.rounds.map((r) => (r.id === roundId ? fn(r) : r)) });
}

export function removeRound(m: Meeting, roundId: string): Meeting {
  return touch({ ...m, rounds: m.rounds.filter((r) => r.id !== roundId) });
}

/** 실제 결제액 (총액 − 할인) */
export const charged = (r: MeetingRound) => r.total - (r.discount ?? 0);

/** 결제자 한 명 모드에서의 결제자 (여러 명이면 가장 많이 낸 사람) */
export function payerOf(r: MeetingRound): MemberId | undefined {
  let top: [MemberId, number] | undefined;
  for (const entry of Object.entries(r.payments)) if (!top || entry[1] > top[1]) top = entry;
  return top?.[0];
}

/** 결제자 한 명 모드면 그 사람이 결제액 전부를 낸 것으로 맞춘다 */
function syncPayment(r: MeetingRound): MeetingRound {
  if (r.multiPay) return r;
  const payer = payerOf(r);
  return payer ? { ...r, payments: { [payer]: charged(r) } } : r;
}

export const setTotal = (r: MeetingRound, total: number) => syncPayment({ ...r, total });

export const setDiscount = (r: MeetingRound, discount: number) =>
  syncPayment(discount > 0 ? { ...r, discount } : omit(r, 'discount'));

export const setPayer = (r: MeetingRound, id: MemberId): MeetingRound => ({ ...r, payments: { [id]: charged(r) } });

/** 화면에서 결제자를 고르면 그 차수에 넣고, 앞으로 추가할 차수의 기본 결제자로도 기억한다 */
export function choosePayer(m: Meeting, roundId: string, id: MemberId): Meeting {
  return touch({ ...m, defaultPayer: id, rounds: m.rounds.map((r) => (r.id === roundId ? setPayer(r, id) : r)) });
}

export function setMultiPay(r: MeetingRound, on: boolean): MeetingRound {
  return on ? { ...r, multiPay: true } : syncPayment(omit(r, 'multiPay'));
}

export function setPayment(r: MeetingRound, id: MemberId, amount: number): MeetingRound {
  return { ...r, payments: amount > 0 ? { ...r.payments, [id]: amount } : omitKey(r.payments, id) };
}

export const alcoholOf = (r: MeetingRound) => r.items?.find((i) => i.category === ALCOHOL)?.amount ?? 0;

export function setAlcohol(r: MeetingRound, amount: number): MeetingRound {
  const others = (r.items ?? []).filter((i) => i.category !== ALCOHOL);
  const items = amount > 0 ? [{ name: '술', category: ALCOHOL, amount }, ...others] : others;
  return items.length ? { ...r, items } : omit(r, 'items');
}

// ── 참석자 ────────────────────────────────────────────

export const isAttending = (r: MeetingRound, id: MemberId) => r.participants.some((p) => p.memberId === id);

function withoutParticipant(r: MeetingRound, id: MemberId): MeetingRound {
  const items = r.items?.map((item) => (item.shares ? { ...item, shares: omitKey(item.shares, id) } : item));
  return { ...r, participants: r.participants.filter((p) => p.memberId !== id), ...(items ? { items } : {}) };
}

/** 참석 여부를 바꾼다. 참석자 순서는 멤버 순서를 따른다 */
export function toggleAttendance(r: MeetingRound, id: MemberId, order: readonly Friend[]): MeetingRound {
  if (isAttending(r, id)) return withoutParticipant(r, id);
  const rank = (memberId: MemberId) => order.findIndex((f) => f.id === memberId);
  const participants = [...r.participants, { memberId: id }].sort((a, b) => rank(a.memberId) - rank(b.memberId));
  return { ...r, participants };
}

/** 전원 참석 (이미 있던 사람의 예외 설정은 유지) 또는 모두 빼기 */
export function setAllAttending(r: MeetingRound, attending: boolean, order: readonly Friend[]): MeetingRound {
  if (!attending) {
    const items = r.items?.map((item) => (item.shares ? { ...item, shares: {} } : item));
    return { ...r, participants: [], ...(items ? { items } : {}) };
  }
  const existing = new Map(r.participants.map((p) => [p.memberId, p]));
  return { ...r, participants: order.map((f) => existing.get(f.id) ?? { memberId: f.id }) };
}

function patchParticipant(r: MeetingRound, id: MemberId, fn: (p: Participant) => Participant): MeetingRound {
  return { ...r, participants: r.participants.map((p) => (p.memberId === id ? fn(p) : p)) };
}

export const setDrinks = (r: MeetingRound, id: MemberId, drinks: boolean) =>
  patchParticipant(r, id, (p) => {
    const excludes = (p.excludes ?? []).filter((c) => c !== ALCOHOL);
    if (!drinks) excludes.push(ALCOHOL);
    return excludes.length ? { ...p, excludes } : omit(p, 'excludes');
  });

export const setWeight = (r: MeetingRound, id: MemberId, weight: number) =>
  patchParticipant(r, id, (p) => (weight === 1 ? omit(p, 'weight') : { ...p, weight }));

/** undefined면 고정 해제 (비율대로 냄), 0이면 면제 */
export const setFixed = (r: MeetingRound, id: MemberId, fixed: number | undefined) =>
  patchParticipant(r, id, (p) => (fixed === undefined ? omit(p, 'fixed') : { ...p, fixed }));

// ── 따로 나눌 메뉴 ─────────────────────────────────────

export function addMenuItem(r: MeetingRound): MeetingRound {
  return { ...r, items: [...(r.items ?? []), { name: '', amount: 0, shares: {} }] };
}

export function updateItem(r: MeetingRound, index: number, patch: Partial<Pick<Item, 'name' | 'amount'>>): MeetingRound {
  return { ...r, items: (r.items ?? []).map((item, i) => (i === index ? { ...item, ...patch } : item)) };
}

export function removeItem(r: MeetingRound, index: number): MeetingRound {
  const items = (r.items ?? []).filter((_, i) => i !== index);
  return items.length ? { ...r, items } : omit(r, 'items');
}

export function toggleEater(r: MeetingRound, index: number, id: MemberId): MeetingRound {
  return {
    ...r,
    items: (r.items ?? []).map((item, i) => {
      if (i !== index) return item;
      const shares = item.shares ?? {};
      return { ...item, shares: id in shares ? omitKey(shares, id) : { ...shares, [id]: 1 } };
    }),
  };
}

/** 이번 차수 참석자 전원이 먹음, 또는 아무도 선택 안 함 */
export function setAllEaters(r: MeetingRound, index: number, all: boolean): MeetingRound {
  const shares = all ? Object.fromEntries(r.participants.map((p) => [p.memberId, 1])) : {};
  return { ...r, items: (r.items ?? []).map((item, i) => (i === index ? { ...item, shares } : item)) };
}

// ── 송금 ──────────────────────────────────────────────

export const setTransferMode = (m: Meeting, transferMode: TransferMode) => touch({ ...m, transferMode });

/** '총무가 모아서' 방식의 총무 */
export const setHub = (m: Meeting, hub: MemberId) => touch({ ...m, hub });

export const markSent = (m: Meeting, t: Transfer) => touch({ ...m, repayments: [...m.repayments, t] });

export const unmarkSent = (m: Meeting, index: number) =>
  touch({ ...m, repayments: m.repayments.filter((_, i) => i !== index) });

// ── 선입금 ────────────────────────────────────────────

/** 선입금 켜기(총무는 기억한 결제자나 첫 멤버) / 끄기 */
export function setPrepayOn(m: Meeting, on: boolean): Meeting {
  if (!on) return touch(omit(m, 'prepay'));
  if (m.prepay) return m;
  const to = m.members.some((f) => f.id === m.defaultPayer) ? m.defaultPayer! : m.members[0]?.id;
  return to ? touch({ ...m, prepay: { to, amounts: {} } }) : m;
}

export function setPrepayTo(m: Meeting, to: MemberId): Meeting {
  return m.prepay ? touch({ ...m, prepay: { ...m.prepay, to } }) : m;
}

/** 모두 같은 금액 */
export function setPrepayAll(m: Meeting, amount: number): Meeting {
  if (!m.prepay) return m;
  const amounts = amount > 0 ? Object.fromEntries(m.members.map((f) => [f.id, amount])) : {};
  return touch({ ...m, prepay: { ...m.prepay, amounts } });
}

export function setPrepayAmount(m: Meeting, id: MemberId, amount: number): Meeting {
  if (!m.prepay) return m;
  const amounts = amount > 0 ? { ...m.prepay.amounts, [id]: amount } : omitKey(m.prepay.amounts, id);
  return touch({ ...m, prepay: { ...m.prepay, amounts } });
}

// ── 그룹 ──────────────────────────────────────────────

export function addGroup(m: Meeting, name: string, memberIds: MemberId[]): Meeting {
  const group: FriendGroup = { id: shortId(), name: name.trim() || `그룹 ${(m.groups?.length ?? 0) + 1}`, memberIds };
  return touch({ ...m, groups: [...(m.groups ?? []), group] });
}

export function updateGroup(m: Meeting, id: string, patch: { name?: string; memberIds?: MemberId[] }): Meeting {
  return touch({
    ...m,
    groups: (m.groups ?? []).map((g) =>
      g.id === id
        ? { ...g, ...(patch.name?.trim() ? { name: patch.name.trim() } : {}), ...(patch.memberIds ? { memberIds: patch.memberIds } : {}) }
        : g,
    ),
  });
}

export function removeGroup(m: Meeting, id: string): Meeting {
  const groups = (m.groups ?? []).filter((g) => g.id !== id);
  return touch(groups.length ? { ...m, groups } : omit(m, 'groups'));
}

/** 여러 명을 한꺼번에 참석/불참으로. 참석자 순서는 멤버 순서 */
export function setAttendanceMany(r: MeetingRound, ids: readonly MemberId[], attending: boolean, order: readonly Friend[]): MeetingRound {
  let next = r;
  for (const id of ids) {
    if (isAttending(next, id) !== attending) next = toggleAttendance(next, id, order);
  }
  return next;
}

/** 여러 명을 한꺼번에 '먹은 사람'으로 넣거나 뺀다. 참석자만 */
export function setEatersMany(r: MeetingRound, index: number, ids: readonly MemberId[], ate: boolean): MeetingRound {
  return {
    ...r,
    items: (r.items ?? []).map((item, i) => {
      if (i !== index) return item;
      let shares = item.shares ?? {};
      for (const id of ids) {
        if (!isAttending(r, id)) continue;
        shares = ate ? { ...shares, [id]: shares[id] ?? 1 } : omitKey(shares, id);
      }
      return { ...item, shares };
    }),
  };
}
