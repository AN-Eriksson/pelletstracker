import { cssColor } from './theme';

/**
 * Colours Chart.js draws with, read from the --chart-* variables in style.css when a chart is
 * drawn, since a canvas does not follow CSS. Charts are redrawn when the theme changes (useTheme).
 */
export const chartColors = () => ({
  text: cssColor('--chart-text') || '#6b7280',
  grid: cssColor('--chart-grid') || '#e5e7eb',
  bar: cssColor('--chart-bar') || '#2563eb',
  barHover: cssColor('--chart-bar-hover') || '#1d4ed8',
  pointBorder: cssColor('--chart-point-border') || '#ffffff',
});
