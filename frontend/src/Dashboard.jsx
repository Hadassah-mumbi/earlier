import { useCallback, useEffect, useId, useState } from 'react';
import OurDataMap from './home/map/OurDataMap.jsx';
import {
  deleteOriginScenario, deleteSearch, fetchAdminUsers, fetchDashboardData, fetchPredictionOptions,
  getOriginScenario, getSearch, listOriginScenarios, listSearches, runUnifiedPrediction,
  saveOriginScenario, updateAdminUser, updatePassword, updateProfile,
} from './api.js';

const number = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const copy = {
  en: {
    predictions: 'Predictions', searches: 'My Searches', data: 'Our Data', settings: 'Settings',
    users: 'User Management', logout: 'Log out', dark: 'Dark mode', light: 'Light mode',
    welcome: 'Welcome back,', greeting: 'Your workspace', quickSearch: 'Search countries and reports…',
    run: 'Run prediction', save: 'Save prediction', profile: 'Profile information',
    security: 'Security & password', appearance: 'Appearance & language', currentPassword: 'Current password',
    newPassword: 'New password', confirmPassword: 'Confirm new password', saveChanges: 'Save changes',
    noResults: 'No saved predictions yet. Run a forecast and save it to see it here.',
    chooseCountry: 'Choose a country', allYears: 'All years', year: 'Year', country: 'Country',
    datasets: 'Country data explorer', loading: 'Loading data…', language: 'Language',
    english: 'English', swahili: 'Kiswahili', active: 'Active', disabled: 'Disabled',
    predictionsDescription: 'Choose an origin country, host countries, and a future period to see a projection.',
    originScenario: 'Future origin projection', originScenarioDescription: 'Choose an origin, adjust conflict intensity, and view estimated refugee flows to host countries.',
    hostForecast: 'Host-country forecast', saveScenario: 'Save to My Searches', scenarioSaved: 'Saved to My Searches.',
    ipcPhaseLabel: 'Food insecurity (IPC phase)', estimatedHosts: 'Estimated host countries',
    recordedMapTitle: 'Recorded refugee flows', recordedMapDescription: 'Explore recorded routes. Click an origin country to select it below; forecasts are generated for future years only.',
    projectionMapTitle: 'Selected flows + future projection', mapForecastYear: 'Show projection year', mapProjectionHelp: 'Only projected routes from the selected origin to the selected destinations are shown.',
    originInput: 'Origin country', originHelp: 'The country people are leaving.',
    destinationInput: 'Host country', hostCountryHelp: 'A country people flee to for safety.',
    destinationSelectionHelp: 'Choose all host countries or turn it off to select one or more.',
    allDestinations: 'All host countries', firstForecastYear: 'First forecast year', forecastLength: 'Future years to project',
    conflictIntensity: 'Conflict intensity', conflictIntensityHelp: 'How severe conflict is expected to be in the origin country. Higher levels may increase the forecast.',
    runProjection: 'Run future projection', projectionResults: 'Future projection',
    originFlowsTitle: 'Projected flows from', hostOutlookTitle: 'Overall outlook for',
    hostedTotal: 'Projected refugees hosted', selectedFlow: 'Projected flow from selected origin',
    projectionInputs: 'Set up your projection', projectedOriginTotal: 'Total projected from this origin',
    destinationOrHost: 'Destination / host',
    noForecast: 'Select your countries and future period, then run a projection to see the report.',
    exploreMovement: 'Explore movement', view: 'View', originFlows: 'Origin country flows',
    hostView: 'Asylum / host country', filterOrigin: 'Filter origin country', selectHost: 'Select host country',
    mapHelpTitle: 'Reading this map', mapHelp: 'Select a country marker to highlight recorded origin-to-host pairs. Lines show country totals, not verified individual routes.',
    scenarioFactors: 'Scenario factors', conflictType: 'What-if conflict type', asRecorded: 'As recorded today',
    intensity: 'Conflict intensity', intensityHelp: 'Intensity is relative to each origin country’s history for that conflict type.',
    costPerson: 'Cost/person/year (USD)', capacityUnit: 'People per capacity unit',
    mapTitle: 'Refugee flow map', recordedPeople: 'recorded people', loadingMap: 'Loading map data',
    updatingMap: 'Updating map…', historicalRecords: 'Historical records', selected: 'Selected',
    hostPrompt: 'Switch to host-country view and select a country to run its forecast scenario.',
    firstYear: 'First-year scenario', scenarioEstimate: 'Scenario estimate, not an observed count.',
    estimatedCost: 'Estimated annual cost', overallSurge: 'Overall surge risk', forecastByYear: 'Forecast by year',
    largestOrigins: 'Largest origin flows', notRated: 'Not rated', namePrediction: 'Name this prediction (optional)',
    savedPrediction: 'Prediction saved to My Searches.', saving: 'Saving…',
    searchesDescription: 'Open a saved scenario to review the inputs and model report.',
    savedPredictions: 'Saved predictions', reports: 'reports', searchReports: 'Search reports…',
    noMatches: 'No reports match your search.', prediction: 'Prediction', hostCountry: 'Host country',
    scenario: 'Scenario', saved: 'Saved', firstYearTotal: 'First-year total', viewReport: 'View report',
    deletePrediction: 'Delete prediction', savedScenario: 'SAVED MODEL SCENARIO', lastRecorded: 'Last recorded total',
    conflictScenario: 'Conflict scenario', highestSurge: 'Highest surge tier', scenarioRefugees: 'Scenario refugees',
    wherePeople: 'Where people may come from', originCountry: 'Origin country', actualData: 'Last observed',
    forecastTotal: 'Scenario total', risk: 'Surge risk', savedAssumptions: 'Saved assumptions',
    allCountries: 'All countries', countryRecords: 'country-year records',
    'Displacement & population': 'Displacement & population', 'Conflict & security': 'Conflict & security',
    'Conflict by event type': 'Conflict by event type', 'Climate & food insecurity': 'Climate & food insecurity',
    refugees: 'Refugees', asylumSeekers: 'Asylum-seekers', idps: 'Internally displaced people',
    conflictEvents: 'Conflict events', fatalities: 'Fatalities', rainfall: 'Rainfall (mm)',
    averageTemp: 'Average temperature (°C)', ipcPhase: 'People in IPC Phase 3+',
    battlesEvents: 'Battles · events', battlesFatalities: 'Battles · fatalities',
    explosionsEvents: 'Explosions · events', explosionsFatalities: 'Explosions · fatalities',
    protestsEvents: 'Protests · events', protestsFatalities: 'Protests · fatalities',
    riotsEvents: 'Riots · events', riotsFatalities: 'Riots · fatalities',
    strategicEvents: 'Strategic developments · events', strategicFatalities: 'Strategic developments · fatalities',
    violenceEvents: 'Violence against civilians · events', violenceFatalities: 'Violence against civilians · fatalities',
    dataFootnote: 'Blank values mean the source did not report a value for that country and year. Food insecurity and climate are context data and are not inputs to the current forecast model.',
    countryDataDescription: 'Compare available country-year records across sources.',
    profileName: 'Full name', emailAddress: 'Email address', updatePassword: 'Update password',
    savedDevice: 'Your language and theme are saved on this device.', workspaceDetails: 'Workspace details',
    accountType: 'Account type', admin: 'Administrator', registeredUser: 'Registered user',
    dataScope: 'Data scope', forecastLimit: 'Forecasts are scenarios, not observed counts or guaranteed predictions.',
    settingsDescription: 'Manage your profile, security, and workspace appearance.',
    profileUpdated: 'Profile updated.', passwordUpdated: 'Password updated.', passwordsMismatch: 'New passwords do not match.',
    dataScopeDescription: 'Historical East Africa dataset, through the latest supplied year.',
    userManagementTitle: 'ADMINISTRATION', registeredAccounts: 'Review registered accounts and manage access.',
    reviewUsers: 'Review registered accounts and manage access.', totalUsers: 'Total registered users',
    activeUsers: 'Active users', adminAccounts: 'Administrator accounts', registeredUsers: 'Registered users',
    nameEmail: 'Name & email', role: 'Role', dateJoined: 'Date joined', status: 'Status',
    actions: 'Actions', userRole: 'User', adminRole: 'Admin', disable: 'Disable', enable: 'Enable',
    accounts: 'accounts', searchUsers: 'Search users…',
    pairFlows: 'Country-to-country recorded flows', origin: 'Origin country', host: 'Host country',
    noPairData: 'No pair-level records were found for these filters.',
    filterPairPrompt: 'Choose a country and/or year to inspect recorded country-to-country refugee and asylum-seeker totals.',
  },
  sw: {
    predictions: 'Utabiri', searches: 'Utafutaji Wangu', data: 'Data Zetu', settings: 'Mipangilio',
    users: 'Usimamizi wa Watumiaji', logout: 'Ondoka', dark: 'Hali ya giza', light: 'Hali ya mwanga',
    welcome: 'Karibu tena,', greeting: 'Nafasi yako ya kazi', quickSearch: 'Tafuta nchi na ripoti…',
    run: 'Fanya utabiri', save: 'Hifadhi utabiri', profile: 'Taarifa za wasifu',
    security: 'Usalama na nenosiri', appearance: 'Mwonekano na lugha', currentPassword: 'Nenosiri la sasa',
    newPassword: 'Nenosiri jipya', confirmPassword: 'Thibitisha nenosiri jipya', saveChanges: 'Hifadhi mabadiliko',
    noResults: 'Hakuna utabiri uliohifadhiwa. Fanya utabiri na uuhifadhi ili uuone hapa.',
    chooseCountry: 'Chagua nchi', allYears: 'Miaka yote', year: 'Mwaka', country: 'Nchi',
    datasets: 'Kichunguzi cha data za nchi', loading: 'Inapakia data…', language: 'Lugha',
    english: 'English', swahili: 'Kiswahili', active: 'Hai', disabled: 'Imezimwa',
    predictionsDescription: 'Chagua nchi ya asili, nchi mwenyeji na kipindi cha baadaye ili kuona makadirio.',
    originScenario: 'Makadirio ya baadaye kutoka nchi ya asili', originScenarioDescription: 'Chagua nchi ya asili, rekebisha kiwango cha mgogoro, na uone mtiririko wa wakimbizi unaokadiriwa kwenda nchi mwenyeji.',
    hostForecast: 'Utabiri wa nchi mwenyeji', saveScenario: 'Hifadhi kwenye Utafutaji Wangu', scenarioSaved: 'Imehifadhiwa kwenye Utafutaji Wangu.',
    ipcPhaseLabel: 'Uhaba wa chakula (awamu ya IPC)', estimatedHosts: 'Nchi mwenyeji zinazokadiriwa',
    recordedMapTitle: 'Mtiririko wa wakimbizi uliorekodiwa', recordedMapDescription: 'Chunguza njia zilizorekodiwa. Bofya nchi ya asili ili kuichagua hapa chini; utabiri ni wa miaka ijayo pekee.',
    projectionMapTitle: 'Mtiririko uliochaguliwa + makadirio ya baadaye', mapForecastYear: 'Onyesha makadirio ya mwaka', mapProjectionHelp: 'Njia zinazoonyeshwa ni makadirio tu kutoka nchi ya asili iliyochaguliwa hadi nchi lengwa zilizochaguliwa.',
    originInput: 'Nchi ya asili', originHelp: 'Nchi ambayo watu wanaondoka.',
    destinationInput: 'Nchi mwenyeji', hostCountryHelp: 'Nchi ambayo watu hukimbilia kutafuta usalama.',
    destinationSelectionHelp: 'Chagua nchi zote mwenyeji au zima chaguo hilo ili kuchagua nchi moja au zaidi.',
    allDestinations: 'Nchi zote mwenyeji', firstForecastYear: 'Mwaka wa kwanza wa utabiri', forecastLength: 'Miaka ya baadaye ya kukadiria',
    conflictIntensity: 'Kiwango cha mgogoro', conflictIntensityHelp: 'Ukali unaotarajiwa wa mgogoro katika nchi ya asili. Kiwango cha juu kinaweza kuongeza utabiri.',
    runProjection: 'Fanya makadirio ya baadaye', projectionResults: 'Makadirio ya baadaye',
    originFlowsTitle: 'Mtiririko unaokadiriwa kutoka', hostOutlookTitle: 'Mtazamo wa jumla kwa',
    hostedTotal: 'Wakimbizi wanaokadiriwa kuhifadhiwa', selectedFlow: 'Mtiririko unaokadiriwa kutoka nchi iliyochaguliwa',
    projectionInputs: 'Weka makadirio yako', projectedOriginTotal: 'Jumla inayokadiriwa kutoka nchi hii',
    destinationOrHost: 'Nchi lengwa / mwenyeji',
    noForecast: 'Chagua nchi na kipindi cha baadaye, kisha endesha utabiri ili kuona ripoti.',
    exploreMovement: 'Chunguza mienendo', view: 'Tazama', originFlows: 'Mienendo kutoka nchi ya asili',
    hostView: 'Nchi ya hifadhi', filterOrigin: 'Chuja nchi ya asili', selectHost: 'Chagua nchi mwenyeji',
    mapHelpTitle: 'Jinsi ya kusoma ramani', mapHelp: 'Chagua alama ya nchi ili kuangazia rekodi za asili hadi nchi mwenyeji. Mistari inaonyesha jumla za nchi, si njia halisi za watu.',
    scenarioFactors: 'Vigezo vya hali', conflictType: 'Aina ya mgogoro wa kubadilisha', asRecorded: 'Kama ilivyoripotiwa',
    intensity: 'Kiwango cha mgogoro', intensityHelp: 'Kiwango kinahusiana na historia ya kila nchi ya asili kwa aina hiyo ya mgogoro.',
    costPerson: 'Gharama kwa mtu/mwaka (USD)', capacityUnit: 'Watu kwa kila kitengo cha uwezo',
    mapTitle: 'Ramani ya mtiririko wa wakimbizi', recordedPeople: 'watu walioripotiwa', loadingMap: 'Inapakia data ya ramani',
    updatingMap: 'Inasasisha ramani…', historicalRecords: 'Rekodi za kihistoria', selected: 'Imechaguliwa',
    hostPrompt: 'Badili hadi mwonekano wa nchi mwenyeji na uchague nchi ili kupata utabiri.',
    firstYear: 'Hali ya mwaka wa kwanza', scenarioEstimate: 'Makadirio ya hali, si hesabu iliyozingatiwa.',
    estimatedCost: 'Gharama ya mwaka inayokadiriwa', overallSurge: 'Hatari ya ongezeko', forecastByYear: 'Utabiri kwa mwaka',
    largestOrigins: 'Mtiririko mkubwa wa asili', notRated: 'Haijakadiriwa', namePrediction: 'Ipe utabiri jina (si lazima)',
    savedPrediction: 'Utabiri umehifadhiwa kwenye Utafutaji Wangu.', saving: 'Inahifadhi…',
    searchesDescription: 'Fungua hali iliyohifadhiwa ili kukagua vigezo na ripoti ya modeli.',
    savedPredictions: 'Utabiri uliohifadhiwa', reports: 'ripoti', searchReports: 'Tafuta ripoti…',
    noMatches: 'Hakuna ripoti inayolingana na utafutaji.', prediction: 'Utabiri', hostCountry: 'Nchi mwenyeji',
    scenario: 'Hali', saved: 'Tarehe ya kuhifadhi', firstYearTotal: 'Jumla ya mwaka wa kwanza', viewReport: 'Tazama ripoti',
    deletePrediction: 'Futa utabiri', savedScenario: 'HALI YA MODELI ILIYOHIFADHIWA', lastRecorded: 'Jumla ya mwisho iliyoripotiwa',
    conflictScenario: 'Hali ya mgogoro', highestSurge: 'Kiwango cha juu cha ongezeko', scenarioRefugees: 'Wakimbizi wa hali',
    wherePeople: 'Nchi za asili zinazowezekana', originCountry: 'Nchi ya asili', actualData: 'Rekodi ya mwisho',
    forecastTotal: 'Jumla ya hali', risk: 'Hatari ya ongezeko', savedAssumptions: 'Vigezo vilivyohifadhiwa',
    allCountries: 'Nchi zote', countryRecords: 'rekodi za nchi na mwaka',
    'Displacement & population': 'Uhamishaji na idadi ya watu', 'Conflict & security': 'Migogoro na usalama',
    'Conflict by event type': 'Migogoro kwa aina ya tukio', 'Climate & food insecurity': 'Hali ya hewa na uhaba wa chakula',
    refugees: 'Wakimbizi', asylumSeekers: 'Wanaotafuta hifadhi', idps: 'Watu waliohamishwa ndani ya nchi',
    conflictEvents: 'Matukio ya migogoro', fatalities: 'Vifo', rainfall: 'Mvua (mm)',
    averageTemp: 'Wastani wa halijoto (°C)', ipcPhase: 'Watu katika awamu ya IPC 3+',
    battlesEvents: 'Vita · matukio', battlesFatalities: 'Vita · vifo',
    explosionsEvents: 'Milipuko · matukio', explosionsFatalities: 'Milipuko · vifo',
    protestsEvents: 'Maandamano · matukio', protestsFatalities: 'Maandamano · vifo',
    riotsEvents: 'Ghasia · matukio', riotsFatalities: 'Ghasia · vifo',
    strategicEvents: 'Maendeleo ya kimkakati · matukio', strategicFatalities: 'Maendeleo ya kimkakati · vifo',
    violenceEvents: 'Ukatili dhidi ya raia · matukio', violenceFatalities: 'Ukatili dhidi ya raia · vifo',
    dataFootnote: 'Thamani tupu ina maana chanzo hakikutoa taarifa kwa nchi na mwaka huo. Hali ya hewa na uhaba wa chakula ni muktadha, si vigezo vya modeli ya sasa.',
    countryDataDescription: 'Linganisha rekodi zinazopatikana za nchi na mwaka kutoka vyanzo mbalimbali.',
    profileName: 'Jina kamili', emailAddress: 'Anwani ya barua pepe', updatePassword: 'Sasisha nenosiri',
    savedDevice: 'Lugha na mwonekano vimehifadhiwa kwenye kifaa hiki.', workspaceDetails: 'Maelezo ya nafasi ya kazi',
    accountType: 'Aina ya akaunti', admin: 'Msimamizi', registeredUser: 'Mtumiaji aliyesajiliwa',
    dataScope: 'Wigo wa data', forecastLimit: 'Utabiri ni hali zinazokadiriwa, si hesabu halisi au ahadi.',
    settingsDescription: 'Dhibiti wasifu, usalama na mwonekano wa nafasi yako ya kazi.',
    profileUpdated: 'Wasifu umesasishwa.', passwordUpdated: 'Nenosiri limesasishwa.', passwordsMismatch: 'Nenosiri jipya halilingani.',
    dataScopeDescription: 'Seti ya data ya kihistoria ya Afrika Mashariki hadi mwaka wa hivi karibuni uliotolewa.',
    userManagementTitle: 'USIMAMIZI', registeredAccounts: 'Kagua akaunti zilizosajiliwa na udhibiti ufikiaji.',
    reviewUsers: 'Kagua akaunti zilizosajiliwa na udhibiti ufikiaji.', totalUsers: 'Jumla ya watumiaji',
    activeUsers: 'Watumiaji hai', adminAccounts: 'Akaunti za wasimamizi', registeredUsers: 'Watumiaji waliosajiliwa',
    nameEmail: 'Jina na barua pepe', role: 'Jukumu', dateJoined: 'Tarehe ya kujiunga', status: 'Hali',
    actions: 'Vitendo', userRole: 'Mtumiaji', adminRole: 'Msimamizi', disable: 'Zima', enable: 'Washa',
    accounts: 'akaunti', searchUsers: 'Tafuta watumiaji…',
    pairFlows: 'Mtiririko uliorekodiwa kati ya nchi', origin: 'Nchi ya asili', host: 'Nchi mwenyeji',
    noPairData: 'Hakuna rekodi za nchi mbili zilizopatikana kwa vichujio hivi.',
    filterPairPrompt: 'Chagua nchi na/au mwaka ili kuona jumla za wakimbizi na wanaotafuta hifadhi kati ya nchi.',
  },
};

