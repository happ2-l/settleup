import type { DayGroup } from '../days';
import { shortDateLabel } from '../format';

interface Props {
  label: string;
  groups: DayGroup[];
  /** null이면 전체 */
  value: string | null;
  onChange: (date: string | null) => void;
}

/** [전체] [12/1 (월)] [12/2 (화)] … 날짜 고르기. 칸이 모자라면 옆으로 민다 */
export function DayFilter({ label, groups, value, onChange }: Props) {
  const total = groups.reduce((sum, g) => sum + g.rounds.length, 0);
  return (
    <div className="day-filter" role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={value === null} className="day-chip" onClick={() => onChange(null)}>
        전체 <span className="day-chip-count">{total}</span>
      </button>
      {groups.map((g) => (
        <button
          key={g.date}
          type="button"
          role="radio"
          aria-checked={value === g.date}
          className="day-chip"
          onClick={() => onChange(g.date)}
        >
          {shortDateLabel(g.date)} <span className="day-chip-count">{g.rounds.length}</span>
        </button>
      ))}
    </div>
  );
}
