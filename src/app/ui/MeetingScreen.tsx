import { useState } from 'react';
import { compute } from '../compute';
import { addDays, dayGroups, isMultiDay, roundDate } from '../days';
import {
  addGroup,
  addMembers,
  addRound,
  choosePayer,
  removeGroup,
  updateGroup,
  removeMember,
  removeRound,
  setMeetingDate,
  setRoundDate,
  updateMember,
  updateRound,
} from '../edit';
import { dateLabel, num, shortDateLabel } from '../format';
import type { Friend, FriendGroup, Meeting } from '../model';
import { hasPay } from '../pay';
import { ConfirmButton } from './controls';
import { DayFilter } from './DayFilter';
import { FriendSheet } from './FriendSheet';
import { GroupSheet } from './GroupSheet';
import { PrepaySection } from './PrepaySection';
import { Receipt } from './Receipt';
import { RoundCard } from './RoundCard';

export type Tab = 'input' | 'result';

interface Props {
  meeting: Meeting;
  tab: Tab;
  onTab: (tab: Tab) => void;
  onChange: (meeting: Meeting) => void;
  onBack: () => void;
  onDelete: () => void;
  notify: (message: string) => void;
}

export function MeetingScreen({ meeting, tab, onTab, onChange, onBack, onDelete, notify }: Props) {
  const computed = compute(meeting);
  const pending = computed.ok ? computed.result.transfers.length : 0;
  const roundError = (roundId: string) => (!computed.ok && computed.error.roundId === roundId ? computed.error.message : undefined);
  const globalError = !computed.ok && !computed.error.roundId ? computed.error.message : undefined;
  const multiDay = isMultiDay(meeting);
  const groups = dayGroups(meeting);
  const [day, setDay] = useState<string | null>(null);
  // 고른 날의 차수가 다 지워졌으면 전체로
  const activeDay = multiDay && day && groups.some((g) => g.date === day) ? day : null;
  // 새 차수 날짜: 직접 고른 날 > 날짜 칩으로 고른 날 > 마지막 차수와 같은 날
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const addDate =
    pickedDate ?? activeDay ?? (meeting.rounds.length ? roundDate(meeting, meeting.rounds.at(-1)!) : meeting.date);
  const showDay = (date: string | null) => {
    setDay(date);
    setPickedDate(null);
  };

  return (
    <>
      <header className="bar">
        <div className="bar-inner">
          <button type="button" className="btn btn-quiet bar-back" onClick={onBack} aria-label="정산 목록으로">
            ‹ 목록
          </button>
          <div className="tabs" role="tablist" aria-label="화면">
            <button type="button" role="tab" aria-selected={tab === 'input'} className="tab" onClick={() => onTab('input')}>
              입력
            </button>
            <button type="button" role="tab" aria-selected={tab === 'result'} className="tab" onClick={() => onTab('result')}>
              결과
              {pending > 0 && <span className="tab-count">{pending}</span>}
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        {tab === 'input' ? (
          <>
            <section className="title-block">
              <label className="sr-only" htmlFor="meeting-title">
                모임 이름
              </label>
              <input
                id="meeting-title"
                className="title-input"
                placeholder="모임 이름 (예: 10월 동기 모임)"
                value={meeting.title}
                onChange={(e) => onChange({ ...meeting, title: e.target.value, updatedAt: Date.now() })}
              />
              <label className="date-field">
                <span className="sr-only">날짜</span>
                <input
                  id="meeting-date"
                  type="date"
                  value={meeting.date}
                  onChange={(e) => onChange(setMeetingDate(meeting, e.target.value))}
                />
              </label>
            </section>

            <Friends meeting={meeting} onChange={onChange} />

            <PrepaySection meeting={meeting} onChange={onChange} />

            {globalError && <p className="notice notice-warn">{globalError}</p>}

            {multiDay && <DayFilter label="날짜별로 보기" groups={groups} value={activeDay} onChange={showDay} />}

            {groups
              .filter((g) => !activeDay || g.date === activeDay)
              .map((g) => (
                <section key={g.date} className="day" aria-label={multiDay ? dateLabel(g.date) : undefined}>
                  {multiDay && (
                    <header className="day-head">
                      <h2>{dateLabel(g.date)}</h2>
                      <span className="day-sum">
                        {g.rounds.length}개 · <span className="amount">{num(g.rounds.reduce((s, { round }) => s + round.total - (round.discount ?? 0), 0))}</span>원
                      </span>
                    </header>
                  )}
                  {g.rounds.map(({ round, index }) => (
                    <RoundCard
                      key={round.id}
                      index={index}
                      round={round}
                      members={meeting.members}
                      groups={meeting.groups ?? []}
                      shares={computed.ok ? computed.result.rounds[index]?.shares : undefined}
                      error={roundError(round.id)}
                      date={multiDay ? roundDate(meeting, round) : undefined}
                      onDate={(date) => onChange(setRoundDate(meeting, round.id, date))}
                      onPayer={(memberId) => onChange(choosePayer(meeting, round.id, memberId))}
                      onChange={(fn) => onChange(updateRound(meeting, round.id, fn))}
                      onRemove={() => onChange(removeRound(meeting, round.id))}
                    />
                  ))}
                  {/* 전체 보기에서 중간 날짜에도 바로 추가. 마지막 날은 바로 아래 추가 버튼이 그날이라 생략 */}
                  {multiDay && !activeDay && g.date !== groups.at(-1)!.date && (
                    <button
                      type="button"
                      className="btn btn-block day-add"
                      onClick={() => onChange(addRound(meeting, g.date))}
                    >
                      + {shortDateLabel(g.date)} 차수 추가
                    </button>
                  )}
                </section>
              ))}

            <div className="add-round">
              {meeting.members.length > 0 && (
                <div className="add-date">
                  <label className="field-label" htmlFor="add-round-date">
                    새 차수 날짜
                  </label>
                  <input
                    id="add-round-date"
                    type="date"
                    value={addDate}
                    onChange={(e) => e.target.value && setPickedDate(e.target.value)}
                  />
                  <button type="button" className="btn btn-small" onClick={() => setPickedDate(addDays(addDate, 1))}>
                    다음 날
                  </button>
                </div>
              )}
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => {
                  onChange(addRound(meeting, addDate));
                  setPickedDate(null);
                  // 다른 날을 보고 있었으면 새 차수가 보이게 그날로
                  if (activeDay && addDate !== activeDay) setDay(addDate);
                }}
                disabled={meeting.members.length === 0}
              >
                + {meeting.rounds.length + 1}차 추가 · {shortDateLabel(addDate)}
              </button>
            </div>
            {meeting.members.length === 0 && <p className="hint center">친구를 먼저 추가하면 차수를 만들 수 있어요.</p>}

            {meeting.rounds.length > 0 && (
              <div className="dock">
                <button type="button" className="btn btn-primary btn-block" onClick={() => onTab('result')}>
                  {computed.ok
                    ? pending > 0
                      ? `누가 누구에게 보낼지 보기 · ${pending}건`
                      : '결과 보기'
                    : '결과 보기 (입력 확인 필요)'}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <Receipt meeting={meeting} computed={computed} onChange={onChange} onEdit={() => onTab('input')} notify={notify} />
            <div className="danger-zone">
              <ConfirmButton label="이 정산 지우기" confirmLabel="한 번 더 누르면 지워져요" onConfirm={onDelete} />
            </div>
          </>
        )}
      </main>
    </>
  );
}

function Friends({ meeting, onChange }: { meeting: Meeting; onChange: (m: Meeting) => void }) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<Friend | null>(null);
  // 'new'면 새 그룹 만들기
  const [editingGroup, setEditingGroup] = useState<FriendGroup | 'new' | null>(null);
  const groups = meeting.groups ?? [];

  const add = () => {
    if (!draft.trim()) return;
    onChange(addMembers(meeting, draft));
    setDraft('');
  };

  return (
    <section className="section" aria-labelledby="friends-title">
      <div className="section-head">
        <h2 id="friends-title">친구 {meeting.members.length > 0 && <span className="count">{meeting.members.length}명</span>}</h2>
      </div>
      {meeting.members.length > 0 && (
        <ul className="chips">
          {meeting.members.map((f) => (
            <li key={f.id}>
              <button type="button" className="chip chip-friend" onClick={() => setEditing(f)}>
                {f.name}
                {hasPay(f) && <span className="chip-tag">받는 곳</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {meeting.members.length > 1 && (
        <ul className="chips chips-small group-chips" aria-label="그룹">
          {groups.map((g) => (
            <li key={g.id}>
              <button type="button" className="chip chip-group" onClick={() => setEditingGroup(g)}>
                {g.name}
                <span className="chip-tag">{g.memberIds.length}명</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="chip chip-out" onClick={() => setEditingGroup('new')}>
              + 그룹 {groups.length === 0 && '(여럿을 한 번에 고르기)'}
            </button>
          </li>
        </ul>
      )}
      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="sr-only" htmlFor="friend-name">
          친구 이름
        </label>
        <input
          id="friend-name"
          placeholder={meeting.members.length ? '친구 더 추가' : '이름 (여러 명은 띄어쓰기로: 철수 영희 민수)'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button type="submit" className="btn btn-outline" disabled={!draft.trim()}>
          추가
        </button>
      </form>

      {editingGroup && (
        <GroupSheet
          members={meeting.members}
          {...(editingGroup === 'new'
            ? {}
            : {
                group: groups.find((g) => g.id === editingGroup.id) ?? editingGroup,
                onRemove: () => {
                  onChange(removeGroup(meeting, editingGroup.id));
                  setEditingGroup(null);
                },
              })}
          onSave={(name, memberIds) =>
            onChange(editingGroup === 'new' ? addGroup(meeting, name, memberIds) : updateGroup(meeting, editingGroup.id, { name, memberIds }))
          }
          onClose={() => setEditingGroup(null)}
        />
      )}

      {editing && (
        <FriendSheet
          friend={meeting.members.find((f) => f.id === editing.id) ?? editing}
          onClose={() => setEditing(null)}
          onChange={(patch) => onChange(updateMember(meeting, editing.id, patch))}
          onRemove={() => {
            onChange(removeMember(meeting, editing.id));
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}
