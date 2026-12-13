import { useState } from 'react';
import type { Friend, FriendGroup } from '../model';
import { ConfirmButton, PeoplePicker, Sheet } from './controls';

interface Props {
  /** 없으면 새 그룹 만들기 */
  group?: FriendGroup;
  members: Friend[];
  onSave: (name: string, memberIds: string[]) => void;
  onRemove?: () => void;
  onClose: () => void;
}

/** 그룹 이름과 들어갈 친구 고르기. 닫을 때 저장 (아무도 안 고르면 만들지 않음) */
export function GroupSheet({ group, members, onSave, onRemove, onClose }: Props) {
  const [name, setName] = useState(group?.name ?? '');
  const [ids, setIds] = useState<string[]>(group?.memberIds ?? []);
  const order = (list: string[]) => members.map((f) => f.id).filter((id) => list.includes(id));

  const close = () => {
    if (ids.length > 0) onSave(name, order(ids));
    onClose();
  };

  return (
    <Sheet title={group ? group.name : '새 그룹'} subtitle="한 번에 넣고 뺄 친구들" onClose={close}>
      <label className="field">
        <span className="field-label">그룹 이름</span>
        <input id="group-name" placeholder="예: 1팀, 술파, 차 탄 사람" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <PeoplePicker
        label="누가 들어가요"
        people={members}
        isSelected={(id) => ids.includes(id)}
        onToggle={(id) => setIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))}
        onAll={(all) => setIds(all ? members.map((f) => f.id) : [])}
      />
      {onRemove && (
        <div className="sheet-actions">
          <ConfirmButton label="그룹 지우기" confirmLabel="한 번 더 누르면 지워져요 (친구는 그대로)" onConfirm={onRemove} />
        </div>
      )}
    </Sheet>
  );
}
