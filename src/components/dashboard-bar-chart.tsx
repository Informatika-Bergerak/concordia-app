type ChartItem = {
  label: string;
  value: number;
};

type Props = {
  title: string;
  description: string;
  items: ChartItem[];
};

export function DashboardBarChart({ title, description, items }: Props) {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <section className="dashboard-chart" aria-labelledby={`chart-${title}`}>
      <header>
        <h2 id={`chart-${title}`}>{title}</h2>
        <p>{description}</p>
      </header>
      <ul>
        {items.length === 0 ? <li className="dashboard-chart-empty">Belum ada data.</li> : items.map((item) => (
          <li key={item.label}>
            <span>{item.label}</span>
            <progress aria-label={`${item.label}: ${item.value}`} max={max} value={item.value} />
            <strong>{item.value}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
