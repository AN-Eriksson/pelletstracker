import Chart from 'chart.js/auto';
import type { TooltipItem } from 'chart.js';
import { SeasonMetric, SeasonSeries, addDays } from './seasons';
import { formatAsSacks, formatKg } from './units';

const CURRENT_COLOR = '#2563eb'; // blue-600, as the consumption chart's bars
// Earlier seasons, newest first: distinct but quieter than the running one
const EARLIER_COLORS = [
  '#d97706',
  '#059669',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#65a30d',
  '#78716c',
];
const TEXT_COLOR = '#6b7280'; // gray-500
const GRID_COLOR = '#e5e7eb'; // gray-200

// First day of each month counted from 1 July (a year without 29 February)
const MONTH_STARTS = [0, 31, 62, 92, 123, 153, 184, 215, 243, 274, 304, 335];
const MONTH_LABELS = [
  'jul',
  'aug',
  'sep',
  'okt',
  'nov',
  'dec',
  'jan',
  'feb',
  'mar',
  'apr',
  'maj',
  'jun',
];

// Below this width the twelve month names do not fit
const NARROW_CHART_PX = 480;

const formatDegreeDays = (value: number) =>
  `${value.toLocaleString('sv-SE', { maximumFractionDigits: 0 })} graddagar`;

/** The season's running totals on top of each other, 1 July to 30 June */
export class SeasonChartManager {
  private chart: Chart<'line', { x: number; y: number }[]> | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  render(series: SeasonSeries[], metric: SeasonMetric) {
    this.destroy();

    let earlier = 0;
    const datasets = series.map(s => {
      const color = s.running ? CURRENT_COLOR : EARLIER_COLORS[earlier++ % EARLIER_COLORS.length];
      return {
        label: s.running ? `${s.label} (pågår)` : s.label,
        data: s.points,
        borderColor: color,
        backgroundColor: color,
        borderWidth: s.running ? 3 : 1.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0,
        // Earlier seasons drawn first, so the running one is on top
        order: s.running ? 0 : 1,
        startYear: s.startYear,
      };
    });

    this.chart = new Chart(this.canvas, {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: 364,
            grid: { color: GRID_COLOR },
            ticks: {
              color: TEXT_COLOR,
              autoSkip: true,
              maxRotation: 0,
              // A linear axis passes the tick's value, here a month start
              callback: value => MONTH_LABELS[MONTH_STARTS.indexOf(Number(value))] ?? '',
            },
            // One tick per month, every other month on narrow screens
            afterBuildTicks: axis => {
              const step = axis.chart.width < NARROW_CHART_PX ? 2 : 1;
              axis.ticks = MONTH_STARTS.filter((_, i) => i % step === 0).map(value => ({ value }));
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: GRID_COLOR },
            ticks: {
              color: TEXT_COLOR,
              callback: value =>
                Number(value).toLocaleString('sv-SE') + (metric === 'kg' ? ' kg' : ''),
            },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: TEXT_COLOR, boxWidth: 14, boxHeight: 2, usePointStyle: false },
          },
          tooltip: {
            callbacks: {
              title: items => {
                const item = items[0];
                if (!item) return '';
                const startYear = (item.dataset as unknown as { startYear: number }).startYear;
                const date = addDays(`${startYear}-07-01`, Number(item.parsed.x));
                return new Date(`${date}T00:00:00`).toLocaleDateString('sv-SE', {
                  day: 'numeric',
                  month: 'short',
                });
              },
              label: (item: TooltipItem<'line'>) => {
                const value = Number(item.parsed.y);
                const amount =
                  metric === 'kg'
                    ? `${formatKg(value)} (${formatAsSacks(value)})`
                    : formatDegreeDays(value);
                return `${item.dataset.label}: ${amount}`;
              },
            },
          },
        },
      },
    });
  }

  destroy() {
    this.chart?.destroy();
    this.chart = null;
  }
}
