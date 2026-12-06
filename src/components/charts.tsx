/** Small dependency-free SVG charts. */
export function LineChart({ points, labels, max = 100, height = 150 }: { points: number[]; labels?: string[]; max?: number; height?: number }) {
  const W = 320, H = height, P = { l: 26, r: 10, t: 10, b: 22 };
  if (points.length === 0) return <div className="chart-empty">ยังไม่มีข้อมูล</div>;
  const x = (i: number) => P.l + (points.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (points.length - 1));
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="กราฟคะแนนตามเวลา">
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line x1={P.l} x2={W - P.r} y1={y((g / 100) * max)} y2={y((g / 100) * max)} stroke="var(--line)" strokeDasharray="3 3" />
          <text x={P.l - 5} y={y((g / 100) * max) + 3} textAnchor="end" className="ct">{Math.round((g / 100) * max)}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="var(--a1)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r="3.5" fill="var(--a1)" />
          {(points.length <= 8 || i === points.length - 1) && <text x={x(i)} y={y(v) - 7} textAnchor="middle" className="ct v">{Math.round(v)}</text>}
          {labels && (points.length <= 8 || i % 2 === 0) && <text x={x(i)} y={H - 6} textAnchor="middle" className="ct">{labels[i]}</text>}
        </g>
      ))}
    </svg>
  );
}

export function BarChart({ data, height = 130, unit = 'นาที' }: { data: { label: string; value: number }[]; height?: number; unit?: string }) {
  const W = 320, H = height, P = { l: 6, r: 6, t: 14, b: 20 };
  const mx = Math.max(1, ...data.map((d) => d.value));
  const bw = (W - P.l - P.r) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`กราฟเวลาฝึกพูด (${unit})`}>
      {data.map((d, i) => {
        const h = (d.value / mx) * (H - P.t - P.b);
        return (
          <g key={i}>
            <rect x={P.l + i * bw + bw * 0.18} y={H - P.b - h} width={bw * 0.64} height={Math.max(h, d.value > 0 ? 2 : 0)} rx="4" fill="var(--e)" opacity={d.value ? 1 : 0.25} />
            {d.value > 0 && <text x={P.l + i * bw + bw / 2} y={H - P.b - h - 4} textAnchor="middle" className="ct v">{d.value < 10 ? d.value.toFixed(1) : Math.round(d.value)}</text>}
            <text x={P.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="ct">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function HBars({ rows }: { rows: { label: string; value: number; max: number; color: string }[] }) {
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r.label} className="hb">
          <span>{r.label}</span>
          <div className="hb-track"><div className="hb-fill" style={{ width: `${(r.value / r.max) * 100}%`, background: r.color }} /></div>
          <b>{Math.round(r.value)}<small>/{r.max}</small></b>
        </div>
      ))}
    </div>
  );
}
