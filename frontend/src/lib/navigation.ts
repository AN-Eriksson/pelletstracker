import { useCallback, useEffect, useState } from 'react';

/**
 * The app's three tabs, and the sections under Mer, kept in the URL hash ("#/statistik",
 * "#/mer/lager") so the back button works. The app always starts on Idag: a hash left from the last
 * visit is cleared when the page loads. "#/integritet" is the privacy policy: a page outside the tabs
 * that can also be opened logged out, and the one hash kept on load so it can be linked to.
 */
export type Tab = 'idag' | 'statistik' | 'mer' | 'integritet';
export type MoreSection = 'lager' | 'historik' | 'installningar';

export type Place = { tab: Tab; section: MoreSection | null };

const TABS: Tab[] = ['idag', 'statistik', 'mer', 'integritet'];
const SECTIONS: MoreSection[] = ['lager', 'historik', 'installningar'];

export const parsePlace = (hash: string): Place => {
  const [tab, section] = hash.replace(/^#\/?/, '').split('/');
  if (!TABS.includes(tab as Tab) || tab === 'idag') return { tab: 'idag', section: null };
  return {
    tab: tab as Tab,
    section:
      tab === 'mer' && SECTIONS.includes(section as MoreSection) ? (section as MoreSection) : null,
  };
};

export const placeHash = ({ tab, section }: Place): string =>
  tab === 'idag' ? '' : `#/${tab}${section ? `/${section}` : ''}`;

const currentPlace = () => parsePlace(window.location.hash);

// Marks history entries the app made, so "Tillbaka" knows whether going back stays in the app
const IN_APP = { pelletstracker: true };

/** Back where the user came from, or to Idag when the page was opened from a link */
export const leavePage = (go: (tab: Tab) => void) => {
  if (window.history.state?.pelletstracker) {
    window.history.back();
  } else {
    go('idag');
  }
};

/** The tab in the URL, and a function to go to a tab (and section under Mer) */
export const usePlace = (): [Place, (tab: Tab, section?: MoreSection) => void] => {
  const [place, setPlace] = useState<Place>(currentPlace);

  useEffect(() => {
    const update = () => setPlace(currentPlace());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  const go = useCallback((tab: Tab, section?: MoreSection) => {
    const next = { tab, section: section ?? null };
    const hash = placeHash(next);
    // A new history entry, so back returns to the previous tab
    window.history.pushState(IN_APP, '', hash || window.location.pathname + window.location.search);
    setPlace(next);
  }, []);

  // A new tab starts at the top; a section under Mer is scrolled to
  useEffect(() => {
    if (place.section) {
      document.getElementById(place.section)?.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [place]);

  return [place, go];
};

/** Always open on Idag: drop the tab left in the URL (once, when the page loads) */
export const startOnToday = () => {
  // usePlace decides where a tab starts; the browser's own restoring would scroll it elsewhere
  window.history.scrollRestoration = 'manual';
  if (window.location.hash && parsePlace(window.location.hash).tab !== 'integritet') {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
};
