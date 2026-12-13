import { SettleError, settle, type SettlementResult } from '../engine';
import { roundLabel } from './format';
import type { Meeting } from './model';
import { activePrepay, prepayTransfers } from './prepay';

export type Computed = { ok: true; result: SettlementResult } | { ok: false; error: SettleError };

/** 입력 중에도 계속 계산한다. 입력이 덜 됐으면 에러를 돌려줘서 화면에 그대로 보여준다 */
export function compute(meeting: Meeting): Computed {
  try {
    return {
      ok: true,
      result: settle(
        {
          members: meeting.members,
          rounds: meeting.rounds.map((r, i) => ({
            ...r,
            name: roundLabel(r.name, i),
            ...(r.items ? { items: r.items.map((item) => (item.name?.trim() ? item : { ...item, name: '이름 없는 메뉴' })) } : {}),
          })),
          // 선입금은 '이미 보낸 송금'으로 친다
          repayments: [...meeting.repayments, ...prepayTransfers(meeting)],
        },
        {
          unit: meeting.unit,
          transfers: meeting.transferMode ?? 'direct',
          // 선입금만 내고 안 온 사람은 총무가 바로 돌려준다
          ...(activePrepay(meeting) ? { treasurer: activePrepay(meeting)!.to } : {}),
        },
      ),
    };
  } catch (e) {
    if (e instanceof SettleError) return { ok: false, error: e };
    throw e;
  }
}