const navItems = [
  { id: 'predictions', icon: 'chart' },
  { id: 'searches', icon: 'search' },
  { id: 'data', icon: 'database' },
];

function Icon({ name }) {
  const paths = {
    chart: <><path d="M3 19V5" /><path d="M3 19h18" /><path d="m6 15 4-4 3 2 6-7" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.4 15.4 4.2 4.2" /></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.8-1.8 3.1-2.1-.6a8 8 0 0 1-1.7 1l-.5 2.1h-3.6l-.5-2.1a8 8 0 0 1-1.7-1l-2.1.6-1.8-3.1L6 15a8 8 0 0 1 0-2l-1.3-1.4 1.8-3.1 2.1.6a8 8 0 0 1 1.7-1l.5-2.1h3.6l.5 2.1a8 8 0 0 1 1.7 1l2.1-.6 1.8 3.1L19.5 13a8 8 0 0 1-.1 2Z" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" /></>,
    logout: <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
    language: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></>,
  };
  return <svg className="dash-icon" viewBox="0 0 24 24" aria-hidden="true">{paths[name] ?? paths.chart}</svg>;
}

function Notice({ message, error = false }) {
  return message ? <p className={`dash-notice${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{message}</p> : null;
}

function HelpTip({ text }) {
  const tooltipId = useId();
  return (
    <span className="help-tip">
      <button className="help-tip__button" type="button" aria-label="More information" aria-describedby={tooltipId}>i</button>
      <span className="help-tip__text" id={tooltipId} role="tooltip">{text}</span>
    </span>
  );
}

function HostForecast({ t, onAuthExpired }) {
  const [years, setYears] = useState([]);
  const [year, setYear] = useState(null);
  const [mode, setMode] = useState('origin');
  const [mapData, setMapData] = useState(null);
  const [selected, setSelected] = useState('');
  const [forecast, setForecast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflictType, setConflictType] = useState('');
  const [conflictLevel, setConflictLevel] = useState(50);
  const [cost, setCost] = useState(350);
  const [capacity, setCapacity] = useState(20000);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchYears().then((result) => {
      setYears(result.years);
      setYear(result.max_year);
    }).catch((reason) => setError(reason.message));
  }, []);

  useEffect(() => {
    if (year === null) return undefined;
    const controller = new AbortController();
    setBusy(true);
    fetchMapData({ year, mode, signal: controller.signal })
      .then(setMapData)
      .catch((reason) => { if (reason.name !== 'AbortError') setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [year, mode]);

  useEffect(() => {
    if (mode !== 'asylum' || !selected) {
      setForecast(null);
      return undefined;
    }
    const controller = new AbortController();
    setForecast(null);
    fetchForecast({ country: selected, startYear: 2026, years: 3, conflictType, conflictLevel, signal: controller.signal })
      .then(setForecast)
      .catch((reason) => {
        if (reason.status === 401) onAuthExpired();
        if (reason.name !== 'AbortError') setForecast({ error: reason.message });
      });
    return () => controller.abort();
  }, [mode, selected, conflictType, conflictLevel, onAuthExpired]);

  const countryNames = mapData?.countries.map((item) => item.name) ?? [];
  const annual = forecast?.predictions?.[0]?.total ?? 0;
  const save = async () => {
    setMessage(t('saving'));
    try {
      await saveSearch({ country: selected, conflictType, conflictLevel, cost, perUnit: capacity, title });
      setMessage(t('savedPrediction'));
      setTitle('');
    } catch (reason) {
      if (reason.status === 401) onAuthExpired();
      setMessage(reason.message);
    }
  };

  return (
    <div className="host-forecast-view">
      <Notice message={error} error />
      <div className="prediction-layout">
        <section className="dash-card prediction-controls">
          <h2>{t('exploreMovement')}</h2>
          <div className="field">
            <label htmlFor="flow-mode">{t('view')}</label>
            <select id="flow-mode" value={mode} onChange={(event) => { setMode(event.target.value); setSelected(''); }}>
              <option value="origin">{t('originFlows')}</option><option value="asylum">{t('hostView')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="map-year">{t('year')}</label>
            <select id="map-year" value={year ?? ''} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((item) => <option key={item} value={item}>{item}{item === 2026 ? ' · part-year' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="map-country">{mode === 'origin' ? t('filterOrigin') : t('selectHost')}</label>
            <select id="map-country" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">{t('chooseCountry')}</option>
              {countryNames.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
          <div className="control-explainer">
            <strong>{t('mapHelpTitle')}</strong>
            <p>{t('mapHelp')}</p>
          </div>
          {mode === 'asylum' && selected && (
            <div className="model-controls">
              <h3>{t('scenarioFactors')}</h3>
              <label className="field">{t('conflictType')}
                <select value={conflictType} onChange={(event) => setConflictType(event.target.value)}>
                  <option value="">{t('asRecorded')}</option>
                  {['Battles', 'Violence against civilians', 'Explosions/Remote violence', 'Riots', 'Protests', 'Strategic developments'].map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <label className="field">{t('intensity')} · {conflictLevel}/100
                <input type="range" min="0" max="100" step="5" disabled={!conflictType} value={conflictLevel} onChange={(event) => setConflictLevel(Number(event.target.value))} />
                <small>{t('intensityHelp')}</small>
              </label>
              <div className="field-grid">
                <label className="field">{t('costPerson')}<input type="number" min="0" value={cost} onChange={(event) => setCost(Math.max(0, Number(event.target.value)))} /></label>
                <label className="field">{t('capacityUnit')}<input type="number" min="1" value={capacity} onChange={(event) => setCapacity(Math.max(1, Number(event.target.value)))} /></label>
              </div>
            </div>
          )}
        </section>
        <section className="dash-card prediction-map-card" aria-label="Interactive refugee flow map">
          <div className="card-title-row"><h2>{t('mapTitle')}</h2><span>{mapData ? `${number.format(mapData.total_refugees)} ${t('recordedPeople')}` : t('loadingMap')}</span></div>
          <FlowMap data={mapData} selectedCountry={selected} onCountrySelect={setSelected} />
          <div className="map-year-control">
            <span>{years[0] ?? '—'}</span>
            <input aria-label="Map year" type="range" min="0" max={Math.max(years.length - 1, 0)} value={Math.max(years.indexOf(year), 0)}
              onChange={(event) => setYear(years[Number(event.target.value)])} />
            <span>{years.at(-1) ?? '—'}</span>
          </div>
          {selected && <p className="selected-country-note">{t('selected')}: <b>{selected}</b>. {t('mapHelpTitle')}.</p>}
        </section>
        <aside className="dash-card forecast-report">
          <p className="page-kicker">AI PREDICTIVE REPORT</p>
          <h2>{mode === 'asylum' && selected ? `${selected} outlook` : t('scenario')}</h2>
          {mode !== 'asylum' || !selected ? (
            <div className="empty-state"><Icon name="chart" /><p>{t('hostPrompt')}</p></div>
          ) : forecast?.error ? (
            <div className="empty-state is-error"><p>Forecast unavailable: {forecast.error}</p></div>
          ) : !forecast ? (
            <div className="empty-state"><p>Running the model for {selected}…</p></div>
          ) : (
            <>
              <div className="forecast-metric"><span>{t('firstYear')} · {forecast.predictions[0]?.year}</span><b>{number.format(annual)}</b><small>{t('scenarioEstimate')}</small></div>
              <div className="report-stats">
                <div><span>{t('estimatedCost')}</span><b>{money.format(annual * cost)}</b></div>
                <div><span>{t('capacityUnits')}</span><b>{number.format(Math.ceil(annual / capacity))}</b></div>
                <div><span>{t('overallSurge')}</span><b>{forecast.surge_risk?.host_tier ?? t('notRated')}</b></div>
              </div>
              <h3>{t('forecastByYear')}</h3>
              <ul className="year-results">{forecast.predictions.map((item) => <li key={item.year}><span>{item.year}</span><b>{number.format(item.total)}</b></li>)}</ul>
              <h3>{t('largestOrigins')}</h3>
              <ul className="origin-results">{forecast.by_origin?.slice(0, 5).map((item) => <li key={item.origin}><span>{item.origin}</span><b>{number.format(item.total)}</b><small>{item.tier ?? t('notRated')}</small></li>)}</ul>
              <p className="model-caveat">{forecast.caveat}</p>
              <label className="field save-title">{t('namePrediction')}
                <input maxLength="120" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. South Sudan 2026 baseline" />
              </label>
              <button type="button" className="primary-button full-width" onClick={save}>{t('save')}</button>
              <Notice message={message} />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function OriginPrediction({ t, onAuthExpired }) {
  const save = async ({ origin, conflictIntensity, ipcPhase }) => {
    try {
      await saveOriginScenario({ origin, conflictIntensity, ipcPhase });
    } catch (reason) {
      if (reason.status === 401) onAuthExpired();
      throw reason;
    }
  };
  return (
    <section className="origin-prediction">
      <div className="origin-prediction__intro"><h2>{t('originScenario')}</h2><p>{t('originScenarioDescription')}</p></div>
      <OurDataMap enableWhatIf onSaveScenario={save} saveLabel={t('saveScenario')} savingLabel={t('saving')} savedLabel={t('scenarioSaved')} />
    </section>
  );
}

function Predictions({ t, onAuthExpired }) {
  const [options, setOptions] = useState(null);
  const [origin, setOrigin] = useState('');
  const [allDestinations, setAllDestinations] = useState(true);
  const [selectedDestinations, setSelectedDestinations] = useState([]);
  const [startYear, setStartYear] = useState(null);
  const [years, setYears] = useState(3);
  const [conflictIntensity, setConflictIntensity] = useState(5);
  const [report, setReport] = useState(null);
  const [projectionYear, setProjectionYear] = useState(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchPredictionOptions()
      .then((result) => {
        setOptions(result);
        setOrigin(result.origins[0] ?? '');
        setStartYear(result.first_future_year);
      })
      .catch((reason) => {
        setError(reason.message);
        if (reason.status === 401) onAuthExpired();
      });
  }, [onAuthExpired]);

  const lastYear = options?.max_forecast_year ?? startYear;
  const availableYears = startYear === null ? [] : Array.from({ length: Math.max(0, lastYear - startYear + 1) }, (_, index) => startYear + index);
  const maxHorizon = Math.min(5, Math.max(1, lastYear - (startYear ?? lastYear) + 1));
  const mapProjection = report?.annual.find((item) => item.year === projectionYear) ?? report?.annual[0] ?? null;
  const reportDestinations = report?.selected_destinations ?? (report?.destination ? [report.destination] : []);
  const reportDestinationLabel = report?.all_destinations || !report?.destination && reportDestinations.length === 0
    ? t('allDestinations')
    : reportDestinations.join(', ');
  const clearReport = () => {
    setReport(null);
    setProjectionYear(null);
    setMessage('');
    setSaved(false);
  };
  const updateInputs = (setter, value) => {
    setter(value);
    clearReport();
  };
  const run = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    setSaved(false);
    try {
      const result = await runUnifiedPrediction({
        origin,
        destinations: allDestinations ? null : selectedDestinations,
        startYear,
        years,
        conflictIntensity,
      });
      setReport(result);
      setProjectionYear(result.start_year);
    } catch (reason) {
      setError(reason.message);
      if (reason.status === 401) onAuthExpired();
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!report) return;
    setSaving(true);
    setMessage(t('saving'));
    try {
      await saveOriginScenario({
        origin,
        destinations: allDestinations ? null : selectedDestinations,
        startYear,
        years,
        conflictIntensity,
        title,
      });
      setMessage(t('scenarioSaved'));
      setSaved(true);
    } catch (reason) {
      setMessage(reason.message);
      if (reason.status === 401) onAuthExpired();
    } finally {
      setSaving(false);
    }
  };
  const selectOriginFromMap = useCallback((name) => {
    if (options?.origins.includes(name)) {
      setOrigin(name);
      clearReport();
    }
  }, [options]);

  return (
    <div className="dashboard-page prediction-page">
      <div className="page-heading">
        <div><p className="page-kicker">EARLIER · MODEL WORKSPACE</p><h1>{t('predictions')}</h1><p>{t('predictionsDescription')}</p></div>
      </div>
      <form className="dash-card unified-prediction-form" onSubmit={run}>
        <div className="card-title-row"><h2>{t('projectionInputs')}</h2></div>
        {!options ? <p className="muted">{t('loading')}</p> : (
          <>
            <div className="unified-prediction-fields">
              <div className="field">
                <div className="field-label-row"><label htmlFor="origin-country">{t('originInput')}</label><HelpTip text={t('originHelp')} /></div>
                <select id="origin-country" required value={origin} onChange={(event) => updateInputs(setOrigin, event.target.value)}>
                  {options.origins.map((country) => <option key={country} value={country}>{country}</option>)}
                </select>
              </div>
              <label className="field">{t('firstForecastYear')}
                <select value={startYear ?? ''} onChange={(event) => {
                  const nextYear = Number(event.target.value);
                  updateInputs(setStartYear, nextYear);
                  setYears((value) => Math.min(value, options.max_forecast_year - nextYear + 1));
                }}>
                  {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <label className="field">{t('forecastLength')}
                <select value={years} onChange={(event) => updateInputs(setYears, Number(event.target.value))}>
                  {Array.from({ length: maxHorizon }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
              </label>
              <fieldset className="destination-selector">
                <legend><span>{t('destinationInput')}</span><HelpTip text={t('hostCountryHelp')} /></legend>
                <label className="destination-option destination-option--all">
                  <input type="checkbox" checked={allDestinations} onChange={(event) => {
                    setAllDestinations(event.target.checked);
                    setSelectedDestinations([]);
                    clearReport();
                  }} />
                  <span>{t('allDestinations')}</span>
                </label>
                <div className="destination-checkboxes">
                  {options.destinations.map((country) => (
                    <label className="destination-option" key={country}>
                      <input type="checkbox" disabled={allDestinations} checked={selectedDestinations.includes(country)}
                        onChange={(event) => updateInputs(setSelectedDestinations, event.target.checked
                          ? [...selectedDestinations, country]
                          : selectedDestinations.filter((item) => item !== country))} />
                      <span>{country}</span>
                    </label>
                  ))}
                </div>
                <small>{t('destinationSelectionHelp')}</small>
              </fieldset>
            </div>
            <div className="field intensity-field">
              <div className="field-label-row"><label htmlFor="conflict-intensity">{t('conflictIntensity')} · {conflictIntensity}/10</label><HelpTip text={t('conflictIntensityHelp')} /></div>
              <input id="conflict-intensity" type="range" min="1" max="10" step="1" value={conflictIntensity} onChange={(event) => updateInputs(setConflictIntensity, Number(event.target.value))} />
            </div>
            <button type="submit" className="primary-button" disabled={busy || !origin || startYear === null || (!allDestinations && selectedDestinations.length === 0)}>{busy ? t('loading') : t('runProjection')}</button>
          </>
        )}
      </form>
      <Notice message={error} error />
      {!report && !error && <section className="empty-state"><Icon name="chart" /><p>{t('noForecast')}</p></section>}
      {report && (
        <>
        <section className="dash-card dashboard-flow-map">
          <div className="card-title-row"><h2>{t('projectionMapTitle')}</h2></div>
          <p className="muted">{t('mapProjectionHelp')}</p>
          <label className="map-projection-control">{t('mapForecastYear')}
            <select value={mapProjection?.year ?? ''} onChange={(event) => setProjectionYear(Number(event.target.value))}>
              {report.annual.map((item) => <option key={item.year} value={item.year}>{item.year}</option>)}
            </select>
          </label>
          <OurDataMap showTimeline={false} onSelectOrigin={selectOriginFromMap}
            projection={mapProjection} projectionOrigin={report.origin}
            projectionDestinations={report.all_destinations ? [] : reportDestinations} />
        </section>
        <section className="dash-card unified-prediction-report">
          <p className="page-kicker">{t('projectionResults')}</p>
          <h2>{report.origin} → {reportDestinationLabel}</h2>
          <div className="report-stats">
            <div><span>{t('firstForecastYear')}</span><b>{report.start_year}–{report.annual.at(-1).year}</b></div>
            <div><span>{t('conflictIntensity')}</span><b>{report.conflict_intensity}/10</b></div>
            <div><span>{t('projectedOriginTotal')} · {report.annual[0].year}</span><b>{number.format(report.annual[0].origin_total)}</b></div>
          </div>
          <h3>{t('originFlowsTitle')} {report.origin}</h3>
          <div className="table-scroll"><table><thead><tr><th>{t('hostCountry')}</th>{report.annual.map((year) => <th key={year.year}>{year.year}</th>)}</tr></thead>
            <tbody>{report.annual[0].destinations.map((host) => <tr key={host.country}><td>{host.country}</td>{report.annual.map((year) => {
              const value = year.destinations.find((item) => item.country === host.country)?.total ?? 0;
              return <td key={year.year}>{number.format(value)}</td>;
            })}</tr>)}</tbody>
          </table></div>
          {report.annual.some((year) => year.host_outlooks?.length || report.destination) && (
            <>
              <h3>{t('hostOutlookTitle')}</h3>
              <div className="table-scroll"><table><thead><tr><th>{t('year')}</th><th>{t('hostCountry')}</th><th>{t('hostedTotal')}</th><th>{t('selectedFlow')}</th><th>{t('largestOrigins')}</th></tr></thead>
                <tbody>{report.annual.flatMap((year) => {
                  const outlooks = year.host_outlooks ?? (report.destination ? [{
                    country: report.destination,
                    destination_total: year.destination_total,
                    selected_flow: year.selected_flow,
                    destination_origins: year.destination_origins ?? [],
                  }] : []);
                  return outlooks.map((host) => <tr key={`${year.year}-${host.country}`}>
                    <td>{year.year}</td><td>{host.country}</td><td>{number.format(host.destination_total)}</td><td>{number.format(host.selected_flow)}</td>
                    <td>{host.destination_origins.map((item) => `${item.country} (${number.format(item.total)})`).join(', ')}</td>
                  </tr>);
                })}</tbody>
              </table></div>
            </>
          )}
          <label className="field save-title">{t('namePrediction')}
            <input maxLength="120" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={`${report.origin} ${report.start_year}`} />
          </label>
          <button type="button" className="primary-button" onClick={save} disabled={saving || saved}>{saving ? t('saving') : t('save')}</button>
          <Notice message={message} />
        </section>
        </>
      )}
    </div>
  );
}

function SearchReport({ report, onBack, onDelete, t }) {
  if (report.kind === 'origin') {
    const model = report.report;
    if (model.annual) {
      const savedDestinations = model.selected_destinations ?? (model.destination ? [model.destination] : []);
      const savedDestinationLabel = model.all_destinations || (!model.destination && savedDestinations.length === 0)
        ? t('allDestinations')
        : savedDestinations.join(', ');
      return (
        <div className="report-detail">
          <div className="report-toolbar"><button type="button" className="secondary-button" onClick={onBack}>← {t('searches')}</button><button type="button" className="danger-button" onClick={onDelete}>{t('deletePrediction')}</button></div>
          <p className="page-kicker">{t('projectionResults')}</p>
          <h2>{report.title}</h2>
          <p className="muted">{model.origin} → {savedDestinationLabel} · {t('saved')} {new Date(report.created_at).toLocaleString()}</p>
          <div className="report-stats">
            <div><span>{t('firstForecastYear')}</span><b>{model.start_year}–{model.annual.at(-1).year}</b></div>
            <div><span>{t('conflictIntensity')}</span><b>{model.conflict_intensity}/10</b></div>
            <div><span>{t('projectedOriginTotal')} · {model.annual[0].year}</span><b>{number.format(model.annual[0].origin_total)}</b></div>
          </div>
          <h3>{t('originFlowsTitle')} {model.origin}</h3>
          <div className="table-scroll"><table><thead><tr><th>{t('hostCountry')}</th>{model.annual.map((year) => <th key={year.year}>{year.year}</th>)}</tr></thead>
            <tbody>{model.annual[0].destinations.map((host) => <tr key={host.country}><td>{host.country}</td>{model.annual.map((year) => {
              const value = year.destinations.find((item) => item.country === host.country)?.total ?? 0;
              return <td key={year.year}>{number.format(value)}</td>;
            })}</tr>)}</tbody>
          </table></div>
          {(model.all_destinations || savedDestinations.length > 0) && <><h3>{t('hostOutlookTitle')}</h3>
            <div className="table-scroll"><table><thead><tr><th>{t('year')}</th><th>{t('hostCountry')}</th><th>{t('hostedTotal')}</th><th>{t('selectedFlow')}</th><th>{t('largestOrigins')}</th></tr></thead>
              <tbody>{model.annual.flatMap((year) => {
                const outlooks = year.host_outlooks ?? (model.destination ? [{
                  country: model.destination,
                  destination_total: year.destination_total,
                  selected_flow: year.selected_flow,
                  destination_origins: year.destination_origins ?? [],
                }] : []);
                return outlooks.map((host) => <tr key={`${year.year}-${host.country}`}>
                  <td>{year.year}</td><td>{host.country}</td><td>{number.format(host.destination_total)}</td><td>{number.format(host.selected_flow)}</td>
                  <td>{host.destination_origins.map((item) => `${item.country} (${number.format(item.total)})`).join(', ')}</td>
                </tr>);
              })}</tbody>
            </table></div>
          </>}
        </div>
      );
    }
    return (
      <div className="report-detail">
        <div className="report-toolbar"><button type="button" className="secondary-button" onClick={onBack}>← {t('searches')}</button><button type="button" className="danger-button" onClick={onDelete}>{t('deletePrediction')}</button></div>
        <p className="page-kicker">{t('originScenario')}</p>
        <h2>{report.title}</h2>
        <p className="muted">{report.origin} · {t('saved')} {new Date(report.created_at).toLocaleString()}</p>
        <div className="report-stats">
          <div><span>{t('conflictScenario')}</span><b>{report.conflict_intensity}/10</b></div>
          <div><span>{t('firstYearTotal')} · {model.year}</span><b>{number.format(model.arrivals_mid)}</b></div>
          <div><span>{t('highestSurge')}</span><b>{model.surge_tier ?? t('notRated')}</b></div>
        </div>
        <p className="saved-assumptions">{t('ipcPhaseLabel')}: {report.ipc_phase}/5 · {t('actualData')}: {number.format(model.last_observed_total)}</p>
        <h3>{t('estimatedHosts')}</h3>
        <div className="table-scroll"><table><thead><tr><th>{t('hostCountry')}</th><th>{t('scenarioRefugees')}</th><th>{t('risk')}</th></tr></thead>
          <tbody>{model.host_split.map((item) => <tr key={item.asylum}><td>{item.asylum}</td><td>{number.format(item.mid)} ({number.format(item.low)}–{number.format(item.high)})</td><td>{item.tier ?? t('notRated')}</td></tr>)}</tbody></table></div>
        <p className="model-caveat">{t('forecastLimit')}</p>
      </div>
    );
  }
  return (
    <div className="report-detail">
      <div className="report-toolbar"><button type="button" className="secondary-button" onClick={onBack}>← {t('searches')}</button><button type="button" className="danger-button" onClick={onDelete}>{t('deletePrediction')}</button></div>
      <p className="page-kicker">{t('savedScenario')}</p>
      <h2>{report.title}</h2>
      <p className="muted">{report.host} · {t('saved')} {new Date(report.created_at).toLocaleString()} · {t('actualData')} {report.data_year}</p>
      <div className="report-stats">
        <div><span>{t('lastRecorded')}</span><b>{number.format(report.last_observed_total)}</b></div>
        <div><span>{t('conflictScenario')}</span><b>{report.conflict_type ? `${report.conflict_type} · ${report.conflict_level}/100` : t('asRecorded')}</b></div>
        <div><span>{t('highestSurge')}</span><b>{report.host_tier ?? t('notRated')}</b></div>
      </div>
      <p className="saved-assumptions"><b>{t('savedAssumptions')}:</b> {money.format(report.cost_per_person_usd)} / {t('costPerson')} · {number.format(report.people_per_unit)} / {t('capacityUnit')}.</p>
      <h3>{t('forecastByYear')}</h3>
      <div className="table-scroll"><table><thead><tr><th>{t('year')}</th><th>{t('scenarioRefugees')}</th><th>{t('estimatedCost')}</th><th>{t('capacityUnits')}</th></tr></thead>
        <tbody>{report.years.map((item) => <tr key={item.year}><td>{item.year}</td><td>{number.format(item.total)}</td><td>{money.format(item.cost_usd)}</td><td>{number.format(item.capacity_units)}</td></tr>)}</tbody></table></div>
      <h3>{t('wherePeople')}</h3>
      <div className="table-scroll"><table><thead><tr><th>{t('originCountry')}</th><th>{t('actualData')}</th><th>{t('forecastTotal')}</th><th>{t('risk')}</th></tr></thead>
        <tbody>{report.origins.map((item) => <tr key={item.origin}><td>{item.origin}</td><td>{number.format(item.last_observed)}</td><td>{number.format(item.total)}</td><td>{item.tier ?? 'Not rated'}</td></tr>)}</tbody></table></div>
      <p className="model-caveat">{t('forecastLimit')}</p>
    </div>
  );
}

function Searches({ t, onAuthExpired }) {
  const [searches, setSearches] = useState([]);
  const [report, setReport] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const load = useCallback(() => {
    setBusy(true);
    Promise.all([listSearches(), listOriginScenarios()])
      .then(([legacy, origin]) => setSearches([
        ...legacy.searches.map((item) => ({ ...item, kind: 'host' })),
        ...origin.scenarios.map((item) => ({
          ...item, host: item.origin, conflict_type: t('originScenario'),
          conflict_level: item.conflict_intensity, kind: 'origin',
        })),
      ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))))
      .catch((reason) => { setError(reason.message); if (reason.status === 401) onAuthExpired(); })
      .finally(() => setBusy(false));
  }, [onAuthExpired, t]);
  useEffect(load, [load]);
  const open = async (item) => {
    try {
      const loaded = item.kind === 'origin' ? await getOriginScenario(item.scenario_id) : await getSearch(item.search_id);
      setReport({ ...loaded, kind: item.kind });
      setError('');
    }
    catch (reason) { setError(reason.message); if (reason.status === 401) onAuthExpired(); }
  };
  const remove = async () => {
    if (!report || !window.confirm('Delete this saved prediction?')) return;
    try {
      if (report.kind === 'origin') await deleteOriginScenario(report.scenario_id);
      else await deleteSearch(report.search_id);
      setReport(null);
      load();
    }
    catch (reason) { setError(reason.message); }
  };
  const filtered = searches.filter((item) => `${item.title} ${item.host} ${item.destination ?? ''} ${item.selected_destinations?.join(' ') ?? ''} ${item.conflict_type ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="dashboard-page">
      <div className="page-heading"><div><p className="page-kicker">YOUR SAVED WORK</p><h1>{t('searches')}</h1><p>{t('searchesDescription')}</p></div>
        <input aria-label={t('searchReports')} className="toolbar-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchReports')} /></div>
      <Notice message={error} error />
      {report ? <section className="dash-card"><SearchReport report={report} onBack={() => setReport(null)} onDelete={remove} t={t} /></section> :
        <section className="dash-card searches-card">
          <div className="card-title-row"><h2>{t('savedPredictions')}</h2><span>{searches.length} {t('reports')}</span></div>
          {busy ? <p className="muted">{t('loading')}</p> : filtered.length === 0 ? <div className="empty-state"><Icon name="search" /><p>{searches.length ? t('noMatches') : t('noResults')}</p></div> :
            <div className="table-scroll"><table><thead><tr><th>{t('prediction')}</th><th>{t('destinationOrHost')}</th><th>{t('scenario')}</th><th>{t('saved')}</th><th>{t('firstYearTotal')}</th><th /></tr></thead>
              <tbody>{filtered.map((item) => {
                const destinationLabel = item.all_destinations
                  ? t('allDestinations')
                  : item.selected_destinations?.length
                    ? item.selected_destinations.join(', ')
                    : item.destination ?? t('allDestinations');
                return <tr key={`${item.kind}-${item.search_id ?? item.scenario_id}`}>
                  <td><button className="table-link" type="button" onClick={() => open(item)}>{item.title}</button></td>
                  <td>{item.kind === 'origin' ? destinationLabel : item.host}</td>
                  <td>{item.kind === 'origin' ? `${item.conflict_type} · ${item.conflict_level}/10` : item.conflict_type ? `${item.conflict_type} · ${item.conflict_level}/100` : t('asRecorded')}</td>
                  <td>{new Date(item.created_at).toLocaleDateString()}</td><td>{number.format(item.first_year_total)}</td>
                  <td><button className="secondary-button compact" type="button" onClick={() => open(item)}>{t('viewReport')}</button></td>
                </tr>;
              })}</tbody>
            </table></div>}
        </section>}
    </div>
  );
}

const DATA_GROUPS = [
  { title: 'Displacement & population', columns: [['year', 'year'], ['refugees', 'refugees'], ['asylum_seekers', 'asylumSeekers'], ['idp_total', 'idps']] },
  { title: 'Conflict & security', columns: [['year', 'year'], ['conflict_events', 'conflictEvents'], ['conflict_fatalities', 'fatalities']] },
  { title: 'Conflict by event type', columns: [
    ['year', 'year'], ['events_Battles', 'battlesEvents'], ['deaths_Battles', 'battlesFatalities'],
    ['events_Explosions_Remote_violence', 'explosionsEvents'], ['deaths_Explosions_Remote_violence', 'explosionsFatalities'],
    ['events_Protests', 'protestsEvents'], ['deaths_Protests', 'protestsFatalities'],
    ['events_Riots', 'riotsEvents'], ['deaths_Riots', 'riotsFatalities'],
    ['events_Strategic_developments', 'strategicEvents'], ['deaths_Strategic_developments', 'strategicFatalities'],
    ['events_Violence_against_civilians', 'violenceEvents'], ['deaths_Violence_against_civilians', 'violenceFatalities'],
  ] },
  { title: 'Climate & food insecurity', columns: [['year', 'year'], ['rainfall_mm', 'rainfall'], ['avg_temp_c', 'averageTemp'], ['people_phase3plus', 'ipcPhase']] },
];

function formatData(value) {
  if (value === null || value === undefined || value === '') return '—';
  return typeof value === 'number' ? number.format(value) : value;
}

function DataExplorer({ t }) {
  const [data, setData] = useState(null);
  const [country, setCountry] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetchDashboardData({ country, year: year || undefined })
      .then((result) => { if (active) setData(result); })
      .catch((reason) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [country, year]);
  const years = data?.years ?? [];
  return (
    <div className="dashboard-page">
      <div className="page-heading">      <div><p className="page-kicker">UNHCR · ACLED · CLIMATE · IPC / FEWS NET</p><h1>{t('data')}</h1><p>{t('countryDataDescription')}</p></div></div>
      <Notice message={error} error />
      <section className="dash-card data-filters">
        <label className="field">{t('country')}
          <select value={country} onChange={(event) => setCountry(event.target.value)}><option value="">{t('allCountries')}</option>{data?.countries.map((name) => <option key={name}>{name}</option>)}</select>
        </label>
        <label className="field">{t('year')}
          <select value={year} onChange={(event) => setYear(event.target.value)}><option value="">{t('allYears')}</option>{years.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <span className="muted">{data ? `${data.records.length} ${t('countryRecords')}` : t('loading')}</span>
      </section>
      {!data ? <p className="muted">{t('loading')}</p> : DATA_GROUPS.map((group) => (
        <section className="dash-card data-table-card" key={group.title}>
          <div className="card-title-row"><h2>{t(group.title)}</h2><span>{data.records.length} rows</span></div>
          <div className="table-scroll"><table><thead><tr><th>{t('country')}</th>{group.columns.map(([, label]) => <th key={label}>{t(label)}</th>)}</tr></thead>
            <tbody>{data.records.map((row) => <tr key={`${group.title}-${row.country}-${row.year}`}><td>{row.country}</td>{group.columns.map(([key]) => <td key={key}>{formatData(row[key])}</td>)}</tr>)}</tbody>
          </table></div>
          {group.title === 'Climate & food insecurity' && <p className="data-footnote">{t('dataFootnote')}</p>}
        </section>
      ))}
      {data && <section className="dash-card data-table-card">
        <div className="card-title-row"><h2>{t('pairFlows')}</h2><span>{data.flows.length} rows</span></div>
        {data.flows.length ? <div className="table-scroll"><table><thead><tr><th>{t('year')}</th><th>{t('origin')}</th><th>{t('host')}</th><th>{t('refugees')}</th><th>{t('asylumSeekers')}</th></tr></thead>
          <tbody>{data.flows.map((row) => <tr key={`${row.origin}-${row.asylum}-${row.year}`}><td>{row.year}</td><td>{row.origin}</td><td>{row.asylum}</td><td>{formatData(row.refugees)}</td><td>{formatData(row.asylum_seekers)}</td></tr>)}</tbody>
        </table></div> : <p className="data-footnote">{country || year ? t('noPairData') : t('filterPairPrompt')}</p>}
      </section>}
    </div>
  );
}

function Settings({ user, setUser, theme, setTheme, language, setLanguage, t, onAuthExpired, onLogout }) {
  const [name, setName] = useState(user.name);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileMessage('');
    try {
      const updated = await updateProfile(name);
      setUser(updated);
      setName(updated.name);
      setProfileMessage(t('profileUpdated'));
      setProfileError(false);
    } catch (reason) {
      setProfileMessage(reason.message);
      setProfileError(true);
      if (reason.status === 401) onAuthExpired();
    }
  };
  const savePassword = async (event) => {
    event.preventDefault();
    setPasswordMessage('');
    if (newPassword !== confirm) {
      setPasswordMessage(t('passwordsMismatch'));
      setPasswordError(true);
      return;
    }
    try {
      await updatePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirm('');
      setPasswordMessage(t('passwordUpdated'));
      setPasswordError(false);
    } catch (reason) {
      setPasswordMessage(reason.message);
      setPasswordError(true);
      if (reason.status === 401) onAuthExpired();
    }
  };
  return (
    <div className="dashboard-page">
      <div className="page-heading"><div><p className="page-kicker">ACCOUNT PREFERENCES</p><h1>{t('settings')}</h1><p>{t('settingsDescription')}</p></div></div>
      <div className="settings-grid">
        <form className="dash-card settings-card" onSubmit={saveProfile}>
          <h2>1) {t('profile')}</h2>
          <label className="field">{t('profileName')}<input required maxLength="80" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field">{t('emailAddress')}<input value={user.email} readOnly /></label>
          <button className="primary-button" type="submit">{t('saveChanges')}</button>
          <Notice message={profileMessage} error={profileError} />
        </form>
        <form className="dash-card settings-card" onSubmit={savePassword}>
          <h2>2) {t('security')}</h2>
          <label className="field">{t('currentPassword')}<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
          <label className="field">{t('newPassword')}<input type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
          <label className="field">{t('confirmPassword')}<input type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>
          <button className="primary-button" type="submit">{t('updatePassword')}</button>
          <Notice message={passwordMessage} error={passwordError} />
        </form>
        <section className="dash-card settings-card">
          <h2>3) {t('appearance')}</h2>
          <label className="field">{t('language')}<select value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">{t('english')}</option><option value="sw">{t('swahili')}</option></select></label>
          <div className="theme-choices" role="group" aria-label="Theme">
            <button type="button" className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}>{t('light')}</button>
            <button type="button" className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}>{t('dark')}</button>
          </div>
          <p className="muted">{t('savedDevice')}</p>
        </section>
        <section className="dash-card settings-card">
          <h2>4) {t('workspaceDetails')}</h2>
          <p><b>{t('accountType')}:</b> {user.role === 'admin' ? t('admin') : t('registeredUser')}</p>
          <p><b>{t('dataScope')}:</b> {t('dataScopeDescription')}</p>
          <p className="muted">{t('forecastLimit')}</p>
          <button type="button" className="mobile-logout-button" onClick={onLogout}><Icon name="logout" />{t('logout')}</button>
        </section>
      </div>
    </div>
  );
}

