import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTheme } from '../lib/theme';
import { HelpButton, HelpText } from './HelpButton';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import SegmentedControl, { Option } from './SegmentedControl';
import { SeasonChartManager } from '../lib/SeasonChartManager';
import {
  SeasonMetric,
  SeasonSummary,
  ToDateComparison,
  compareToDate,
  cumulativeSeries,
  summarizeSeasons,
} from '../lib/seasons';
import { formatKg, kgToSacks } from '../lib/units';
import { parseLocalDate, stripTimeFromDate } from '../utilities/dateUtils';
import { BASE_TEMP_C } from '../lib/weather';

type Props = {
  entries?: Entry[];
  temperatures?: DailyTemperature[];
};

const METRIC_OPTIONS: Option<SeasonMetric>[] = [
  { value: 'kg', label: 'kg' },
  { value: 'degreeDays', label: 'Graddagar' },
];

const ARIA_LABEL: Record<SeasonMetric, string> = {
  kg: 'Förbrukning i kg sedan 1 juli, en linje per säsong',
  degreeDays: 'Graddagar sedan 1 juli, en linje per säsong',
};

const number = (value: number, digits = 0) =>
  value.toLocaleString('sv-SE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// "+12 %", "−3 %" (a real minus sign), "±0 %"
const percent = (change: number) => {
  const rounded = Math.round(change * 100);
  if (rounded === 0) return '±0 %';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} %`;
};

const shortDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });

// Within 3 % counts as about the same
const weatherWord = (degreeDays: number, previous: number) => {
  const ratio = degreeDays / previous;
  if (ratio > 1.03) return 'kallare än';
  if (ratio < 0.97) return 'mildare än';
  return 'ungefär lika kallt som';
};

function Headline({ comparison }: { comparison: ToDateComparison }) {
  const {
    current,
    previous,
    through,
    kg,
    kgChange,
    degreeDays,
    previousDegreeDays,
    kgPerDegreeDay,
    perDegreeDayChange,
  } = comparison;

  return (
    <div className="space-y-1 px-4 pt-3 text-sm">
      <p>
        <span className="font-medium">{current} hittills:</span>{' '}
        <span className="tabular-nums">{formatKg(kg, 0)}</span>
        {kgChange !== null && (
          <>
            {' · '}
            <span className="font-semibold tabular-nums">{percent(kgChange)}</span> mot {previous}{' '}
            till {shortDate(through)}
          </>
        )}
      </p>
      {kgPerDegreeDay !== null &&
        perDegreeDayChange !== null &&
        degreeDays !== null &&
        previousDegreeDays && (
          <p className="text-secondary">
            Per graddag: <span className="tabular-nums">{number(kgPerDegreeDay, 2)} kg</span> ·{' '}
            <span className="font-semibold tabular-nums text-ink">
              {percent(perDegreeDayChange)}
            </span>
            . Hittills {weatherWord(degreeDays, previousDegreeDays)} {previous}
            {perDegreeDayChange <= -0.03
              ? ', och du eldar mindre per graddag.'
              : perDegreeDayChange >= 0.03
                ? ', och du eldar mer per graddag.'
                : ', och ungefär lika mycket per graddag.'}
          </p>
        )}
    </div>
  );
}

const seasonNote = (season: SeasonSummary) => {
  if (season.running) return `pågår, till ${shortDate(season.to)}`;
  if (season.startsLate) return `från ${shortDate(season.from)}`;
  return null;
};

function SeasonTable({ seasons }: { seasons: SeasonSummary[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Förbrukning och väder per säsong, 1 juli – 30 juni</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="px-4 py-2 font-medium">
              Säsong
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              kg
            </th>
            <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">
              Säckar
            </th>
            <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">
              Graddagar
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              kg/graddag
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Snitt­temp
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {seasons.map(season => {
            const note = seasonNote(season);
            return (
              <tr key={season.startYear}>
                <th scope="row" className="px-4 py-2 text-left font-medium">
                  {season.label}
                  {note && <span className="block text-xs font-normal text-muted">{note}</span>}
                </th>
                <td className="px-2 py-2 text-right">{number(season.kg)}</td>
                <td className="hidden px-2 py-2 text-right sm:table-cell">
                  {number(kgToSacks(season.kg))}
                </td>
                <td className="hidden px-2 py-2 text-right sm:table-cell">
                  {season.degreeDays === null ? '–' : number(season.degreeDays)}
                </td>
                <td className="px-2 py-2 text-right">
                  {season.kgPerDegreeDay === null ? '–' : number(season.kgPerDegreeDay, 2)}
                </td>
                <td className="px-4 py-2 text-right">
                  {season.meanC === null ? '–' : `${number(season.meanC, 1)} °C`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Heating seasons (1 July – 30 June) side by side: this season so far against the previous one,
 * the running totals on top of each other, and one row per season.
 */
export default function SeasonComparison({ entries = [], temperatures = [] }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useTheme(); // the chart is drawn with the theme's colours
  const [metric, setMetric] = useState<SeasonMetric>('kg');
  const helpId = useId();
  const [showHelp, setShowHelp] = useState(false);
  const today = stripTimeFromDate(new Date());
  const hasTemperatures = temperatures.length > 0;
  const shownMetric: SeasonMetric = hasTemperatures ? metric : 'kg';

  const seasons = useMemo(
    () => summarizeSeasons(entries, temperatures, today),
    [entries, temperatures, today],
  );
  const comparison = useMemo(
    () => compareToDate(entries, temperatures, today),
    [entries, temperatures, today],
  );
  const series = useMemo(
    () => cumulativeSeries(entries, temperatures, shownMetric, today),
    [entries, temperatures, shownMetric, today],
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    const manager = new SeasonChartManager(canvasRef.current);
    manager.render(series, shownMetric);
    return () => manager.destroy();
  }, [series, shownMetric, theme]);

  if (seasons.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface rounded shadow">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <div className="-my-2 flex items-center gap-1">
            <h2 className="text-lg font-semibold">Säsonger</h2>
            <HelpButton
              label="Hur jämförs säsongerna?"
              expanded={showHelp}
              onToggle={() => setShowHelp(prev => !prev)}
              controls={helpId}
            />
          </div>
          <p className="text-sm text-muted">Eldningssäsong 1 juli – 30 juni</p>
        </div>
        {hasTemperatures && (
          <SegmentedControl
            label="Visa"
            options={METRIC_OPTIONS}
            value={metric}
            onChange={setMetric}
          />
        )}
      </div>
      <HelpText id={helpId} hidden={!showHelp}>
        <p>
          En säsong går från 1 juli till 30 juni, så att hela vintern hamnar i samma säsong. Överst
          jämförs säsongen hittills med förra säsongen fram till samma dag, räknat till den senaste
          dagen du har loggat.
        </p>
        <p className="mt-2">
          Graddagar mäter hur kallt det har varit: antal grader under {BASE_TEMP_C} °C för varje
          dygn, lagt ihop. Kg per graddag jämför säsonger med olika väder; blir den lägre har huset
          behövt mindre pellets för samma kyla. Diagrammet visar säsongernas förbrukning (eller
          graddagar) sedan 1 juli ovanpå varandra; tryck på en säsong under diagrammet för att dölja
          den.
        </p>
      </HelpText>

      {comparison ? (
        <Headline comparison={comparison} />
      ) : (
        <p className="px-4 pt-3 text-sm text-muted">
          Jämförelsen med förra säsongen kommer när det finns en hel säsong att jämföra med.
        </p>
      )}

      <div className="relative h-64 p-4 sm:h-80">
        <canvas ref={canvasRef} role="img" aria-label={ARIA_LABEL[shownMetric]} />
      </div>

      <SeasonTable seasons={seasons} />
      <p className="px-4 py-3 text-xs text-muted">
        {!hasTemperatures
          ? 'Välj en väderstation för att se graddagar och kg per graddag.'
          : 'Lägre kg per graddag betyder att huset behöver mindre pellets för samma kyla.'}
        {hasTemperatures &&
          seasons.some(s => s.degreeDays === null) &&
          ' "–" betyder att temperaturer saknas för en stor del av säsongen: välj väderstationen igen för att hämta dem.'}
      </p>
    </div>
  );
}
