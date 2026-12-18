import Chart from 'chart.js/auto';
import type { TooltipItem } from 'chart.js';
import { chartColors } from './chartColors';
import { Fit, WeekPoint, expectedKgPerDay } from './energySignature';
import { formatKg } from './units';

const FIT_COLOR = '#d97706'; // amber-600, as the consumption chart's trend line

type Point = { x: number; y: number; week: WeekPoint };

const formatC = (value: number) =>
  `${value.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} °C`;

/**
 * The energy signature: one point per week (outdoor temperature against kg per day), the running
 * season filled, earlier ones as rings, and the fitted line on top.
 */
export class SignatureChartManager {
  private chart: Chart | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  render(points: WeekPoint[], fit: Fit, currentSeason: number) {
    this.destroy();
    const colors = chartColors();

    const toPoint = (week: WeekPoint): Point => ({ x: week.meanC, y: week.kgPerDay, week });
    const current = points.filter(p => p.season === currentSeason).map(toPoint);
    const earlier = points.filter(p => p.season !== currentSeason).map(toPoint);

    // The fitted "hockey stick": straight up to the left of the breakpoint, flat to the right
    const temps = points.map(p => p.meanC);
    const minC = Math.floor(Math.min(...temps));
    const maxC = Math.ceil(Math.max(...temps));
    const line = [minC, fit.breakpoint, Math.max(maxC, fit.breakpoint)].map(x => ({
      x,
      y: expectedKgPerDay(fit, x),
    }));

    this.chart = new Chart(this.canvas, {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Tidigare veckor',
            data: earlier,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: 'transparent',
            pointBorderColor: colors.text,
            pointBorderWidth: 1,
            order: 2,
          },
          {
            label: 'Den här säsongen',
            data: current,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: colors.bar,
            pointBorderColor: colors.bar,
            order: 1,
          },
          {
            type: 'line',
            label: 'Modell',
            data: line,
            borderColor: FIT_COLOR,
            backgroundColor: FIT_COLOR,
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 0,
            order: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        scales: {
          x: {
            type: 'linear',
            grid: { color: colors.grid },
            ticks: { color: colors.text, callback: value => `${value} °C` },
            title: { display: true, text: 'Utetemperatur, veckans medel', color: colors.text },
          },
          y: {
            beginAtZero: true,
            grid: { color: colors.grid },
            ticks: { color: colors.text },
            title: { display: true, text: 'kg per dag', color: colors.text },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: colors.text, usePointStyle: true, boxWidth: 8, boxHeight: 8 },
          },
          tooltip: {
            filter: item => item.dataset.label !== 'Modell',
            callbacks: {
              title: items => {
                const week = (items[0]?.raw as Point | undefined)?.week;
                if (!week) return '';
                const weeks =
                  week.weeks > 1 ? `${week.isoWeek}–${week.lastIsoWeek}` : `${week.isoWeek}`;
                return `v. ${weeks} ${week.monday.slice(0, 4)}`;
              },
              label: (item: TooltipItem<'scatter'>) => {
                const { week } = item.raw as Point;
                return `${formatC(week.meanC)}: ${formatKg(week.kgPerDay)}/dag (modellen: ${formatKg(
                  expectedKgPerDay(fit, week.meanC),
                )})`;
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
