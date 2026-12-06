import { STAGE_META } from '../data/meta';
import { PLAN_KEYS, type Plan } from '../types';

/** Read-only view of an SCQR plan (used in the result screen and in session review). */
export function PlanView({ plan }: { plan: Plan }) {
  return (
    <div className="plan-view">
      {PLAN_KEYS.map((k) => (
        <p key={k} className="combined-row" style={{ borderColor: STAGE_META[k].color }}>
          <span className="tag" style={{ background: STAGE_META[k].color }}>{STAGE_META[k].letter}</span>
          <span className="pre">{plan[k].trim() || <i className="muted">(ไม่ได้เขียน)</i>}</span>
        </p>
      ))}
    </div>
  );
}
