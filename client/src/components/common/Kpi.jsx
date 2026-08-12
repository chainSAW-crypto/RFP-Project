export default function Kpi({ color, value, label, trend, trendColor }) {
  return (
    <div className="kpi" style={{ '--kpi-color': color }}>
      <div className="kpi-v">{value}</div>
      <div className="kpi-l">{label}</div>
      {trend && (
        <div className="kpi-trend" style={{ color: trendColor || 'var(--txt3)' }}>
          {trend}
        </div>
      )}
    </div>
  );
}
