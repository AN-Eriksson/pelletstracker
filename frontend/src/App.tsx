import React, { useCallback, useEffect, useState, useMemo } from 'react';
import PelletInputForm from './components/PelletInputForm';
import RecentInputsTable from './components/RecentInputsTable';
import ConsumptionChart from './components/ConsumptionChart';
import EditEntryModal from './components/EditEntryModal';
import SiteHeader from './components/SiteHeader';
import InventoryCard from './components/InventoryCard';
import InventoryPanel from './components/InventoryPanel';
import StockLevelDialog from './components/StockLevelDialog';
import TabBar from './components/TabBar';
import TodaySummary from './components/TodaySummary';
import OrderBanner from './components/OrderBanner';
import SettingsSection from './components/SettingsSection';
import { leavePage, startOnToday, usePlace } from './lib/navigation';
import PrivacyPolicy from './components/PrivacyPolicy';
import DeleteAccountDialog from './components/DeleteAccountDialog';
import { computeInventory } from './lib/inventory';
import WeatherCard from './components/WeatherCard';
import StationPicker from './components/StationPicker';
import ImportDialog from './components/ImportDialog';
import SeasonComparison from './components/SeasonComparison';
import OrderPlanner from './components/OrderPlanner';
import EnergySignature from './components/EnergySignature';
import { Entry } from './types/Entry';
import { Delivery } from './types/Delivery';
import { StockLevel } from './types/StockLevel';
import { DailyTemperature, WeatherSettings, WeatherStation } from './types/Weather';
import { CurrentUser, LoginOptions } from './types/Auth';
import { ImportSummary } from './types/Import';
import { AuthManager } from './lib/AuthManager';
import { ApiClient } from './lib/ApiClient';
import LoginForm from './components/LoginForm';
import Toast, { Notice } from './components/Toast';
import { errorMessage, errorStatus } from './lib/errors';

const authManager = new AuthManager();

// The backend sends a failed GitHub login back to /?login=<reason> (GitHubLoginFailureHandler)
const GITHUB_LOGIN_ERRORS: Record<string, string> = {
  avbruten: 'Inloggningen med GitHub avbröts.',
  fullt: 'Det går inte att skapa nya konton just nu. Försök igen senare.',
  fel: 'Inloggningen med GitHub misslyckades. Försök igen.',
};

/** Reads ?login=… once and removes it, so a reload does not show the message again */
function takeGitHubLoginError(): string | null {
  const params = new URLSearchParams(window.location.search);
  const reason = params.get('login');
  if (reason === null) {
    return null;
  }
  params.delete('login');
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''));
  return GITHUB_LOGIN_ERRORS[reason] ?? GITHUB_LOGIN_ERRORS.fel;
}

// Once, when the page loads (not in a useState initializer, which StrictMode runs twice)
const gitHubLoginError = takeGitHubLoginError();
startOnToday();