function AdminUsers({ t, onAuthExpired }) {
  const [result, setResult] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const load = useCallback(() => fetchAdminUsers().then(setResult).catch((reason) => {
    setError(reason.message);
    if (reason.status === 401 || reason.status === 403) onAuthExpired();
  }), [onAuthExpired]);
  useEffect(load, [load]);
  const filtered = (result?.users ?? []).filter((item) => `${item.full_name} ${item.email} ${item.role}`.toLowerCase().includes(query.toLowerCase()));
  const update = async (item, changes) => {
    setBusyId(item.user_id); setError('');
    try { await updateAdminUser(item.user_id, changes); await load(); }
    catch (reason) { setError(reason.message); }
    finally { setBusyId(null); }
  };
  return (
    <div className="dashboard-page">
      <div className="page-heading"><div><p className="page-kicker">{t('userManagementTitle')}</p><h1>{t('users')}</h1><p>{t('registeredAccounts')}</p></div>
        <input aria-label={t('searchUsers')} className="toolbar-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchUsers')} /></div>
      <Notice message={error} error />
      <div className="admin-stats">
        <div className="dash-card"><span>{t('totalUsers')}</span><b>{result?.total ?? '—'}</b></div>
        <div className="dash-card"><span>{t('activeUsers')}</span><b>{result?.active ?? '—'}</b></div>
        <div className="dash-card"><span>{t('adminAccounts')}</span><b>{result?.admins ?? '—'}</b></div>
      </div>
      <section className="dash-card searches-card">
        <div className="card-title-row"><h2>{t('registeredUsers')}</h2><span>{filtered.length} {t('accounts')}</span></div>
        {!result ? <p className="muted">{t('loading')}</p> : <div className="table-scroll"><table><thead><tr><th>{t('nameEmail')}</th><th>{t('role')}</th><th>{t('dateJoined')}</th><th>{t('status')}</th><th>{t('actions')}</th></tr></thead>
          <tbody>{filtered.map((item) => <tr key={item.user_id}>
            <td><b>{item.full_name}</b><small className="table-subtext">{item.email}</small></td>
            <td><select aria-label={`${t('role')} ${item.full_name}`} disabled={busyId === item.user_id} value={item.role} onChange={(event) => update(item, { role: event.target.value })}><option value="user">{t('userRole')}</option><option value="admin">{t('adminRole')}</option></select></td>
            <td>{new Date(item.created_at).toLocaleDateString()}</td>
            <td><span className={`account-status${item.is_active ? ' active' : ''}`}>{item.is_active ? t('active') : t('disabled')}</span></td>
            <td><button className={item.is_active ? 'secondary-button compact' : 'primary-button compact'} disabled={busyId === item.user_id} type="button" onClick={() => update(item, { is_active: !item.is_active })}>{item.is_active ? t('disable') : t('enable')}</button></td>
          </tr>)}</tbody>
        </table></div>}
      </section>
    </div>
  );
}

