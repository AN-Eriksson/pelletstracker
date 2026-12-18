import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { HelpButton, HelpText } from './HelpButton';
import SegmentedControl, { Option } from './SegmentedControl';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import {
  CONFIDENT_R2,
  EMPTY_WEEK_BELOW_C,
  MIN_WEEKS,
  REFERENCE_C,
  SeasonFit,
  SignatureScope,
  energySignature,
} from '../lib/energySignature';
import { SignatureChartManager } from '../lib/SignatureChartManager';
import { seasonStartYear } from '../lib/seasons';
import { useTheme } from '../lib/theme';
import { stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  entries: Entry[];
  temperatures: DailyTemperature[];
}

const SCOPE_OPTIONS: Option<SignatureScope>[] = [
  { value: 'recent', label: 'Senaste säsongerna' },
  { value: 'all', label: 'Alla' },
];

const number = (value: number, digits = 1) =>
  value.toLocaleString('sv-SE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// "+12 %", "−3 %" (a real minus sign), "±0 %"
const percent = (change: number) => {
  const rounded = Math.round(change * 100);
  if (rounded === 0) return '±0 %';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} %`;
};

/** The latest finished season against the one before, in plain words */
const verdict = (seasons: SeasonFit[], currentSeason: number): string | null => {
  const finished = seasons.filter(s => s.season !== currentSeason);
  const latest = finished[finished.length - 1];
  const before = finished[finished.length - 2];
  if (!latest || !before || latest.season !== before.season + 1) return null;

  const change = latest.atReference / before.atReference - 1;
  if (Math.abs(change) < 0.03) {
    return `${latest.label} behövde ungefär lika mycket som ${before.label} vid samma kyla.`;
  }
  return `${latest.label} behövde ${Math.abs(Math.round(change * 100))} % ${
    change < 0 ? 'mindre' : 'mer'
  } än ${before.label} vid samma kyla.`;
};

/**
 * The house's energy signature: how consumption follows the outdoor temperature, with the
 * temperature heating starts at, kg per degree colder and the base load. See lib/energySignature.ts.
 */
export default function EnergySignature({ entries, temperatures }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useTheme(); // the chart is drawn with the theme's colours
  const helpId = useId();
  const [showHelp, setShowHelp] = useState(false);
  const [scope, setScope] = useState<SignatureScope>('recent');
  const today = stripTimeFromDate(new Date());
  const currentSeason = seasonStartYear(today);

  const signature = useMemo(
    () => energySignature(entries, temperatures, scope, today),
    [entries, temperatures, scope, today],
  );

  useEffect(() => {
    if (!canvasRef.current || !signature) return;
    const manager = new SignatureChartManager(canvasRef.current);
    manager.render(signature.points, signature.fit, currentSeason);
    return () => manager.destroy();
  }, [signature, currentSeason, theme]);

  // Without a weather station there is nothing to compare with; the weather card asks for one
  if (temperatures.length === 0) return null;

  const fit = signature?.fit;
  const summary = signature ? verdict(signature.seasons, currentSeason) : null;

  return (
    <section className="bg-surface rounded shadow">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-1">
        <div className="flex items-center gap-1">
          <h2 className="text-lg font-semibold">Energisignatur</h2>
          <HelpButton
            label="Vad är en energisignatur?"
            expanded={showHelp}
            onToggle={() => setShowHelp(prev => !prev)}
            controls={helpId}
          />
        </div>
        {signature && (
          <SegmentedControl
            label="Räknat på"
            options={SCOPE_OPTIONS}
            value={scope}
            onChange={setScope}
          />
        )}
      </div>
      <HelpText id={helpId} hidden={!showHelp}>
        <p>
          Varje punkt är en vecka: veckans medeltemperatur ute och hur mycket du eldade per dag.
          Linjen är en modell av huset som räknas fram ur punkterna: under brytpunkten behöver huset
          värme, och behöver mer för varje grad kallare; över den går bara grundförbrukningen åt
          (varmvatten och förluster).
        </p>
        <p className="mt-2">
          Senaste säsongerna räknar på de två senaste hela säsongerna, alltså huset som det är nu;
          Alla räknar på varje vecka sedan du började logga. Tabellen jämför säsongerna med vad
          modellen för varje säsong förväntar sig vid {REFERENCE_C} °C, så att olika kalla vintrar
          inte spelar in. Hela veckor räknas, eftersom säckar loggas när de läggs i, inte när de
          brinner.
        </p>
        <p className="mt-2">
          En vecka utan pellets när det var kallare än {EMPTY_WEEK_BELOW_C} °C slås ihop med veckan
          före och efter till en punkt, eftersom pelletsen oftast fylldes på i förväg (t.ex. inför
          en resa) eller räckte från förra påfyllningen.
        </p>
      </HelpText>

      {!signature || !fit ? (
        <p className="px-4 py-4 text-sm text-secondary">
          Behöver minst {MIN_WEEKS} hela veckor med temperaturer, med både kalla och milda veckor,
          för att räkna fram husets energisignatur.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-3 px-4 pt-4 sm:grid-cols-3">
            <Figure
              value={`${number(fit.breakpoint)} °C`}
              label="Brytpunkt"
              text="huset behöver värme när det är kallare"
            />
            <Figure
              value={`${number(fit.slope)} kg/dag`}
              label="Per grad kallare"
              text={`så mycket mer per dag under ${number(fit.breakpoint)} °C`}
            />
            <Figure
              value={`${number(fit.base)} kg/dag`}
              label="Grundförbrukning"
              text="det som går åt oavsett väder"
            />
          </dl>

          <p className="px-4 pt-3 text-sm text-secondary">
            {summary && <>{summary} </>}
            {fit.r2 < CONFIDENT_R2
              ? 'Modellen är osäker: veckorna sprider sig mycket kring linjen.'
              : `Modellen förklarar ${Math.round(fit.r2 * 100)} % av skillnaden mellan veckorna.`}
          </p>

          <div className="relative h-72 p-4 sm:h-80">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Förbrukning per dag mot utetemperatur, en punkt per vecka, med husets modell"
            />
          </div>

          <SeasonTable seasons={signature.seasons} currentSeason={currentSeason} />

          <div className="px-4 py-2 text-xs text-muted border-t border-line">
            Räknat på {fit.weeks} veckor
            {signature.fittedOn.length > 0 && ` (${[...signature.fittedOn].reverse().join(', ')})`}.
            {signature.emptyColdWeeks > 0 &&
              ` ${signature.emptyColdWeeks} ${
                signature.emptyColdWeeks === 1 ? 'vecka' : 'veckor'
              } utan pellets under ${EMPTY_WEEK_BELOW_C} °C är sammanslagna med veckorna runt om.`}
          </div>
        </>
      )}
    </section>
  );
}

function Figure({ value, label, text }: { value: string; label: string; text: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-bold tabular-nums sm:text-2xl">{value}</dd>
      <dd className="text-xs text-faint">{text}</dd>
    </div>
  );
}

function SeasonTable({ seasons, currentSeason }: { seasons: SeasonFit[]; currentSeason: number }) {
  if (seasons.length === 0) return null;
  return (
    <div className="overflow-x-auto border-t border-line">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Husets förbrukning per säsong vid samma kyla</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="px-4 py-2 font-medium">
              Säsong
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              kg/dag vid {REFERENCE_C} °C
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium">
              Ändring
            </th>
            <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell">
              Per grad
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[...seasons].reverse().map(s => (
            <tr key={s.season}>
              <th scope="row" className="px-4 py-2 text-left font-medium">
                {s.label}
                {s.season === currentSeason && (
                  <span className="block text-xs font-normal text-muted">
                    pågår, preliminär ({s.weeks} veckor)
                  </span>
                )}
              </th>
              <td
                className={`px-2 py-2 text-right ${s.season === currentSeason ? 'text-muted' : ''}`}
              >
                {number(s.atReference)}
              </td>
              <td
                className={`px-2 py-2 text-right ${s.season === currentSeason ? 'text-muted' : ''}`}
              >
                {s.change === null ? '–' : percent(s.change)}
              </td>
              <td className="hidden px-4 py-2 text-right sm:table-cell">{number(s.slope, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
