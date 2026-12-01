import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CountryFlag } from '../features/countries/country-flag';
import { loadCountryCatalog } from '../features/countries/country-catalog';
import type { CountryCatalogEntry, CountryCatalogSource } from '../features/countries/country-catalog';
import { CountryDossier } from '../features/countries/country-dossier';
import type { CountrySection } from '../features/countries/country-dossier';
import { countryChoices, fallbackGeography, filterCountries, geographicName, readMapCountries } from '../features/countries/country-navigation';
import type { CountryFilter } from '../features/countries/country-navigation';
import { useNativeWorld } from '../core/native/use-native-world';
import { balanceLabels, defaultMapLayerLabel, profiles } from '../features/countries/country-presentation';
import { MapPresentationMenu } from '../features/map/presentation/map-presentation-menu';
import { mapVisualModeLabels } from '../features/map/presentation/map-visual-types';
import type { MapVisualMode, MapVisualSnapshot } from '../features/map/presentation/map-visual-types';
import { AmbientControls } from '../audio/ambient-controls';
import { useMapAmbience } from '../audio/use-map-ambience';
import { readMapPreferences, writeMapPreferences } from '../features/map/presentation/map-preferences';
import { loadCountryReference } from '../features/countries/country-reference';
import type { CountryReferenceCatalog } from '../features/countries/country-reference';
import { regionalIncomeLayer, regionalIncomeLabel, regionalIncomeClasses } from '../features/countries/regional-indicators';
import { balanceMapClasses } from '../features/map/materials/map-balance-style';
import { CabinetPanel } from '../features/cabinet/cabinet-panel';
import { MusicControls } from '../audio/music-controls';
import { loadLeadershipReference } from '../features/countries/leadership-reference';
import type { LeadershipReferenceCatalog } from '../features/countries/leadership-reference';

const MapView = lazy(() => import('../features/map/map-view').then((module) => ({ default: module.MapView })));
function Brand() {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return <div className={`brand ${loaded ? 'brand-art-loaded' : ''}`}>
    {!failed && <img className="brand-art" src={`${import.meta.env.BASE_URL}branding/atlas-logo-v1.png`} alt="" aria-hidden="true"
      onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />}
    <h1 className={loaded ? 'sr-only' : ''}>ATLAS <span>OF</span> INFLUENCE</h1>
  </div>;
}

