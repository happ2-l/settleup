import type { Member, MemberId, Round, Transfer } from '../engine';

/** 정산에 쓰는 카테고리. 참석자의 excludes와 술값 항목이 이 이름으로 연결된다 */
export const ALCOHOL = '술';

/** 돈 받을 곳. 받는 사람만 적으면 된다 */
export interface PayInfo {
  bank?: string;
  accountNo?: string;
  /** 예금주 */
  holder?: string;
  /** 토스 아이디 (toss.me/아이디) */
  toss?: string;
  /** 카카오페이로도 받음. 카톡방에서 바로 송금할 수 있어서 링크 없이 표시만 */
  kakaopay?: boolean;
}

export interface Friend extends Member {
  pay?: PayInfo;
}

export interface MeetingRound extends Round {
  /** 여러 명이 나눠 결제했으면 true. false면 결제자 한 명이 결제액 전부를 낸 것으로 맞춤 */
  multiPay?: boolean;
  /** YYYY-MM-DD. 없으면 모임 날짜. 여행처럼 며칠에 걸칠 때만 쓴다 */
  date?: string;
}

export interface Prepay {
  /** 돈을 모은 사람(총무) */
  to: MemberId;
  /** 사람별로 미리 낸 금액 */
  amounts: Record<MemberId, number>;
}

export interface FriendGroup {
  id: string;
  name: string;
  memberIds: MemberId[];
}

/** direct: 각자 그 차수 결제한 사람에게 / minimal: 차수를 합쳐 송금 횟수 최소 / hub: 총무가 모아서 나눠 줌 */
export type TransferMode = 'direct' | 'minimal' | 'hub';

export interface Meeting {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  members: Friend[];
  rounds: MeetingRound[];
  /** 정산 중 이미 보낸 송금 */
  repayments: Transfer[];
  /** 정산 단위 (1, 10, 100, 1000원) */
  unit: number;
  /** 송금 방식. 없으면 'direct' (각자 그 차수 결제한 사람에게) */
  transferMode?: TransferMode;
  /** '총무가 모아서' 송금 방식의 총무. 없으면 선입금 총무 → 기억한 결제자 → 첫 멤버 */
  hub?: MemberId;
  /** 마지막으로 고른 결제자. 새 차수는 이 사람이 낸 것으로 시작한다 */
  defaultPayer?: MemberId;
  /** 선입금(회비): 각자 총무(to)에게 미리 낸 돈 */
  prepay?: Prepay;
  /** 친구 그룹. 참석자·먹은 사람을 한꺼번에 고를 때 쓴다 */
  groups?: FriendGroup[];
  updatedAt: number;
  /** 처음 열었을 때 보여주는 예시 */
  sample?: boolean;
}

export function shortId(): string {
  return Math.random().toString(36).slice(2, 8);
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function newMeeting(): Meeting {
  return { id: shortId(), title: '', date: today(), members: [], rounds: [], repayments: [], unit: 1, updatedAt: Date.now() };
}

export function sampleMeeting(): Meeting {
  const [a, b, c, d, e] = ['철수', '영희', '민수', '지은', '현우'].map((name, i) => ({ id: `s${i}`, name }));
  return {
    id: 'sample',
    title: '예시: 동기 모임',
    date: today(),
    sample: true,
    members: [{ ...a!, pay: { bank: '카카오뱅크', accountNo: '3333-00-0000000', holder: '김철수' } }, b!, c!, d!, e!],
    rounds: [
      {
        id: 'r1',
        name: '고깃집',
        total: 160_000,
        items: [{ name: '술', category: ALCOHOL, amount: 70_000 }],
        participants: [
          { memberId: a!.id },
          { memberId: b!.id },
          { memberId: c!.id },
          { memberId: d!.id, excludes: [ALCOHOL] },
          { memberId: e!.id, weight: 0.5 },
        ],
        payments: { [a!.id]: 160_000 },
      },
      {
        id: 'r2',
        name: '술집',
        total: 60_000,
        participants: [{ memberId: a!.id }, { memberId: b!.id }, { memberId: c!.id }],
        payments: { [b!.id]: 60_000 },
      },
    ],
    repayments: [],
    unit: 1,
    updatedAt: Date.now(),
  };
}
