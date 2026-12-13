import { useState } from 'react';
import { setPrepayAll, setPrepayAmount, setPrepayOn, setPrepayTo } from '../edit';
import { num, won } from '../format';
import type { Meeting } from '../model';
import { activePrepay } from '../prepay';
import { MoneyInput } from './controls';

interface Props {
  meeting: Meeting;
  onChange: (meeting: Meeting) => void;
}

/** 선입금(회비): 총무와 각자 미리 낸 돈. 모자라거나 남는 건 결과의 송금에 반영된다 */
export function PrepaySection({ meeting, onChange }: Props) {
  const prepay = activePrepay(meeting);
  const amounts = meeting.members.map((f) => prepay?.amounts[f.id] ?? 0);
  const same = amounts.every((a) => a === amounts[0]);
  const [perPerson, setPerPerson] = useState(!same);
  if (meeting.members.length === 0) return null;

  if (!prepay) {
    return (
      <button type="button" className="btn btn-block day-add" onClick={() => onChange(setPrepayOn(meeting, true))}>
        + 미리 걷은 돈(회비)이 있어요
      </button>
    );
  }

  const collected = amounts.reduce((a, b) => a + b, 0);
  const showPerPerson = perPerson || !same;

  return (
    <section className="section" aria-labelledby="prepay-title">
      <div className="section-head">
        <h2 id="prepay-title">
          선입금 <span className="count">모은 돈 {won(collected)}</span>
        </h2>
      </div>
      <div className="prepay">
        <div className="prepay-row">
          <label className="field" htmlFor="prepay-to">
            <span className="field-label">돈 모은 사람 (총무)</span>
            <select id="prepay-to" value={prepay.to} onChange={(e) => onChange(setPrepayTo(meeting, e.target.value))}>
              {meeting.members.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="prepay-all">
            <span className="field-label">1인당</span>
            <MoneyInput
              id="prepay-all"
              value={same ? (amounts[0] ?? 0) : 0}
              placeholder={same ? '0' : '사람마다 달라요'}
              onChange={(v) => onChange(setPrepayAll(meeting, v))}
            />
          </label>
        </div>

        {showPerPerson ? (
          <div className="pay-grid">
            {meeting.members.map((f) => (
              <label key={f.id} className="pay-row" htmlFor={`prepay-${f.id}`}>
                <span>{f.name}</span>
                <MoneyInput
                  id={`prepay-${f.id}`}
                  value={prepay.amounts[f.id] ?? 0}
                  onChange={(v) => onChange(setPrepayAmount(meeting, f.id, v))}
                />
              </label>
            ))}
          </div>
        ) : (
          <button type="button" className="link" onClick={() => setPerPerson(true)}>
            사람마다 낸 금액이 달라요
          </button>
        )}

        <p className="hint">
          총무가 결제한 차수는 모은 돈에서 쓴 걸로 계산해요. 모자라면 각자 더 내고, 남으면 총무가 돌려주는 송금이 결과에 나와요.
          {collected > 0 && ` 지금 ${meeting.members.filter((f) => (prepay.amounts[f.id] ?? 0) > 0).length}명이 ${num(collected)}원 냈어요.`}
        </p>
        <button type="button" className="btn btn-danger prepay-off" onClick={() => onChange(setPrepayOn(meeting, false))}>
          선입금 없애기
        </button>
      </div>
    </section>
  );
}