export default function App() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [entryToEdit, setEntryToEdit] = useState<Entry | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [deliveryToEdit, setDeliveryToEdit] = useState<Delivery | null>(null);
  const [stockLevels, setStockLevels] = useState<StockLevel[]>([]);
  // The stock level dialog: 'new', a level to edit, or closed
  const [levelToEdit, setLevelToEdit] = useState<StockLevel | 'new' | null>(null);
  const [weatherSettings, setWeatherSettings] = useState<WeatherSettings | null>(null);
  const [temperatures, setTemperatures] = useState<DailyTemperature[]>([]);
  const [isStationPickerOpen, setIsStationPickerOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  // undefined until the backend has answered whether the session cookie is still logged in
  const [user, setUser] = useState<CurrentUser | null | undefined>(undefined);
  const isLoggedIn = user === undefined ? null : user !== null;
  const [loginOptions, setLoginOptions] = useState<LoginOptions | null>(null);
  // Shown on the login screen until someone logs in, not again after a later logout
  const [loginError, setLoginError] = useState(gitHubLoginError);
  const [place, go] = usePlace();
  const inventory = useMemo(
    () => computeInventory(entries, deliveries, stockLevels),
    [entries, deliveries, stockLevels],
  );

  useEffect(() => {
    authManager.setOnAuthChange(setUser);
    // Both before the first render, so the login screen does not change shape after it appears
    Promise.all([authManager.checkSession(), authManager.loginOptions()]).then(
      ([currentUser, options]) => {
        setLoginOptions(options);
        setUser(currentUser);
      },
    );
    return () => {
      authManager.setOnAuthChange(undefined);
    };
  }, []);

  const [notice, setNotice] = useState<Notice | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);

  // A 401 means the session ended on the server (timed out or logged out elsewhere)
  const api = useMemo(
    () =>
      new ApiClient({
        onUnauthorized: () => {
          authManager.sessionExpired();
          setNotice({ kind: 'info', message: 'Du har loggats ut. Logga in igen.' });
        },
      }),
    [],
  );

  // Logs the error and tells the user. 401 is skipped: onUnauthorized above already explains it
  const showError = useCallback((err: unknown, action: string, retry?: () => void) => {
    console.error(`Failed to ${action}`, err);
    if (errorStatus(err) === 401) {
      return;
    }
    setNotice({
      kind: 'error',
      message: errorMessage(err, action),
      action: retry ? { label: 'Försök igen', onClick: retry } : undefined,
    });
  }, []);

  const openEdit = (entry: Entry) => {
    setEntryToEdit(entry);
  };
  const closeEdit = () => {
    setEntryToEdit(null);
  };

  // Data is loaded by the effect on isLoggedIn
  const handleLogin = async (username: string, password: string) => {
    try {
      await authManager.loginRequest(username, password);
      setNotice(null);
    } catch (err) {
      console.error('Login failed', err);
      throw err; // rethrow so LoginForm can show it
    }
  };

  const handleLogout = async () => {
    try {
      await authManager.logOut();
      setNotice(null);
    } catch (err) {
      showError(err, 'logga ut', handleLogout);
    }
  };

  // Throws so the dialog can say it failed; on success the login screen replaces the app
  const handleDeleteAccount = async () => {
    if (!user) return;
    await api.delete('/api/account', { username: user.username });
    setIsDeleteAccountOpen(false);
    authManager.sessionExpired();
    setNotice({ kind: 'info', message: 'Kontot och allt i det är borttaget.' });
  };

  const clearUserData = () => {
    setEntries([]);
    setEntryToEdit(null);
    setDeliveries([]);
    setDeliveryToEdit(null);
    setStockLevels([]);
    setLevelToEdit(null);
    setWeatherSettings(null);
    setTemperatures([]);
    setIsStationPickerOpen(false);
    setIsImportOpen(false);
  };

  // fetch* throw, load* report the error themselves
  const fetchEntries = useCallback(async () => {
    const response = await api.get(`/api/pellets`);
    setEntries(response.data);
  }, [api]);

  // The stock: deliveries and the stock levels the user set
  const fetchDeliveries = useCallback(async () => {
    const [deliveryResponse, levelResponse] = await Promise.all([
      api.get(`/api/deliveries`),
      api.get(`/api/stock-levels`),
    ]);
    setDeliveries(deliveryResponse.data);
    setStockLevels(levelResponse.data);
  }, [api]);

  const fetchWeather = useCallback(async () => {
    const [settings, temps] = await Promise.all([
      api.get(`/api/weather/settings`),
      api.get(`/api/weather/temperatures`),
    ]);
    setWeatherSettings(settings.data);
    setTemperatures(temps.data);
  }, [api]);

  const loadAllEntries = useCallback(async () => {
    try {
      await fetchEntries();
    } catch (err) {
      showError(err, 'hämta förbrukningen', loadAllEntries);
    }
  }, [fetchEntries, showError]);

  const loadAllDeliveries = useCallback(async () => {
    try {
      await fetchDeliveries();
    } catch (err) {
      showError(err, 'hämta lagret', loadAllDeliveries);
    }
  }, [fetchDeliveries, showError]);

  const loadWeather = useCallback(async () => {
    try {
      await fetchWeather();
    } catch (err) {
      showError(err, 'hämta väderdata', loadWeather);
    }
  }, [fetchWeather, showError]);

  // One message (and one retry for everything) when the server is down, instead of three in a row
  const loadEverything = useCallback(async () => {
    const results = await Promise.allSettled([fetchEntries(), fetchDeliveries(), fetchWeather()]);
    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    if (failed) {
      showError(failed.reason, 'hämta dina uppgifter', loadEverything);
    }
  }, [fetchEntries, fetchDeliveries, fetchWeather, showError]);

  const loadStations = useCallback(async (): Promise<WeatherStation[]> => {
    const response = await api.get(`/api/weather/stations`);
    return response.data;
  }, [api]);

  // Rethrows so StationPicker can tell the user (e.g. SMHI unreachable, 502)
  const selectStation = async (stationId: number) => {
    await api.put('/api/weather/station', { stationId });
    await loadWeather();
  };

  // Load everything once logged in, drop it again on logout or when the session ends
  useEffect(() => {
    if (isLoggedIn) {
      setLoginError(null);
      loadEverything();
    } else if (isLoggedIn === false) {
      clearUserData();
    }
  }, [isLoggedIn, loadEverything]);

  // The edit dialogs stay open on errors so nothing typed is lost. A 404 means the post was removed
  // elsewhere: close and reload so the list no longer shows it
  const handleSave = async (entry: Entry) => {
    try {
      await api.put(`/api/pellets/${entry.id}`, entry);
      closeEdit();
      await loadAllEntries();
    } catch (err) {
      if (errorStatus(err) === 409) {
        console.error('Failed to save entry', err);
        setNotice({
          kind: 'error',
          message: 'Det finns redan en förbrukning för det datumet. Ändra den i stället.',
        });
        return;
      }
      showError(err, 'spara förbrukningen');
      if (errorStatus(err) === 404) {
        closeEdit();
        await loadAllEntries();
      }
    }
  };

  const handleDelete = async (entry: Entry) => {
    try {
      await api.delete(`/api/pellets/${entry.id}`);
      closeEdit();
      await loadAllEntries();
    } catch (err) {
      showError(err, 'ta bort förbrukningen');
      if (errorStatus(err) === 404) {
        closeEdit();
        await loadAllEntries();
      }
    }
  };

  const addDelivery = async (date: string, amountKg: number) => {
    try {
      await api.post('/api/deliveries', { date, amountKg });
    } catch (err) {
      showError(err, 'spara påfyllningen');
      throw err; // rethrow so InventoryPanel keeps the input
    }
    await loadAllDeliveries();
  };

  const handleSaveDelivery = async (delivery: Delivery) => {
    try {
      await api.put(`/api/deliveries/${delivery.id}`, delivery);
      setDeliveryToEdit(null);
      await loadAllDeliveries();
    } catch (err) {
      showError(err, 'spara påfyllningen');
      if (errorStatus(err) === 404) {
        setDeliveryToEdit(null);
        await loadAllDeliveries();
      }
    }
  };

  const handleDeleteDelivery = async (delivery: Delivery) => {
    try {
      await api.delete(`/api/deliveries/${delivery.id}`);
      setDeliveryToEdit(null);
      await loadAllDeliveries();
    } catch (err) {
      showError(err, 'ta bort påfyllningen');
      if (errorStatus(err) === 404) {
        setDeliveryToEdit(null);
        await loadAllDeliveries();
      }
    }
  };

  // The dialog stays open with a message when saving fails, so the input is not lost
  const handleSaveLevel = async (level: StockLevel) => {
    try {
      const body = { date: level.date, amountKg: level.amountKg, note: level.note };
      if (level.id) await api.put(`/api/stock-levels/${level.id}`, body);
      else await api.post('/api/stock-levels', body);
      setLevelToEdit(null);
      await loadAllDeliveries();
    } catch (err) {
      showError(err, 'spara saldot');
      if (errorStatus(err) === 404) {
        setLevelToEdit(null);
        await loadAllDeliveries();
      }
    }
  };

  const handleDeleteLevel = async (level: StockLevel) => {
    try {
      await api.delete(`/api/stock-levels/${level.id}`);
      setLevelToEdit(null);
      await loadAllDeliveries();
    } catch (err) {
      showError(err, 'ta bort saldot');
      if (errorStatus(err) === 404) {
        setLevelToEdit(null);
        await loadAllDeliveries();
      }
    }
  };

  const previewImport = async (csv: string): Promise<ImportSummary> => {
    try {
      const response = await api.post('/api/pellets/import/preview', { csv });
      return response.data;
    } catch (err) {
      showError(err, 'läsa filen');
      throw err;
    }
  };

  const importCsv = async (csv: string) => {
    // Temperatures are fetched from the first entry on, when the station is picked
    const firstBefore = entries.reduce<string | null>(
      (first, e) => (first === null || e.date < first ? e.date : first),
      null,
    );
    let summary: ImportSummary;
    try {
      const response = await api.post('/api/pellets/import', { csv });
      summary = response.data;
    } catch (err) {
      showError(err, 'importera filen');
      throw err; // the dialog stays open
    }
    setIsImportOpen(false);
    const changed = summary.created + summary.updated;
    const olderThanBefore =
      weatherSettings?.stationId != null &&
      summary.from !== null &&
      firstBefore !== null &&
      summary.from < firstBefore;
    setNotice({
      kind: 'info',
      message:
        `${changed} ${changed === 1 ? 'dag' : 'dagar'} importerade.` +
        (olderThanBefore
          ? ' Välj väderstationen igen för att hämta temperaturer för de äldre dagarna.'
          : ''),
    });
    await loadAllEntries();
  };

  const addEntry = async (date: string, amountKg: number) => {
    try {
      await api.post('/api/pellets', { date, amountKg });
    } catch (err) {
      showError(err, 'spara förbrukningen');
      throw err; // rethrow so PelletInputForm keeps the input
    }
    await loadAllEntries();
  };

  // Nothing until /auth/me has answered, so neither the login screen nor the app flashes by
  if (isLoggedIn === null) {
    return null;
  }

  const showPrivacy = () => go('integritet');
  const privacyPolicy = <PrivacyPolicy onBack={() => leavePage(go)} />;

  // The login screen has its own full-screen layout, without the app's header; so has the privacy
  // policy when logged out
  if (isLoggedIn === false) {
    return (
      <>
        <Toast notice={notice} onDismiss={dismissNotice} />
        {place.tab === 'integritet' ? (
          <div className="min-h-dvh bg-brand-page px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-2xl">{privacyPolicy}</div>
          </div>
        ) : (
          <LoginForm
            onLogin={handleLogin}
            onShowPrivacy={showPrivacy}
            options={loginOptions}
            initialError={loginError}
          />
        )}
      </>
    );
  }

  return (
    // Mobile: cards straight on the page background, room at the bottom for the tab bar.
    // From sm: the whole app sits in one card, with the tabs under the logo
    <div className="max-w-4xl mx-auto p-4 pb-24 sm:my-6 sm:p-6 sm:bg-surface sm:rounded-lg sm:shadow-md">
      <Toast notice={notice} onDismiss={dismissNotice} />
      <SiteHeader />
      <TabBar tab={place.tab} onChange={tab => go(tab)} />

      <main className="space-y-4 sm:space-y-6">
        {place.tab === 'integritet' && privacyPolicy}

        {/* Idag: what is done every day. Log sacks, glance at the stock and the week, fix a typo */}
        {place.tab === 'idag' && (
          <>
            <PelletInputForm onAddEntry={addEntry} />
            <OrderBanner
              entries={entries}
              temperatures={temperatures}
              inventory={inventory}
              onOpen={() => go('mer', 'lager')}
            />
            <TodaySummary
              entries={entries}
              inventory={inventory}
              onOpenStock={() => go('mer', 'lager')}
            />
            <RecentInputsTable
              entries={entries}
              onEdit={openEdit}
              title="Senaste förbrukning"
              rows={3}
              onShowAll={() => go('mer', 'historik')}
            />
          </>
        )}

        {place.tab === 'statistik' && (
          <>
            <ConsumptionChart entries={entries} temperatures={temperatures} />
            <WeatherCard
              entries={entries}
              temperatures={temperatures}
              settings={weatherSettings}
              onPickStation={() => setIsStationPickerOpen(true)}
            />
            <EnergySignature entries={entries} temperatures={temperatures} />
            <SeasonComparison entries={entries} temperatures={temperatures} />
          </>
        )}

        {/* Mer: what is done now and then. The stock and orders, settings, and all entries last,
            since that list is long */}
        {place.tab === 'mer' && (
          <>
            <div id="lager" className="scroll-mt-4 space-y-4 sm:space-y-6">
              <InventoryCard
                inventory={inventory}
                deliveryCount={deliveries.length}
                onChangeLevel={() => setLevelToEdit('new')}
              />
              <InventoryPanel
                entries={entries}
                deliveries={deliveries}
                levels={stockLevels}
                onAddDelivery={addDelivery}
                onEditDelivery={setDeliveryToEdit}
                onEditLevel={setLevelToEdit}
              />
              <OrderPlanner entries={entries} inventory={inventory} temperatures={temperatures} />
            </div>
            <section
              id="installningar"
              aria-labelledby="installningar-rubrik"
              className="scroll-mt-4"
            >
              <h2 id="installningar-rubrik" className="mb-2 px-1 text-lg font-semibold">
                Inställningar
              </h2>
              <SettingsSection
                weatherSettings={weatherSettings}
                onPickStation={() => setIsStationPickerOpen(true)}
                displayName={user?.displayName}
                onLogout={handleLogout}
                onShowPrivacy={showPrivacy}
                onDeleteAccount={() => setIsDeleteAccountOpen(true)}
              />
            </section>
            <div id="historik" className="scroll-mt-4">
              <RecentInputsTable
                entries={entries}
                onEdit={openEdit}
                title="Alla poster"
                rows={10}
                onImport={() => setIsImportOpen(true)}
              />
            </div>
          </>
        )}

        {entryToEdit && (
          <EditEntryModal
            entry={entryToEdit}
            onClose={closeEdit}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        )}

        {isImportOpen && (
          <ImportDialog
            onPreview={previewImport}
            onImport={importCsv}
            onClose={() => setIsImportOpen(false)}
          />
        )}

        {isStationPickerOpen && (
          <StationPicker
            currentStationId={weatherSettings?.stationId ?? null}
            loadStations={loadStations}
            onSelect={selectStation}
            onClose={() => setIsStationPickerOpen(false)}
          />
        )}

        {levelToEdit && (
          <StockLevelDialog
            level={levelToEdit === 'new' ? null : levelToEdit}
            entries={entries}
            deliveries={deliveries}
            levels={stockLevels}
            onClose={() => setLevelToEdit(null)}
            onSave={handleSaveLevel}
            onDelete={handleDeleteLevel}
          />
        )}

        {isDeleteAccountOpen && user && (
          <DeleteAccountDialog
            username={user.username}
            onDelete={handleDeleteAccount}
            onClose={() => setIsDeleteAccountOpen(false)}
          />
        )}

        {deliveryToEdit && (
          <EditEntryModal
            entry={deliveryToEdit}
            title="Redigera påfyllning"
            onClose={() => setDeliveryToEdit(null)}
            onSave={handleSaveDelivery}
            onDelete={handleDeleteDelivery}
          />
        )}
      </main>
    </div>
  );
}
