import React from 'react';

interface Props {
  onBack: () => void;
}

/** Where questions go; the app has no e-mail address of its own */
export const ISSUES_URL = 'https://github.com/AN-Eriksson/pelletstracker/issues';

const UPDATED = '19 december 2026';

/**
 * The privacy policy ("#/integritet"), readable logged in and logged out. Keep it in step with what
 * the app stores: a new table or log line with personal data belongs here too.
 */
export default function PrivacyPolicy({ onBack }: Props) {
  return (
    <article className="space-y-5 rounded bg-surface p-5 text-sm text-body shadow sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-ink">Integritetspolicy</h1>
          <p className="text-xs text-muted">Senast ändrad {UPDATED}</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-11 shrink-0 rounded-md border border-line-strong bg-surface px-4 text-sm text-body hover:bg-surface-hover"
        >
          Tillbaka
        </button>
      </div>

      <Section title="Kort sagt">
        <p>
          PelletTracker sparar det som behövs för att appen ska fungera: ditt konto och det du själv
          för in. Inget används till reklam, analys eller spårning, och inget säljs eller lämnas ut.
          Du kan när som helst exportera din förbrukning och ta bort kontot med allt som hör till
          det.
        </p>
      </Section>

      <Section title="Vem ansvarar">
        <p>
          Appen är ett hobbyprojekt som drivs av en privatperson, GitHub-användaren{' '}
          <Link href="https://github.com/AN-Eriksson">AN-Eriksson</Link>, som är
          personuppgiftsansvarig.
        </p>
      </Section>

      <Section title="Vilka uppgifter som sparas">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Ditt konto:</strong> ditt GitHub-användarnamn, GitHubs nummer för ditt konto och
            när kontot skapades. Appen får bara din offentliga GitHub-profil, inte din e-post, och
            sparar ingen nyckel till ditt GitHub-konto.
          </li>
          <li>
            <strong>Det du för in:</strong> förbrukning per dag, påfyllningar, saldon med
            anteckningar och vilken SMHI-station du valt.
          </li>
          <li>
            <strong>Inloggningen:</strong> en session på servern, kopplad till ditt användarnamn,
            och två cookies i webbläsaren: en för sessionen och en som skyddar mot förfalskade
            anrop. Sessionen tas bort när du loggar ut och upphör efter en tid utan användning.
          </li>
          <li>
            <strong>Inställningar:</strong> tema och om du räknar i säckar eller kilo sparas bara i
            din webbläsare och skickas aldrig till servern.
          </li>
          <li>
            <strong>Loggar:</strong> servern loggar fel, till exempel en inloggning som misslyckas.
            Loggarna sparas i högst 7 dagar.
          </li>
        </ul>
        <p>
          Din förbrukning kan säga något om när du är hemma, och väderstationen ungefär var du bor.
          Därför visas uppgifterna bara för dig.
        </p>
      </Section>

      <Section title="Varför och med vilken rätt">
        <p>
          Uppgifterna behandlas för att ge dig tjänsten du har bett om: att logga förbrukning och se
          statistik och prognoser. Den rättsliga grunden är avtal (artikel 6.1 b i
          dataskyddsförordningen, GDPR). Cookies används bara för att inloggningen ska fungera,
          därför frågar appen inte om lov för dem.
        </p>
      </Section>

      <Section title="Var uppgifterna finns">
        <ul className="list-disc space-y-1 pl-5">
          <li>På en server i Sverige.</li>
          <li>
            <strong>Cloudflare</strong> förmedlar trafiken till servern och ser därför din
            IP-adress.
          </li>
          <li>
            <strong>GitHub</strong> sköter inloggningen och vet alltså att du använder appen.
          </li>
          <li>
            <strong>SMHI</strong>: appen hämtar temperaturer för stationen, men skickar inget om
            dig.
          </li>
        </ul>
      </Section>

      <Section title="Hur länge">
        <p>
          Så länge du har kvar ditt konto. När du tar bort det raderas kontot, allt du fört in och
          dina sessioner direkt. Loggarna försvinner inom 7 dagar.
        </p>
      </Section>

      <Section title="Dina rättigheter">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Se och rätta:</strong> allt som sparas om dig syns i appen och går att ändra
            där.
          </li>
          <li>
            <strong>Få ut:</strong> exportera förbrukningen som CSV under Mer → Alla poster.
          </li>
          <li>
            <strong>Radera:</strong> ta bort kontot under Mer → Inställningar.
          </li>
          <li>
            <strong>Klaga:</strong> hos Integritetsskyddsmyndigheten,{' '}
            <Link href="https://www.imy.se">imy.se</Link>.
          </li>
        </ul>
      </Section>

      <Section title="Frågor">
        <p>
          Skapa ett ärende på <Link href={ISSUES_URL}>GitHub</Link>. Ärenden där är offentliga, så
          skriv inget du inte vill att andra ska se.
        </p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-accent underline">
      {children}
    </a>
  );
}