function Icon({ name }: { name: 'save' | 'load' | 'next' | 'layers' | 'nations' }) {
  const paths = {
    save: <><path d="M4 3h12l3 3v14H4Z" /><path d="M7 3v6h9V3M7 20v-7h9v7" /></>,
    load: <><path d="M3 7h7l2 3h9l-3 10H3Z" /><path d="M3 7V4h7l2 3h7v3" /></>,
    next: <><path d="m8 5 10 7-10 7Z" /><path d="M21 5v14" /></>,
    layers: <><path d="m3 7 9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4" /></>,
    nations: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18M5 6h14M5 18h14" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function Notice({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return <div className="notice" role="status"><span>{message}</span><button aria-label="Fechar mensagem" onClick={() => setVisible(false)}>×</button></div>;
}

export function App() {
  const { snapshot, status, busy, notice, execute } = useNativeWorld();
  const [selected, setSelected] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [section, setSection] = useState<CountrySection>('overview');
  const [balanceLayer, setBalanceLayer] = useState<number | null>(null);
  const [nationsOpen, setNationsOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [initialMapPreferences] = useState(readMapPreferences);
  const [visualMode, setVisualMode] = useState<MapVisualMode>(initialMapPreferences.mode);
  const [visualCycleEnabled, setVisualCycleEnabled] = useState(initialMapPreferences.cycleEnabled);
  const [visualCyclePaused, setVisualCyclePaused] = useState(false);
  const [visualSnapshot, setVisualSnapshot] = useState<MapVisualSnapshot | null>(null);
  const { engine: ambientEngine, receiveMix } = useMapAmbience();
  const [geographies, setGeographies] = useState<CountryCatalogEntry[]>([]);
  const [catalogSources, setCatalogSources] = useState<CountryCatalogSource[]>([]);
  const [factualCatalog, setFactualCatalog] = useState<CountryReferenceCatalog | null>(null);
  const [leadershipCatalog, setLeadershipCatalog] = useState<LeadershipReferenceCatalog | null>(null);
  const [geographyStatus, setGeographyStatus] = useState<'loading' | 'ready' | 'fallback' | 'error'>('loading');
  const [nationSearch, setNationSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<CountryFilter>('all');
  const nationsMenu = useRef<HTMLDivElement>(null);
  const layersMenu = useRef<HTMLDivElement>(null);
  const sessionMenu = useRef<HTMLDivElement>(null);
  const sessionTrigger = useRef<HTMLButtonElement>(null);
  const nationsTrigger = useRef<HTMLButtonElement>(null);
  const layersTrigger = useRef<HTMLButtonElement>(null);
  const dockIdentity = useRef<HTMLButtonElement>(null);
  const country = snapshot.countries.find((item) => item.code === selected);
  const connected = status === 'native';
  const enabled = connected && !busy;
  const decision = snapshot.decisions.find((item) => item.countryCode === selected);
  const simulatedByCode = useMemo(() => new Map(snapshot.countries.map((item) => [item.code, item])), [snapshot.countries]);
  const simulatedCodes = useMemo(() => new Set(simulatedByCode.keys()), [simulatedByCode]);
  const geographicCountries = useMemo(() => countryChoices(geographies, snapshot.countries), [geographies, snapshot.countries]);
  const filteredCountries = useMemo(() => filterCountries(geographicCountries, nationSearch, countryFilter, simulatedCodes),
    [geographicCountries, nationSearch, countryFilter, simulatedCodes]);
  const selectedGeography = selected ? geographicCountries.find((item) => item.code === selected) ?? fallbackGeography(selected) : undefined;

  useEffect(() => { writeMapPreferences({ mode: visualMode, cycleEnabled: visualCycleEnabled }); }, [visualMode, visualCycleEnabled]);
  useEffect(() => {
    const abort = new AbortController();
    void loadCountryReference(abort.signal).then((catalog) => {
      if (!abort.signal.aborted) setFactualCatalog(catalog);
    }).catch(() => { /* A failed reference dataset never blocks map exploration. */ });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    void loadLeadershipReference(abort.signal).then((catalog) => {
      if (!abort.signal.aborted) setLeadershipCatalog(catalog);
    }).catch(() => { /* Leadership references can be unavailable independently. */ });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    // Local facts may fail independently from map exploration and the native scenario.
    void loadCountryCatalog(abort.signal).then((catalog) => {
      if (!abort.signal.aborted) { setGeographies(catalog.countries); setCatalogSources(catalog.sources); setGeographyStatus('ready'); }
    }).catch(async () => {
      if (abort.signal.aborted) return;
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}maps/world.json`, { signal: abort.signal });
        if (!response.ok) throw new Error('Catálogo geográfico indisponível.');
        const countries = readMapCountries(await response.json());
        if (!abort.signal.aborted) { setGeographies(countries); setGeographyStatus('fallback'); }
      } catch { if (!abort.signal.aborted) setGeographyStatus('error'); }
    });
    return () => abort.abort();
  }, []);

  const selectCountry = useCallback((code: string) => {
    setSelected(code); setSection('overview'); setPanelOpen(true);
    setNationsOpen(false); setLayersOpen(false); setSessionOpen(false); setNationSearch('');
  }, []);

  const closePanel = useCallback(() => {
    setPanelOpen(false);
    dockIdentity.current?.focus({ preventScroll: true });
  }, []);

  const clearSelection = useCallback(() => {
    setSelected(null); setPanelOpen(false);
    nationsTrigger.current?.focus({ preventScroll: true });
  }, []);

  const selectLayer = useCallback((layer: number | null) => {
    setBalanceLayer(layer);
    if (layer === regionalIncomeLayer) {
      setSelected('BRA'); setPanelOpen(false); setNationsOpen(false); setSessionOpen(false);
      window.dispatchEvent(new CustomEvent('atlas:focus-location', { detail: { countryCode: 'BRA', longitude: -52, latitude: -14, zoom: 4 } }));
    }
  }, []);

  const exploreCoast = useCallback((city: 'santos' | 'sao-paulo' | 'brasilia' | 'recife') => {
    setSelected('BRA'); setPanelOpen(false); setNationsOpen(false); setLayersOpen(false); setBalanceLayer(null);
    const locations = {
      santos: [-46.328496, -23.961836], 'sao-paulo': [-46.626966, -23.556734],
      brasilia: [-47.917998, -15.781394], recife: [-34.908766, -8.060532],
    } as const;
    const [longitude, latitude] = locations[city];
    window.dispatchEvent(new CustomEvent('atlas:focus-location', { detail: { countryCode: 'BRA', longitude, latitude, zoom: 192 } }));
    dockIdentity.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.preventDefault();
      if (sessionOpen) { setSessionOpen(false); sessionTrigger.current?.focus({ preventScroll: true }); return; }
      if (nationsOpen) { setNationsOpen(false); nationsTrigger.current?.focus({ preventScroll: true }); return; }
      if (layersOpen) { setLayersOpen(false); layersTrigger.current?.focus({ preventScroll: true }); return; }
      if (panelOpen) closePanel();
      else clearSelection();
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!nationsMenu.current?.contains(event.target)) setNationsOpen(false);
      if (!layersMenu.current?.contains(event.target)) setLayersOpen(false);
      if (!sessionMenu.current?.contains(event.target)) setSessionOpen(false);
    };
    window.addEventListener('keydown', escape); window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', escape); window.removeEventListener('pointerdown', outside); };
  }, [panelOpen, nationsOpen, layersOpen, sessionOpen, clearSelection, closePanel]);

  return <main className={`app-shell ${selected ? 'has-selection' : ''} ${selected && panelOpen ? 'has-dossier' : ''}`}>
    <section className="world-map" aria-label="Mapa estratégico mundial">
      <Suspense fallback={<div className="map-view"><div className="map-message">Preparando o mapa…</div></div>}>
        <MapView countries={snapshot.countries} selected={selected ?? ''} balanceLayer={balanceLayer} onSelect={selectCountry}
          visualMode={visualMode} visualCyclePaused={visualCyclePaused} visualCycleEnabled={visualCycleEnabled} onVisualSnapshot={setVisualSnapshot} onAmbientMix={receiveMix} />
      </Suspense>
    </section>

    <header className="game-toolbar">
      <Brand />
      <div className="nations-menu" ref={nationsMenu}>
        <button ref={nationsTrigger} className={`toolbar-button nations-button ${nationsOpen ? 'active' : ''}`} aria-label="Explorar países e territórios" aria-expanded={nationsOpen} aria-controls="nations-popover"
          onClick={() => { setNationsOpen(!nationsOpen); setLayersOpen(false); setSessionOpen(false); setNationSearch(''); }}>
          <Icon name="nations" /><span>Nações</span><span className="chevron">⌄</span>
        </button>
        {nationsOpen && <div className="popover nations-popover" id="nations-popover">
          <div className="nations-heading"><span className="eyebrow">EXPLORAR O MUNDO</span><span>{geographicCountries.length} áreas</span></div>
          <label className="nation-search"><span className="sr-only">Buscar país, território ou código</span>
            <input type="search" placeholder="País, capital ou código…" value={nationSearch} onChange={(event) => setNationSearch(event.target.value)} autoFocus />
          </label>
          <div className="country-filters" aria-label="Filtrar países">
            <button aria-pressed={countryFilter === 'all'} onClick={() => setCountryFilter('all')}>Todos</button>
            <button aria-pressed={countryFilter === 'scenario'} onClick={() => setCountryFilter('scenario')}>Cenário jogável <span>{snapshot.countries.length}</span></button>
          </div>
          <div className="nations-list">{filteredCountries.map((item) => {
            const simulatedCountry = simulatedByCode.get(item.code);
            return <button key={item.code} className={item.code === selected ? 'active' : ''} onClick={() => selectCountry(item.code)}>
              <CountryFlag code={item.code} country={item} decorative className="nation-flag" />
              <span className="nation-text"><strong>{geographicName(item)}</strong><small>{simulatedCountry ? profiles[simulatedCountry.profile] : item.region ?? 'País ou território'}</small></span>
              <span className="country-menu-code">{item.code}{simulatedCountry && <i title="Simulação disponível" />}</span>
            </button>;
          })}{filteredCountries.length === 0 && <p className="nations-empty">Nenhum país ou território encontrado.</p>}</div>
          <p className="nations-catalog-status" role="status">{geographyStatus === 'ready' ? 'Bandeiras e referências locais · quatro países com simulação.'
            : geographyStatus === 'loading' ? 'Carregando países e bandeiras…' : 'Referências indisponíveis. A exploração do mapa continua disponível.'}</p>
        </div>}
      </div>
      <div className="session-menu" ref={sessionMenu}>
        <button ref={sessionTrigger} className={`toolbar-button ${sessionOpen ? 'active' : ''}`} aria-expanded={sessionOpen} aria-controls="session-popover"
          onClick={() => { setSessionOpen(!sessionOpen); setNationsOpen(false); setLayersOpen(false); }}>Partida <span className="chevron">⌄</span></button>
        {sessionOpen && <div className="popover session-popover" id="session-popover">
          <span className="eyebrow">SUA CAMPANHA</span>
          <button disabled={!enabled} onClick={() => { setSessionOpen(false); sessionTrigger.current?.focus({ preventScroll: true }); void execute('save'); }}><Icon name="save" />Salvar partida</button>
          <button disabled={!enabled} onClick={() => { setSessionOpen(false); sessionTrigger.current?.focus({ preventScroll: true }); void execute('load'); }}><Icon name="load" />Carregar partida</button>
          <p>Campanha experimental · quatro governos simulados. Referências reais têm fonte e ano no painel do país.</p>
        </div>}
      </div>
    </header>
    <div className="campaign-controls" aria-label="Tempo da campanha">
      <div className="time-control"><span className={`status-light ${connected ? '' : 'muted'}`} title={connected ? 'Simulação local conectada' : 'Simulação desconectada'} />
        <span>Mês <strong>{snapshot.month.padStart(3, '0')}</strong></span>
      </div>
      <div className="toolbar-actions">
        <button className="advance-button" disabled={!enabled} onClick={() => void execute('advance_month')} title="Avançar um mês com decisões da IA para todos os países"><span>{busy ? 'Processando…' : 'Avançar mês'}</span><Icon name="next" /></button>
      </div>
    </div>

    {panelOpen && selectedGeography && <CountryDossier geography={selectedGeography} sources={catalogSources} country={country} decision={decision} section={section}
      connected={connected} busy={busy} onClose={closePanel} onExplore={exploreCoast} activeLayer={balanceLayer} onLayer={selectLayer}
      factualReference={factualCatalog?.byCode.get(selectedGeography.code)} onSection={setSection}
      leadershipReference={leadershipCatalog?.byCode.get(selectedGeography.code)}
      cabinetContent={<CabinetPanel country={country} month={snapshot.month} connected={connected} busy={busy}
        onCommand={(command) => { void execute(command); }} />}
      onApplyPolicy={(policy) => { if (country) void execute({ command: 'apply_policy', countryCode: country.code, policy, expectedMonth: snapshot.month }); }} />}

    {selectedGeography && <div className="country-dock" aria-label="País selecionado">
      <button ref={dockIdentity} className="dock-identity" onClick={() => { setSection('overview'); setPanelOpen(true); }} aria-label={`Abrir visão geral de ${geographicName(selectedGeography)}`}>
        <CountryFlag code={selectedGeography.code} country={selectedGeography} decorative className="dock-flag" />
        <span><strong>{geographicName(selectedGeography)}</strong><small>{country ? profiles[country.profile] : 'Exploração geográfica'}</small></span>
      </button>
      {country && <button className="dock-government" onClick={() => { setSection('development'); setPanelOpen(true); }} title="Investimentos e políticas do país">Governo <span aria-hidden="true">↗</span></button>}
      <button className="dock-clear" aria-label="Limpar seleção do país" title="Limpar seleção" onClick={clearSelection}>×</button>
    </div>}

    <div className="layers-control" ref={layersMenu}>
      <button ref={layersTrigger} className={`layers-button ${layersOpen ? 'active' : ''}`} aria-label="Escolher camada do mapa" title={defaultMapLayerLabel} aria-expanded={layersOpen} aria-controls="layers-popover" onClick={() => { setLayersOpen(!layersOpen); setNationsOpen(false); setSessionOpen(false); }}><Icon name="layers" /><span>{balanceLayer === null ? mapVisualModeLabels[visualMode] : balanceLayer === regionalIncomeLayer ? regionalIncomeLabel : balanceLabels[balanceLayer]}</span><span className="chevron">⌃</span></button>
      {layersOpen && <div className="popover layers-popover" id="layers-popover">
        <MapPresentationMenu mode={visualMode} paused={visualCyclePaused} cycleEnabled={visualCycleEnabled} snapshot={visualSnapshot} balanceLayer={balanceLayer}
          onMode={setVisualMode} onPaused={setVisualCyclePaused} onCycleEnabled={setVisualCycleEnabled} onLayer={selectLayer}
          audioControls={<><AmbientControls engine={ambientEngine} /><MusicControls engine={ambientEngine} /></>} />
      </div>}
      {balanceLayer !== null && !layersOpen && <div className="layer-legend" aria-label={balanceLayer === regionalIncomeLayer ? 'Renda domiciliar por pessoa por mês, Brasil, IBGE 2025, faixas editoriais' : `${balanceLabels[balanceLayer]}: índice sintético de 0 a 100`}>
        <span className="legend-title">{balanceLayer === regionalIncomeLayer ? 'R$/pessoa/mês · 2025' : 'Índice sintético · 0–100'}</span>
        <div className="legend-classes">{(balanceLayer === regionalIncomeLayer ? regionalIncomeClasses : balanceMapClasses(balanceLayer)).map((entry) => <span key={entry.color} title={entry.label}><i style={{ background: `#${entry.color.toString(16).padStart(6, '0')}` }} />{entry.rangeLabel.replaceAll('R$ ', '')}</span>)}</div>
        <span className="legend-no-data">Sem dados</span><button aria-label="Restaurar terreno e fronteiras" onClick={() => setBalanceLayer(null)}>×</button>
      </div>}
    </div>

    {!connected && <div className="preview-status" role="status">{status === 'connecting' ? 'Conectando à simulação…' : status === 'error' ? 'Simulação indisponível' : 'Prévia visual · abra o jogo para tomar decisões'}</div>}
    {notice && <Notice key={notice} message={notice} />}
  </main>;
}