export default function Dashboard({ user: initialUser, onLogout }) {
  const [user, setUser] = useState(initialUser);
  const [active, setActive] = useState(initialUser.role === 'admin' ? 'users' : 'predictions');
  const [theme, setThemeState] = useState(() => localStorage.getItem('earlier_theme') ?? 'light');
  const [language, setLanguageState] = useState(() => localStorage.getItem('earlier_language') ?? 'en');
  const t = useCallback((key) => copy[language]?.[key] ?? copy.en[key] ?? key, [language]);
  const onAuthExpired = useCallback(() => onLogout(), [onLogout]);
  const setTheme = (value) => { setThemeState(value); localStorage.setItem('earlier_theme', value); };
  const setLanguage = (value) => { setLanguageState(value); localStorage.setItem('earlier_language', value); };

  const items = [...(user.role === 'admin' ? [{ id: 'users', icon: 'users' }] : []), ...navItems, { id: 'settings', icon: 'settings' }];
  const title = active === 'users' ? t('users') : active === 'searches' ? t('searches') : active === 'data' ? t('data') : active === 'settings' ? t('settings') : t('predictions');

  useEffect(() => {
    document.title = `EARLIER · ${title}`;
    return () => { document.title = 'EARLIER: Anticipate displacement. Act earlier.'; };
  }, [title]);

  return (
    <div className={`dashboard-shell${theme === 'dark' ? ' dashboard-shell--dark' : ''}`}>
      <aside className="dashboard-sidebar">
        <a href="/" className="dashboard-brand" aria-label="EARLIER home">
          <span className="dashboard-logo-mark"><svg viewBox="0 0 42 42" aria-hidden="true"><path d="M21 3.5 34.5 11v15.5L21 34 7.5 26.5V11L21 3.5Z" /><path d="M21 3.5v15.7m13.5-8.2L21 19.2 7.5 11m0 15.5 13.5-7.3 13.5 7.3M21 19.2V34" /><path d="m29 34 8-1-3 7" /></svg></span>
          <b>EARLIER</b>
        </a>
        <div className="sidebar-user"><span className="user-avatar">{user.name?.trim()?.[0]?.toUpperCase() ?? 'U'}</span><div><small>{t('welcome')}</small><strong>{user.name?.split(' ')[0]}!</strong></div>{user.role === 'admin' && <span className="admin-badge">Admin</span>}</div>
        <nav className="dashboard-nav" aria-label="Dashboard">
          {items.map((item) => <button key={item.id} type="button" className={active === item.id ? 'active' : ''} onClick={() => setActive(item.id)}><Icon name={item.icon} /><span>{t(item.id)}</span></button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-preferences">
            <label><Icon name="language" /><span>{t('language')}</span><select aria-label={t('language')} value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">EN</option><option value="sw">SW</option></select></label>
            <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name="moon" /><span>{theme === 'dark' ? t('light') : t('dark')}</span><span className={`theme-switch${theme === 'dark' ? ' on' : ''}`} /></button>
          </div>
          <button className="logout-button" type="button" onClick={onLogout}><Icon name="logout" /><span>{t('logout')}</span></button>
        </div>
      </aside>
      <div className="dashboard-main">
        <header className="dashboard-topbar"><div><p className="topbar-greeting">{t('greeting')}</p><h1>{title}</h1></div><div className="topbar-actions"><span className="topbar-user">{user.name}</span><span className="user-avatar small">{user.name?.trim()?.[0]?.toUpperCase() ?? 'U'}</span></div></header>
        {active === 'predictions' && <Predictions t={t} onAuthExpired={onAuthExpired} />}
        {active === 'searches' && <Searches t={t} onAuthExpired={onAuthExpired} />}
        {active === 'data' && <DataExplorer t={t} />}
        {active === 'settings' && <Settings user={user} setUser={setUser} theme={theme} setTheme={setTheme} language={language} setLanguage={setLanguage} t={t} onAuthExpired={onAuthExpired} onLogout={onLogout} />}
        {active === 'users' && user.role === 'admin' && <AdminUsers t={t} onAuthExpired={onAuthExpired} />}
        <footer className="dashboard-footer"><span>EARLIER · DISPLACEMENT FORECASTING</span><span>Model outputs are scenarios, not observed counts.</span></footer>
      </div>
    </div>
  );
}
