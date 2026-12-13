import type { SettlementResult } from '../../engine';
import { dayGroups, isMultiDay, roundsOn } from '../days';
import { dateLabel, num, participantTags, roundLabel, shortDateLabel } from '../format';
import type { Meeting } from '../model';
import { activePrepay, prepaidBy } from '../prepay';
import { Avatars } from './Avatars';
import { DayFilter } from './DayFilter';

interface Props {
  meeting: Meeting;
  result: SettlementResult;
  /** 며칠짜리일 때 고른 날 (null이면 전체) */
  day: string | null;
  onDay: (day: string | null) => void;
  onShareImage: () => void;
}

/**
 * 따지고 싶은 사람을 위한 표: 사람 × 차수 부담액, 예외, 낸 돈, 받을·보낼 돈.
 * 며칠짜리면 날짜를 골라 그날 차수와 그날 합계만 볼 수 있다.
 */
export function Breakdown({ meeting, result, day, onDay, onShareImage }: Props) {
  const name = (id: string) => meeting.members.find((f) => f.id === id)?.name ?? id;
  const multiDay = isMultiDay(meeting);
  const groups = dayGroups(meeting);
  const oneDay = multiDay ? day : null;
  const cols = roundsOn(meeting, oneDay);
  const hasRepayments = !oneDay && meeting.repayments.length > 0;
  const prepay = oneDay ? undefined : activePrepay(meeting);
  const signed = (v: number) => (v > 0 ? `+${num(v)}` : v < 0 ? `−${num(-v)}` : '0');
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  // '이미 보냄'은 보냈어요 도장만 (선입금은 따로 칸)
  const stampText = (id: string, sent: number, received: number) => {
    const pre = prepaidBy(meeting, id);
    const net = sent - pre.sent - (received - pre.received);
    return sent - pre.sent || received - pre.received ? signed(net) : '—';
  };
  const owedOn = (id: string) => sum(cols.map(({ index }) => result.rounds[index]?.shares[id] ?? 0));
  const paidOn = (id: string) => sum(cols.map(({ round }) => round.payments[id] ?? 0));
  // 전체 보기에서 차수 위에 날짜 줄을 하나 더 단다
  const dayBand = multiDay && !oneDay;

  return (
    <details className="breakdown">
      <summary>표로 자세히 보기</summary>
      {multiDay && <DayFilter label="표 날짜" groups={groups} value={oneDay} onChange={onDay} />}
      <div className="table-wrap">
        <table className="breakdown-table">
          <thead>
            {dayBand && (
              <tr className="day-band">
                <th scope="col" rowSpan={2}>
                  이름
                </th>
                {groups.map((g) => (
                  <th key={g.date} scope="colgroup" colSpan={g.rounds.length}>
                    {shortDateLabel(g.date)}
                  </th>
                ))}
                <th scope="col" rowSpan={2}>
                  부담
                </th>
                <th scope="col" rowSpan={2}>
                  낸 돈
                </th>
                {prepay && (
                  <th scope="col" rowSpan={2}>
                    선입금
                  </th>
                )}
                {hasRepayments && (
                  <th scope="col" rowSpan={2}>
                    이미 보냄
                  </th>
                )}
                <th scope="col" rowSpan={2}>
                  받을·보낼
                </th>
              </tr>
            )}
            <tr>
              {!dayBand && <th scope="col">이름</th>}
              {cols.map(({ round, index }) => (
                <th key={round.id} scope="col">
                  {roundLabel(round.name, index)}
                </th>
              ))}
              {!dayBand && (
                <>
                  <th scope="col">{oneDay ? '이 날 부담' : '부담'}</th>
                  <th scope="col">{oneDay ? '이 날 낸 돈' : '낸 돈'}</th>
                  {prepay && <th scope="col">선입금</th>}
                  {hasRepayments && <th scope="col">이미 보냄</th>}
                  {!oneDay && <th scope="col">받을·보낼</th>}
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {result.members.map((m) => {
              const owed = oneDay ? owedOn(m.memberId) : m.owed;
              const paid = oneDay ? paidOn(m.memberId) : m.paid;
              return (
                <tr key={m.memberId}>
                  <th scope="row">
                    <span className="breakdown-name">
                      <Avatars ids={[m.memberId]} members={meeting.members} />
                      {name(m.memberId)}
                    </span>
                  </th>
                  {cols.map(({ round, index }) => {
                    const p = round.participants.find((x) => x.memberId === m.memberId);
                    if (!p) {
                      return (
                        <td key={round.id} className="is-absent" aria-label="불참">
                          —
                        </td>
                      );
                    }
                    const tags = participantTags(p);
                    return (
                      <td key={round.id}>
                        <span className="amount">{num(result.rounds[index]?.shares[m.memberId] ?? 0)}</span>
                        {tags.length > 0 && <span className="cell-tags">{tags.join(' ')}</span>}
                      </td>
                    );
                  })}
                  <td className="amount is-strong">{num(owed)}</td>
                  <td className="amount">{paid ? num(paid) : '—'}</td>
                  {prepay && <td className="amount">{prepay.amounts[m.memberId] ? num(prepay.amounts[m.memberId]!) : '—'}</td>}
                  {hasRepayments && <td className="amount">{stampText(m.memberId, m.sent, m.received)}</td>}
                  {!oneDay && (
                    <td className={`amount is-strong ${m.balance > 0 ? 'is-plus' : m.balance < 0 ? 'is-minus' : ''}`}>{signed(m.balance)}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">합계</th>
              {cols.map(({ index }) => (
                <td key={index} className="amount">
                  {num(result.rounds[index]?.charged ?? 0)}
                </td>
              ))}
              <td className="amount is-strong">{num(sum(result.members.map((m) => (oneDay ? owedOn(m.memberId) : m.owed))))}</td>
              <td className="amount">{num(sum(result.members.map((m) => (oneDay ? paidOn(m.memberId) : m.paid))))}</td>
              {prepay && <td className="amount">{num(sum(Object.values(prepay.amounts)))}</td>}
              {hasRepayments && <td />}
              {!oneDay && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="hint">
        {oneDay
          ? `${dateLabel(oneDay)} 차수만 모아 본 표예요. 받을 돈·보낼 돈은 여러 날을 합쳐 계산하니 '전체'에서 보세요.`
          : '— 는 그 차수에 없었던 사람이에요. 술X·반만·고정·면제는 그 차수에서의 예외예요. 표가 넓으면 옆으로 밀어 보세요.'}
      </p>
      <button type="button" className="btn btn-outline btn-block" onClick={onShareImage}>
        {oneDay ? `${shortDateLabel(oneDay)} 표를 이미지로 공유` : '표를 이미지로 공유'}
      </button>
    </details>
  );
}
