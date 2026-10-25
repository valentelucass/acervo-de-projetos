import { useEffect, useRef, useState } from 'react';
// Official Pixi CSP fallback: avoids generated Function/eval shader code.
import 'pixi.js/unsafe-eval';
import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Country } from '../../core/native/bridge';
import { countryDisplayName } from '../countries/country-presentation';
import { balanceMapColor } from './materials/map-balance-style';
import { nationalMapColor } from './materials/national-map-colors';
import { getMapVisualPreset } from './presentation/map-visual-presets';
import type { MapVisualFrame, MapVisualMode, MapVisualSnapshot } from './presentation/map-visual-types';
import { illuminationForVisualFrame } from './presentation/visual-cycle';
import { MapVisualClock } from './presentation/map-visual-clock';
import { DayNightLayer } from './lighting/day-night-layer';
import { CityNightLayer } from './lighting/city-night-layer';
import { RegionalLightLayer } from './lighting/regional-light-layer';
import { StreetNightLayer } from './lighting/street-night-layer';
import { readRegionalNightLightGrid } from './lighting/regional-night-light-source';
import { selectedCountryBorderStyle, countryBorderStyle } from './rendering/selected-country-border';
import { simplifySelectedBorderRing } from './rendering/selected-border-paths';
import { loadRegionalIndicators, regionIncome, regionalIncomeColor, formatRegionalIncome } from '../countries/regional-indicators';
import type { RegionalIncomeCatalog } from '../countries/regional-indicators';
import { MapMaterialFilter } from './materials/map-material-filter';
import { NationalThemeFilter } from './materials/national-theme-filter';
import { createPreparedAmbientSampler } from '../../audio/geography-adapter';
import type { AmbientMix } from '../../audio/environment';
import { CoastalSampleLayer } from './urban/coastal-sample-layer';
import { PixelWorldLayer } from './rendering/pixel-world-layer';
import { UrbanGroundLayer } from './urban/urban-ground-layer';
import { maximumWorldZoom, readWorldFocus } from './geography/pixel-world-geometry';
import { constrainedWorldPosition, worldCoverScale, worldExtent as initialExtent } from './rendering/map-camera';
import { approachOpacity, scaleFade } from './rendering/world-scale-transition';
import { isWaterPrepared, preparePhysicalGeography, preparePhysicalRivers, readPhysicalRivers } from './geography/physical-geography';
import type { PreparedPhysicalGeography, PreparedRiverLine } from './geography/physical-geography';
import type { CityPlacement, WorldFocus } from './geography/pixel-world-geometry';
import { geographicBounds, intersects, pickCountry, prepareMap, project, readMap,
  readPlaces, readRegionIndex, readTerrainManifest, visibleTerrainTiles } from './geography/map-geometry';
import type { Bounds, Coordinate, MapData, MapProperties, PreparedFeature, PreparedMap,
  RegionIndex, TerrainManifest, TerrainTile } from './geography/map-geometry';

interface Props {
  countries: Country[];
  selected: string;
  balanceLayer: number | null;
  onSelect(code: string): void;
  visualMode?: MapVisualMode;
  visualCyclePaused?: boolean;
  visualCycleEnabled?: boolean;
  onVisualSnapshot?: (snapshot: MapVisualSnapshot) => void;
  onAmbientMix?: (mix: AmbientMix) => void;
}
interface CameraControls { zoomBy(factor: number): void; reset(): void }
interface DrawnCountry { prepared: PreparedFeature; fill: Graphics; border: Graphics; underlay: Graphics; borderKey: string }
interface CountryLayer { container: Container; borders: Container; map: PreparedMap; drawn: DrawnCountry[] }
interface RegionalLayer {
  map: PreparedMap;
  container: Container;
  fills: Container;
  drawn: { prepared: PreparedFeature; graphics: Graphics; fill: Graphics }[];
  labels: Label[];
  touched: number;
}
interface ImageResource { texture: Texture; bitmap: ImageBitmap }
interface TileRecord {
  meta: TerrainTile;
  controller: AbortController;
  loading: boolean;
  touched: number;
  resource?: ImageResource;
  sprite?: Sprite;
  opacity: number;
}
interface Label {
  id: string;
  code: string;
  name: string;
  point: Coordinate;
  kind: 'country' | 'region' | 'city';
  rank: number;
  minimum: number;
  area: number;
  capital: boolean;
}
interface CachedLabel { text: Text; plate: Graphics; mode: MapVisualMode; marker?: Graphics; touched: number }
interface LabelHit { bounds: Bounds; country: PreparedFeature }

const maxCachedLabels = 64;
const maxVisibleLabels = 20;

function featureLabel(prepared: PreparedFeature, kind: 'country' | 'region'): Label {
  const properties = prepared.feature.properties;
  return { id: `${kind}:${properties.id ?? properties.code}`, code: properties.countryCode ?? properties.code,
    name: kind === 'country' ? countryDisplayName(properties.code, properties.name, properties.namePt)
      : properties.namePt ?? properties.name, point: prepared.anchor, kind,
    rank: (properties.labelRank ?? 5) + (properties.minZoom ?? 0) / 10,
    minimum: kind === 'region' ? 5 : prepared.area < .2 ? 6 : prepared.area < 2 ? 4.5 : 3,
    area: prepared.area, capital: false };
}
function countryTitle(name: string): string {
  const title = name.toLocaleUpperCase('pt-BR');
  if (title.length <= 19) return title;
  const space = title.indexOf(' ', Math.floor(title.length / 2) - 3);
  return space > 0 ? `${title.slice(0, space)}\n${title.slice(space + 1)}` : title;
}
function propertiesPriority(properties: MapProperties): number {
  return (properties.labelRank ?? 8) + (properties.minZoom ?? 0) / 10;
}

export function MapView({ countries, selected, balanceLayer, onSelect, visualMode = 'atlas-vivo',
  visualCyclePaused = false, visualCycleEnabled = true, onVisualSnapshot, onAmbientMix }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<CameraControls | null>(null);
  const repaint = useRef<(() => void) | null>(null);
  const current = useRef({ countries, selected, balanceLayer, onSelect, visualMode, visualCyclePaused, visualCycleEnabled, onVisualSnapshot, onAmbientMix });
  const [hovered, setHovered] = useState('');
  const [error, setError] = useState('');
  const [detailNotice, setDetailNotice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    current.current = { countries, selected, balanceLayer, onSelect, visualMode, visualCyclePaused, visualCycleEnabled, onVisualSnapshot, onAmbientMix };
    repaint.current?.();
  }, [countries, selected, balanceLayer, onSelect, visualMode, visualCyclePaused, visualCycleEnabled, onVisualSnapshot, onAmbientMix]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const application = new Application();
    const abort = new AbortController();
    const world = new Container();
    const surface = new Container();
    const material = new MapMaterialFilter();
    const themeInk = new NationalThemeFilter();
    surface.filters = [material.filter];
    const dayNight = new DayNightLayer();
    const cityNight = new CityNightLayer();
    const regionalLights = new RegionalLightLayer();
    const streetLights = new StreetNightLayer();
    const analyticalLayer = new Container(); analyticalLayer.eventMode = 'none';
    const regionalFills = new Container(); regionalFills.eventMode = 'none'; analyticalLayer.addChild(regionalFills);
    const selectedBoundary = new Container(); selectedBoundary.eventMode = 'none';
    const selectedInk = new Graphics();
    selectedBoundary.addChild(selectedInk);
    let incomeCatalog: RegionalIncomeCatalog | undefined;
    let incomeStarted = false;
    const visualClock = new MapVisualClock();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tilesLayer = new Container();
    const regionLayer = new Container();
    const riverLayer = new Graphics(); riverLayer.eventMode = 'none';
    const markerLayer = new Container();
    const labelLayer = new Container();
    const coastal = new CoastalSampleLayer(() => invalidate(true));
    const sceneReplacement = (city: CityPlacement) => coastal.cityReplacementOpacity(city);
    const urbanGround = new UrbanGroundLayer(() => invalidate(true));
    const pixelWorld = new PixelWorldLayer((changed = false) => invalidate(changed), (textures) => {
      coastal.setTextures(textures); urbanGround.setTextures(textures); invalidate(true);
    }, (delta) => { if (coastal.animated) coastal.animate(delta); });
    const tileRecords = new Map<string, TileRecord>();
    const failedTiles = new Set<string>();
    const labelCache = new Map<string, CachedLabel>();
    const countryMarkers = new Map<string, Graphics>();
    const regionalCache = new Map<string, RegionalLayer>();
    const regionalPending = new Map<string, AbortController>();
    let labels: Label[] = [];
    let labelHits: LabelHit[] = [];
    let markerHits: { point: Coordinate; country: PreparedFeature }[] = [];
    let coarse: CountryLayer | undefined;
    let detailed: CountryLayer | undefined;
    let activeLayer: CountryLayer | undefined;
    let terrain: TerrainManifest | undefined;
    let physicalWater: PreparedMap | undefined;
    let physical: PreparedPhysicalGeography | undefined;
    let physicalVersion = 0;
    const ambient = createPreparedAmbientSampler({ getPhysical: () => physical, isVegetated: (point) => urbanGround.vegetationAt(point) });
    let ambientBiomeRevision = -1;
    let previousAmbient = -Infinity;
    let previousSnapshot = -Infinity;
    let forceSnapshot = true;
    let previousRequestedPause = current.current.visualCyclePaused;
    let previousCycleEnabled = current.current.visualCycleEnabled;
    let physicalStarted = false;
    let riversStarted = false;
    let riverLines: PreparedRiverLine[] = [];
    let riverKey = '';
    const isPhysicalWater = (point: Coordinate) => physical ? isWaterPrepared(physical, point) : false;
    let regionIndex: RegionIndex | undefined;
    let wantedTiles: TerrainTile[] = [];
    let baseResource: ImageResource | undefined;
    let disposed = false;
    let initialized = false;
    let ready = false;
    let zoom = 1;
    let baseScale = 1;
    let viewportWidth = 1;
    let viewportHeight = 1;
    let frame = 0;
    let viewDirty = true;
    let dragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;
    let pointer: Coordinate | undefined;
    let hoverDirty = false;
    let queuedFocus: WorldFocus | undefined;
    // Geography remains in place when Escape clears the political selection.
    let exploredCountry = '';
    let hoverCode = '';
    let detailStarted = false;
    let regionIndexStarted = false;
    let placesStarted = false;
    let useDetail = false;
    let showRegions = false;
    let inFlightTiles = 0;
    let clock = 0;
    let previousRenderedFrame = -Infinity;
    let renderRequested = true;
    let coastalComplete = false;
    let observer: ResizeObserver | undefined;
    let cleanupEvents: (() => void) | undefined;
    for (const container of [world, surface, tilesLayer, regionLayer, markerLayer, labelLayer]) container.eventMode = 'none';

    function releaseImage(resource: ImageResource) {
      resource.texture.destroy(true);
      resource.bitmap.close();
    }
    async function image(url: string, signal: AbortSignal): Promise<ImageResource> {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error('Não foi possível carregar o relevo.');
      const bitmap = await createImageBitmap(await response.blob());
      if (disposed || signal.aborted) { bitmap.close(); throw new DOMException('Aborted', 'AbortError'); }
      const texture = Texture.from(bitmap);
      texture.source.scaleMode = 'nearest';
      return { bitmap, texture };
    }
    async function json(file: string, signal = abort.signal): Promise<unknown> {
      const response = await fetch(`${import.meta.env.BASE_URL}maps/${file}`, { signal });
      if (!response.ok) throw new Error('Um nível de detalhe cartográfico não pôde ser carregado.');
      return response.json();
    }
    function viewport(padding = 0): Bounds {
      const scale = world.scale.x;
      return { minX: (-world.x - padding) / scale, minY: (-world.y - padding) / scale,
        maxX: (viewportWidth - world.x + padding) / scale, maxY: (viewportHeight - world.y + padding) / scale };
    }
    function invalidate(changed = false) {
      viewDirty ||= changed;
      hoverDirty ||= changed;
      renderRequested = true;
      scheduleFrame();
    }
    function scheduleFrame() {
      if (disposed || !ready || frame || document.hidden) return;
      frame = requestAnimationFrame(renderFrame);
    }
    function visualFrame(): MapVisualFrame {
      return { mode: current.current.visualMode, phase01: visualClock.phase01,
        cycleEnabled: current.current.visualCycleEnabled,
        paused: current.current.visualCyclePaused || reducedMotion.matches || document.hidden };
    }
    function publishVisualState(now: number, force = false) {
      const state = visualFrame();
      const center = world.toLocal({ x: viewportWidth / 2, y: viewportHeight / 2 });
      const longitude = center.x - 180; const latitude = 85 - center.y;
      const illumination = illuminationForVisualFrame(state, longitude, latitude);
      const publishSnapshot = force || now - previousSnapshot >= 500;
      if (initialized && publishSnapshot) {
        const data = application.canvas.dataset;
        data.visualMode = state.mode; data.visualPhase = state.phase01.toFixed(9);
        data.visualPaused = String(state.paused);
        data.visualCycleEnabled = String(state.cycleEnabled !== false);
        data.visualLongitude = longitude.toFixed(6); data.visualLatitude = latitude.toFixed(6);
        data.visualDaylight = illumination.daylight01.toFixed(6);
        const lights = cityNight.diagnostics();
        data.cityNightLights = String(lights.visible); data.cityNightAllocated = String(lights.allocated);
        data.cityNightGeometryUpdates = String(lights.geometryUpdates);
        const regional = regionalLights.diagnostics();
        data.regionalLightQuad = String(regional.selectedQuad); data.regionalLightReady = String(regional.ready);
        data.regionalMaskBuilds = String(regional.maskBuilds);
        data.nightStreetSegments = String(streetLights.diagnostics().visible);
      }
      if (publishSnapshot) {
        previousSnapshot = now;
        current.current.onVisualSnapshot?.({ ...state, focusLongitude: longitude, focusLatitude: latitude, illumination });
      }
      if (ambientBiomeRevision !== urbanGround.biomeRevision) {
        ambientBiomeRevision = urbanGround.biomeRevision; ambient.invalidate();
      }
      if (current.current.onAmbientMix && (force || now - previousAmbient >= 250)) {
        previousAmbient = now;
        current.current.onAmbientMix(ambient.update({ zoom, center: [center.x, center.y],
          phase01: illumination.localPhase01, daylight01: illumination.daylight01 }, now));
      }
    }
    function updateNightSources() {
      // Both providers include their full parent/structure/replacement opacity.
      const urban = pixelWorld.visibleNightLights().map((anchor) => ({ ...anchor }));
      const local = coastal.visibleNightLights().map((anchor) => ({ ...anchor }));
      cityNight.update([...urban, ...local], { bounds: viewport(30), scale: world.scale.x, zoom, maximum: 415 });
      streetLights.update([...pixelWorld.visibleNightStreets(), ...coastal.visibleNightStreets()],
        { bounds: viewport(30), scale: world.scale.x, zoom });
      regionalLights.update({ zoom });
    }
    function renderFrame(now: number) {
        frame = 0;
        if (disposed || document.hidden) { visualClock.reset(); return; }
        const active = !reducedMotion.matches;
        // Render motion at 30 Hz. Event-driven repaints stay responsive between ticks.
        if (active && !renderRequested && now - previousRenderedFrame < 1000 / 30) { scheduleFrame(); return; }
        renderRequested = false; previousRenderedFrame = now;
        const tick = visualClock.step(now, active, current.current.visualCyclePaused || !current.current.visualCycleEnabled);
        const delta = active ? tick.motionSeconds : .22;
        const coastChanging = coastal.advanceTransition(delta);
        const groundChanging = urbanGround.advanceTransition(delta);
        let tilesChanging = false;
        for (const record of tileRecords.values()) if (record.sprite) {
          const next = approachOpacity(record.opacity, 1, delta);
          tilesChanging ||= next !== record.opacity; record.opacity = next;
          record.sprite.alpha = next * scaleFade(zoom, terrain?.detail.minZoom ?? 2, 3);
        }
        const fullCoast = coastal.container.visible && coastal.container.alpha >= 1;
        if (fullCoast !== coastalComplete) { coastalComplete = fullCoast; viewDirty = true; }
        const changed = viewDirty;
        if (viewDirty) { viewDirty = false; updateView(); }
        // updateView already applies replacement and selects locality anchors.
        if (coastChanging && !changed) pixelWorld.setSceneReplacement(sceneReplacement);
        if (changed || coastChanging) updateNightSources();
        const state = visualFrame();
        dayNight.setVisualFrame(state); cityNight.setVisualFrame(state); pixelWorld.setVisualFrame(state);
        regionalLights.setVisualFrame(state); streetLights.setVisualFrame(state);
        const regionalPreparing = regionalLights.advancePreparation(4);
        pixelWorld.setAnimationActive(active);
        if (active) pixelWorld.animate(tick.motionSeconds);
        urbanGround.container.alpha = scaleFade(zoom, 64, 96);
        if (pointer && !dragging && hoverDirty) { hoverDirty = false; updateHover(pointer); }
        application.render();
        publishVisualState(now, forceSnapshot); forceSnapshot = false;
        if (active || coastChanging || groundChanging || tilesChanging || regionalPreparing || renderRequested) scheduleFrame();
    }
    function motionStateChanged() {
      visualClock.reset(); previousRenderedFrame = -Infinity; forceSnapshot = true;
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; pixelWorld.setAnimationActive(false); }
      if (ready) { publishVisualState(performance.now(), true); forceSnapshot = false; }
      invalidate();
    }
    document.addEventListener('visibilitychange', motionStateChanged);
    reducedMotion.addEventListener('change', motionStateChanged);
    function reportDetail(failure: unknown) {
      if (!disposed && !(failure instanceof DOMException && failure.name === 'AbortError')) {
        setDetailNotice('Um detalhe não pôde ser aberto; o mapa base continua disponível.');
      }
    }
    function diagnostics() {
      if (!initialized || disposed) return;
      const data = application.canvas.dataset;
      data.cameraZoom = zoom.toFixed(4);
      data.cameraScale = world.scale.x.toFixed(6);
      data.cameraX = world.x.toFixed(3); data.cameraY = world.y.toFixed(3);
      data.terrainTiles = String([...tileRecords.values()].filter((record) => record.resource).length);
      data.mapDetail = useDetail ? 'fine' : 'coarse';
      const region = regionalCache.get(exploredCountry);
      data.exploredCountry = exploredCountry; data.selectedCountry = current.current.selected;
      data.regions = showRegions && region ? 'visible' : region ? 'loaded' : 'unloaded';
      data.regionCount = String(region?.drawn.length ?? 0);
      data.regionCachedCountries = String(regionalCache.size);
      data.cachedLabels = String(labelCache.size);
      const miniatures = pixelWorld.diagnostics();
      data.miniatureSprites = String(miniatures.sprites);
      data.miniatureCities = String(miniatures.cities);
      data.miniatureAtlas = miniatures.atlas;
      data.localityLightAnchors = '0';
      data.clouds = String(miniatures.clouds);
      data.cloudAnimation = miniatures.animated ? 'active' : 'paused';
      data.cloudSpace = 'world'; data.cloudAllocated = String(miniatures.cloudAllocated);
      data.firstCloud = miniatures.firstCloud ? JSON.stringify(miniatures.firstCloud) : '';
      data.urbanAllocated = String(miniatures.allocated);
      data.urbanMetropolis = String(miniatures.metropolis);
      data.urbanCapitals = String(miniatures.capitals);
      data.urbanSmokeEmitters = String(miniatures.smoke.emitters);
      data.urbanSmokePuffs = String(miniatures.smoke.puffs);
      data.urbanSmokeAllocated = String(miniatures.smoke.allocated);
      data.coastalScene = coastal.container.visible ? 'active' : 'inactive';
      data.coastalOpacity = String(coastal.container.alpha);
      const local = coastal.diagnostics();
      data.coastalSprites = String(local.visible);
      data.coastalAllocated = String(local.allocated);
      data.coastalGeography = local.geography;
      data.coastalPreparing = String(local.preparing);
      data.coastalReady = String(local.ready);
      data.coastalPrepareMs = local.prepareMilliseconds.toFixed(2);
      const ground = urbanGround.diagnostics();
      data.urbanGround = ground.ready ? 'ready' : 'loading';
      data.urbanGroundChunks = String(ground.chunks);
      data.urbanGroundPending = String(ground.pending);
      data.urbanGroundTrees = String(ground.trees);
      data.urbanGroundPrepareMs = ground.prepareMilliseconds.toFixed(2);
      data.urbanBiomeReady = String(ground.biomeReady);
      data.urbanGroundGeography = ground.geography;
      data.physicalGeography = physical ? 'ADM0-10m-and-vector-lakes' : 'loading';
      data.physicalRiverLines = String(riverLines.length);
    }
    function paintLayer(layer: CountryLayer) {
      const state = current.current;
      const byCode = new Map(state.countries.map((country) => [country.code, country]));
      for (const item of layer.drawn) {
        const code = item.prepared.feature.properties.code;
        const country = byCode.get(code);
        const selected = code === state.selected;
        const themed = state.balanceLayer !== null;
        item.fill.visible = true;
        item.fill.tint = themed ? balanceMapColor(state.balanceLayer!, country?.balances[state.balanceLayer!] ?? NaN)
          : nationalMapColor(code, state.visualMode);
        item.fill.alpha = themed ? .88 : selected ? .26 : .17;
        item.border.tint = 0xffffff; item.border.alpha = 1;
      }
    }
    function paint() {
      const state = current.current;
      if (state.visualCyclePaused !== previousRequestedPause || state.visualCycleEnabled !== previousCycleEnabled) {
        previousRequestedPause = state.visualCyclePaused; visualClock.reset();
        previousCycleEnabled = state.visualCycleEnabled;
      }
      material.setMode(state.visualMode); themeInk.setTheme(state.balanceLayer);
      dayNight.setMaterial(getMapVisualPreset(state.visualMode).atmosphere);
      forceSnapshot = true;
      if (coarse) paintLayer(coarse);
      if (detailed) paintLayer(detailed);
      if (ready) for (const layer of [coarse, detailed]) if (layer) {
        if (state.balanceLayer !== null) analyticalLayer.addChildAt(layer.container, 0);
        else world.addChildAt(layer.container, world.getChildIndex(pixelWorld.cities));
      }
      invalidate(true);
    }
    async function countryLayer(map: MapData): Promise<CountryLayer> {
      const prepared = prepareMap(map);
      const container = new Container();
      container.eventMode = 'none';
      container.filters = [themeInk.filter];
      const drawn: DrawnCountry[] = [];
      const borders = new Container(); borders.eventMode = 'none';
      for (const [index, country] of prepared.features.entries()) {
        const fill = new Graphics();
        const border = new Graphics();
        const underlay = new Graphics();
        fill.eventMode = border.eventMode = underlay.eventMode = 'none';
        for (const polygon of country.polygons) {
          fill.poly(polygon.rings[0]).fill(0xffffff);
          for (const hole of polygon.rings.slice(1)) fill.poly(hole).cut();
        }
        container.addChild(fill); borders.addChild(underlay, border);
        drawn.push({ prepared: country, fill, border, underlay, borderKey: '' });
        if (index % 12 === 11) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (disposed) { container.destroy({ children: true }); borders.destroy({ children: true }); throw new DOMException('Aborted', 'AbortError'); }
      }
      const layer = { container, borders, map: prepared, drawn };
      paintLayer(layer);
      return layer;
    }
    function removeTile(record: TileRecord) {
      record.controller.abort();
      urbanGround.removeTerrainReference(record.meta.id);
      record.sprite?.removeFromParent(); record.sprite?.destroy();
      if (record.resource) releaseImage(record.resource);
      tileRecords.delete(record.meta.id);
    }
    async function loadTile(record: TileRecord) {
      inFlightTiles++;
      try {
        const resource = await image(`${import.meta.env.BASE_URL}maps/terrain/${record.meta.file}`, record.controller.signal);
        if (disposed || !wantedTiles.some((tile) => tile.id === record.meta.id)) { releaseImage(resource); return; }
        const maximum = terrain?.detail.maxResidentTiles ?? 8;
        const residents = [...tileRecords.values()].filter((tile) => tile.resource);
        if (residents.length >= maximum) {
          const needed = new Set(wantedTiles.map((tile) => tile.id));
          const evicted = residents.filter((tile) => !needed.has(tile.meta.id)).sort((a, b) => a.touched - b.touched)[0];
          if (evicted) removeTile(evicted);
          else { releaseImage(resource); return; }
        }
        const bounds = geographicBounds(record.meta.bounds);
        const sprite = new Sprite(resource.texture);
        sprite.alpha = 0;
        sprite.position.set(bounds.minX, bounds.minY);
        sprite.width = bounds.maxX - bounds.minX; sprite.height = bounds.maxY - bounds.minY;
        sprite.eventMode = 'none'; tilesLayer.addChild(sprite);
        record.resource = resource; record.sprite = sprite; record.touched = ++clock;
        urbanGround.setTerrainReference(record.meta.id, resource.bitmap, bounds);
        invalidate(true);
      } catch (failure: unknown) {
        if (!record.controller.signal.aborted && !disposed) { failedTiles.add(record.meta.id); reportDetail(failure); }
      } finally {
        inFlightTiles--; record.loading = false;
        if (!record.resource && tileRecords.get(record.meta.id) === record) tileRecords.delete(record.meta.id);
        if (!disposed) { diagnostics(); pumpTiles(); }
      }
    }
    function pumpTiles() {
      if (disposed || inFlightTiles >= 2) return;
      for (const tile of wantedTiles) {
        if (inFlightTiles >= 2) break;
        if (tileRecords.has(tile.id) || failedTiles.has(tile.id)) continue;
        const record: TileRecord = { meta: tile, controller: new AbortController(), loading: true, touched: ++clock, opacity: 0 };
        tileRecords.set(tile.id, record); void loadTile(record);
      }
    }
    function updateTiles(bounds: Bounds) {
      wantedTiles = terrain && zoom >= terrain.detail.minZoom
        ? visibleTerrainTiles(terrain.detail.tiles, bounds, terrain.detail.maxResidentTiles) : [];
      const wanted = new Set(wantedTiles.map((tile) => tile.id));
      for (const record of tileRecords.values()) {
        if (record.sprite) record.sprite.visible = wanted.has(record.meta.id);
        if (wanted.has(record.meta.id)) record.touched = ++clock;
        else if (record.loading) record.controller.abort();
      }
      pumpTiles();
    }
    async function loadRegions(code: string) {
      const entry = regionIndex?.countries.find((country) => country.countryCode === code);
      if (!entry || regionalCache.has(code) || regionalPending.has(code)) return;
      const controller = new AbortController();
      regionalPending.set(code, controller);
      const container = new Container(); container.eventMode = 'none';
      const fills = new Container(); fills.eventMode = 'none';
      try {
        const value = await json(entry.file, controller.signal);
        if (disposed || controller.signal.aborted) return;
        const map = prepareMap(readMap(value, 'region'));
        const drawn: RegionalLayer['drawn'] = [];
        for (const [index, prepared] of map.features.entries()) {
          if (disposed || controller.signal.aborted) return;
          const graphics = new Graphics(); graphics.eventMode = 'none';
          const fill = new Graphics(); fill.eventMode = 'none';
          for (const polygon of prepared.polygons) {
            fill.poly(polygon.rings[0]).fill(0xffffff);
            for (const hole of polygon.rings.slice(1)) fill.poly(hole).cut();
            for (const ring of polygon.rings) graphics.poly(ring).stroke({ color: 0xd7dcbb, alpha: .30, pixelLine: true });
          }
          container.addChild(graphics); fills.addChild(fill); drawn.push({ prepared, graphics, fill });
          if (index % 24 === 23) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
        if (disposed || controller.signal.aborted) return;
        while (regionalCache.size >= 2) {
          const oldest = [...regionalCache.entries()].filter(([key]) => key !== exploredCountry)
            .sort((a, b) => a[1].touched - b[1].touched)[0];
          if (!oldest) break;
          oldest[1].container.removeFromParent(); oldest[1].container.destroy({ children: true });
          oldest[1].fills.removeFromParent(); oldest[1].fills.destroy({ children: true });
          regionalCache.delete(oldest[0]);
        }
        regionalCache.set(code, { map, container, fills, drawn, labels: map.features.map((feature) => featureLabel(feature, 'region')), touched: ++clock });
        regionLayer.addChild(container); regionalFills.addChild(fills); invalidate(true);
      } catch (failure: unknown) { reportDetail(failure); }
      finally {
        if (regionalPending.get(code) === controller) regionalPending.delete(code);
        if (!regionalCache.has(code)) { container.destroy({ children: true }); fills.destroy({ children: true }); }
        if (!disposed && controller.signal.aborted) invalidate(true);
      }
    }
    function ensureDetails() {
      if (!physicalStarted) {
        physicalStarted = true;
        void Promise.all([json('physical-water.json'), json('physical-water-regional.json')]).then(([global, regional]) =>
          prepareMap(readMap({ type: 'FeatureCollection', features: [...readMap(global).features, ...readMap(regional).features] }))).then((value) => {
          if (disposed) return;
          physicalWater = value; refreshPhysical(); invalidate(true);
        }).catch(reportDetail);
      }
      if (zoom >= 8 && !riversStarted) {
        riversStarted = true;
        void json('physical-rivers.json').then(readPhysicalRivers).then(preparePhysicalRivers).then((value) => {
          if (disposed) return;
          riverLines = value; riverKey = ''; invalidate(true);
        }).catch(reportDetail);
      }
      if (!detailStarted) {
        detailStarted = true;
        void json('world-detail.json').then((value) => readMap(value)).then(countryLayer).then((layer) => {
          if (disposed) { layer.container.destroy({ children: true }); layer.borders.destroy({ children: true }); return; }
          detailed = layer;
          if (current.current.balanceLayer !== null) analyticalLayer.addChildAt(layer.container, 0);
          else world.addChildAt(layer.container, world.getChildIndex(pixelWorld.cities));
          world.addChildAt(layer.borders, world.getChildIndex(selectedBoundary));
          refreshPhysical();
          labels = labels.filter((label) => label.kind !== 'country').concat(layer.map.features.map((feature) => featureLabel(feature, 'country')));
          invalidate(true);
        }).catch(reportDetail);
      }
      const selected = exploredCountry;
      if (current.current.balanceLayer === 7 && !incomeStarted) {
        incomeStarted = true;
        void loadRegionalIndicators().then((catalog) => { if (!disposed) { incomeCatalog = catalog; invalidate(true); } }).catch(reportDetail);
      }
      for (const [code, controller] of regionalPending) if (code !== selected || zoom < 2.6) controller.abort();
      if (selected && zoom >= 2.6) {
        if (!regionIndexStarted) {
          regionIndexStarted = true;
          void json('world-regions.json').then(readRegionIndex).then((value) => {
            if (!disposed) { regionIndex = value; invalidate(true); }
          }).catch(reportDetail);
        }
        void loadRegions(selected);
      }
      // Macro civil lights use the same local place source on a cold world view.
      // Preparing it once does not instantiate a global miniature atlas or city layout.
      if (!placesStarted) {
        placesStarted = true;
        void json('world-places.json').then(readPlaces).then((map) => {
          if (disposed) return;
          pixelWorld.setPlaces(map);
          labels.push(...map.features.map((feature): Label => ({ id: `city:${feature.properties.id ?? feature.properties.code}`,
            code: feature.properties.countryCode ?? '', name: feature.properties.namePt ?? feature.properties.name,
            point: project(feature.geometry.coordinates), kind: 'city', rank: propertiesPriority(feature.properties),
            minimum: 8, capital: feature.properties.isCapital ?? false, area: 0 })));
          invalidate(true);
        }).catch(reportDetail);
      }
    }
    function refreshPhysical() {
      if (!detailed || !physicalWater) return;
      physical = preparePhysicalGeography(detailed.map, physicalWater); physicalVersion++; ambient.invalidate();
      regionalLights.setPhysicalGeography(physical, physicalVersion);
    }
    function updateRivers(bounds: Bounds) {
      riverLayer.visible = zoom >= 48;
      if (!riverLayer.visible) return;
      const visible = riverLines.filter((line) => line.river.properties.featureClass === 'River' && intersects(line.bounds, bounds));
      const key = visible.map((line) => `${line.river.properties.id}:${line.points[0]}:${line.points[1]}`).join(',');
      if (key === riverKey) return;
      riverKey = key; riverLayer.clear();
      // A screen-pixel cartographic centerline carries no claim about river width,
      // and never participates in land/placement masks.
      for (const line of visible) {
        riverLayer.moveTo(line.points[0], line.points[1]);
        for (let index = 2; index < line.points.length; index += 2) riverLayer.lineTo(line.points[index], line.points[index + 1]);
      }
      riverLayer.stroke({ color: 0x287c95, pixelLine: true, alpha: .8 });
    }
    function updateLabels(bounds: Bounds) {
      if (!activeLayer) return;
      const scale = world.scale.x;
      const selected = current.current.selected;
      const mode = current.current.visualMode;
      const labelStyle = getMapVisualPreset(mode).labels;
      const visible = new Set<string>();
      const occupied: Bounds[] = [];
      const byCode = new Map(activeLayer.map.features.map((country) => [country.feature.properties.code, country]));
      labelHits = [];
      const candidates = [...labels, ...(regionalCache.get(exploredCountry)?.labels ?? [])].filter((label) => {
        if (label.kind !== 'country' && label.code !== exploredCountry) return false;
        if (!intersects(bounds, { minX: label.point[0], maxX: label.point[0], minY: label.point[1], maxY: label.point[1] })) return false;
        return zoom >= label.minimum || (label.kind === 'country' && label.code === selected);
      }).sort((a, b) => {
        const priority = (label: Label) => label.kind === 'country' ? (label.code === selected ? -100 : 0) + label.rank
          : (label.capital ? 15 : label.kind === 'region' ? 25 : 35) + label.rank;
        return priority(a) - priority(b) || b.area - a.area || a.id.localeCompare(b.id);
      });
      const counts = { country: 0, region: 0, city: 0 };
      for (const label of candidates) {
        if (visible.size >= maxVisibleLabels) break;
        if (counts[label.kind] >= (label.kind === 'country' ? 20 : label.kind === 'city' ? 12 : 14)) continue;
        const size = label.kind === 'country' ? labelStyle.fontSizePx + 4
          : label.capital ? labelStyle.capitalFontSizePx : labelStyle.fontSizePx;
        const metric = label.kind === 'region' && current.current.balanceLayer === 7 && label.code === 'BRA'
          ? regionIncome(incomeCatalog ?? null, label.id.slice('region:'.length)) : null;
        const title = label.kind === 'country' ? countryTitle(label.name)
          : metric ? `${label.name}\n${formatRegionalIncome(metric.value)} · ${metric.year}` : label.name;
        const lines = title.split('\n');
        const width = Math.max(...lines.map((line) => line.length)) * size * .60 + 12;
        const height = lines.length * size * 1.2 + 6;
        const x = world.x + label.point[0] * scale;
        const cityOffset = zoom >= 64 ? 45 : 30;
        const y = world.y + label.point[1] * scale - (label.kind === 'city' ? cityOffset : 0);
        if (x < 16 || y < 84 || x > viewportWidth - 16 || y > viewportHeight - 50) continue;
        const rectangle = { minX: x - width / 2, maxX: x + width / 2, minY: y - height / 2, maxY: y + height / 2 };
        if (occupied.some((other) => intersects(other, rectangle))) continue;
        occupied.push(rectangle); visible.add(label.id); counts[label.kind]++;
        let cached = labelCache.get(label.id);
        if (!cached) {
          const text = new Text({ text: title, style: { fontFamily: labelStyle.fontFamily,
            fontSize: size, fontWeight: label.capital ? '700' : '600',
            fill: labelStyle.textColor,
            letterSpacing: label.kind === 'country' ? .7 : .1, align: 'center' },
          resolution: Math.min(window.devicePixelRatio || 1, 2) });
          const plate = new Graphics(); plate.eventMode = 'none';
          text.anchor.set(.5); text.eventMode = 'none'; labelLayer.addChild(plate, text);
          const marker = label.kind === 'city' ? new Graphics().circle(0, 0, label.capital ? 3 : 2)
            .fill(0xffe4a2).stroke({ color: 0x1d291e, width: 1.5 }) : undefined;
          if (marker) { marker.eventMode = 'none'; markerLayer.addChild(marker); }
          cached = { text, plate, mode, marker, touched: ++clock }; labelCache.set(label.id, cached);
          paintLabelPlate(cached, width, height);
        } else if (cached.mode !== mode || cached.text.text !== title) {
          cached.text.text = title;
          cached.mode = mode; cached.text.style.fontFamily = labelStyle.fontFamily;
          cached.text.style.fontSize = size; cached.text.style.fill = labelStyle.textColor;
          cached.text.style.fontWeight = label.capital ? '700' : '600';
          paintLabelPlate(cached, width, height);
        }
        cached.text.visible = cached.plate.visible = true;
        cached.text.position.set(label.point[0], label.point[1] - (label.kind === 'city' ? cityOffset / scale : 0));
        cached.text.scale.set(1 / scale); cached.touched = ++clock;
        cached.plate.position.copyFrom(cached.text.position); cached.plate.scale.set(1 / scale);
        if (cached.marker) { cached.marker.visible = true; cached.marker.position.set(...label.point); cached.marker.scale.set(1 / scale); }
        const country = byCode.get(label.code);
        if (label.kind === 'country' && country) labelHits.push({ bounds: rectangle, country });
      }
      for (const [id, cached] of labelCache) {
        cached.text.visible = cached.plate.visible = visible.has(id); if (cached.marker) cached.marker.visible = visible.has(id);
      }
      if (labelCache.size > maxCachedLabels) {
        const stale = [...labelCache.entries()].filter(([id]) => !visible.has(id)).sort((a, b) => a[1].touched - b[1].touched);
        for (const [id, cached] of stale) {
          if (labelCache.size <= maxCachedLabels) break;
          cached.text.removeFromParent(); cached.text.destroy(); cached.plate.removeFromParent(); cached.plate.destroy();
          cached.marker?.removeFromParent(); cached.marker?.destroy(); labelCache.delete(id);
        }
      }
    }
    function updateCountryStroke(item: DrawnCountry) {
      const scale = world.scale.x;
      const bucket = Math.round(Math.log2(scale) * 4);
      const mode = current.current.visualMode;
      const key = `${mode}:${bucket}`;
      if (item.borderKey === key) return;
      item.borderKey = key;
      const referenceScale = 2 ** (bucket / 4);
      const style = countryBorderStyle(mode);
      item.underlay.clear(); item.border.clear();
      for (const polygon of item.prepared.polygons) for (const ring of polygon.rings) {
        if (style.underlay.widthPx > 0 && style.underlay.alpha > 0) {
          item.underlay.poly(ring).stroke({ color: style.underlay.color, width: style.underlay.widthPx / referenceScale,
            alpha: style.underlay.alpha });
        }
        item.border.poly(ring).stroke({ color: style.ink.color, width: style.ink.widthPx / referenceScale, alpha: style.ink.alpha });
      }
    }
    function updateSelectedBoundary(bounds: Bounds) {
      const feature = activeLayer?.map.features.find((item) => item.feature.properties.code === current.current.selected);
      selectedBoundary.visible = Boolean(feature) && intersects(feature!.bounds, bounds);
      if (!feature || !selectedBoundary.visible) return;
      const mode = current.current.visualMode; const scale = world.scale.x;
      const style = selectedCountryBorderStyle(mode, zoom);
      selectedInk.clear();
      for (const polygon of feature.polygons) for (const ring of polygon.rings) {
        const display = simplifySelectedBorderRing(ring, scale, style.simplifyTolerancePx);
        selectedInk.poly(display).stroke({ color: style.ink.color, width: style.ink.widthPx / scale, alpha: style.ink.alpha });
      }
    }
    function paintLabelPlate(cached: CachedLabel, width: number, height: number) {
      const style = getMapVisualPreset(cached.mode).labels;
      cached.plate.clear().roundRect(-width / 2, -height / 2, width, height, cached.mode === 'operacoes' ? 0 : 2)
        .fill({ color: style.plateColor, alpha: style.plateAlpha })
        .stroke({ color: style.plateBorderColor, width: style.plateBorderWidthPx });
    }
    function updateView() {
      if (current.current.selected) exploredCountry = current.current.selected;
      ensureDetails();
      useDetail = Boolean(detailed) && (zoom >= 1.75 || (useDetail && zoom > 1.5));
      showRegions = zoom >= 3;
      activeLayer = useDetail ? detailed : coarse;
      if (coarse) coarse.container.visible = coarse.borders.visible = !useDetail;
      if (detailed) detailed.container.visible = detailed.borders.visible = useDetail;
      regionLayer.visible = showRegions;
      const bounds = viewport(30);
      const camera = { x: world.x, y: world.y, scale: world.scale.x };
      material.setView(camera); themeInk.setView(camera);
      if (activeLayer) for (const item of activeLayer.drawn) {
        const visible = intersects(item.prepared.bounds, bounds); item.border.visible = item.underlay.visible = visible;
        item.fill.visible = visible;
        if (visible) updateCountryStroke(item);
      }
      for (const [code, layer] of regionalCache) {
        layer.container.visible = showRegions && code === exploredCountry;
        layer.fills.visible = current.current.balanceLayer === 7 && code === 'BRA';
        if (layer.container.visible) {
          layer.touched = ++clock;
          for (const item of layer.drawn) {
            item.graphics.visible = intersects(item.prepared.bounds, bounds);
            item.graphics.tint = getMapVisualPreset(current.current.visualMode).borders.sovereignty.color;
            item.fill.visible = intersects(item.prepared.bounds, bounds);
            const metric = regionIncome(incomeCatalog ?? null, item.prepared.feature.properties.id ?? item.prepared.feature.properties.code);
            item.fill.tint = metric ? regionalIncomeColor(metric.value) : 0x646b65;
            item.fill.alpha = .94;
          }
        }
      }
      updateTiles(bounds); updateRivers(bounds); markerHits = [];
      if (activeLayer) {
        const view = { bounds, scale: world.scale.x, zoom, selected: exploredCountry, land: activeLayer.map,
          physicalLand: detailed?.map, physicalWater, regions: regionalCache.get('BRA')?.map,
          isWater: isPhysicalWater, waterRevision: physicalVersion };
        coastal.update({ ...view, zoom: physical ? zoom : 0 });
        pixelWorld.update({ ...view, width: viewportWidth, height: viewportHeight, replacementOpacity: sceneReplacement,
          isWater: isPhysicalWater, waterRevision: physicalVersion });
        urbanGround.update({ ...view, selected: physical ? exploredCountry : '', regions: regionalCache.get(exploredCountry)?.map,
          cities: [...pixelWorld.visibleCities()], localScene: false, sceneOpacity: 1 });
      }
      const markersVisible = new Set<string>();
      for (const country of activeLayer?.map.features ?? []) {
        if (zoom < 3 && country.feature.properties.code !== current.current.selected) continue;
        if (country.area * world.scale.x ** 2 > 180 || !intersects(country.bounds, bounds)) continue;
        const code = country.feature.properties.code;
        let marker = countryMarkers.get(code);
        if (!marker) {
          marker = new Graphics().circle(0, 0, 3).fill(0xe4d8a2).stroke({ color: 0x213027, width: 1 });
          marker.eventMode = 'none'; markerLayer.addChild(marker); countryMarkers.set(code, marker);
        }
        marker.position.set(...country.anchor); marker.scale.set(1 / world.scale.x); marker.visible = true;
        markersVisible.add(code);
        markerHits.push({ point: [world.x + country.anchor[0] * world.scale.x, world.y + country.anchor[1] * world.scale.x], country });
      }
      for (const [code, marker] of countryMarkers) marker.visible = markersVisible.has(code);
      updateLabels(bounds);
      updateSelectedBoundary(bounds);
      diagnostics();
    }
    function hit(point: Coordinate): PreparedFeature | undefined {
      if (!activeLayer) return undefined;
      for (const label of labelHits) {
        if (point[0] >= label.bounds.minX && point[0] <= label.bounds.maxX
          && point[1] >= label.bounds.minY && point[1] <= label.bounds.maxY) return label.country;
      }
      const local = world.toLocal({ x: point[0], y: point[1] });
      const cityCode = pixelWorld.hit([local.x, local.y]);
      if (cityCode) return activeLayer.map.features.find((country) => country.feature.properties.code === cityCode);
      const polygon = pickCountry(activeLayer.map, [local.x, local.y], 4 / world.scale.x);
      if (polygon) return polygon;
      return markerHits.map((marker) => ({ ...marker, distance: Math.hypot(marker.point[0] - point[0], marker.point[1] - point[1]) }))
        .filter((marker) => marker.distance <= 7).sort((a, b) => a.distance - b.distance)[0]?.country;
    }
    function updateHover(point: Coordinate) {
      const country = hit(point); const properties = country?.feature.properties; const code = properties?.code ?? '';
      if (code !== hoverCode) {
        hoverCode = code; setHovered(properties ? countryDisplayName(properties.code, properties.name, properties.namePt) : '');
      }
      application.canvas.style.cursor = country ? 'pointer' : 'grab';
    }
    function constrainCamera() {
      const position = constrainedWorldPosition(viewportWidth, viewportHeight, world.scale.x, world.x, world.y);
      world.position.set(position.x, position.y);
    }
    function resize(reset = false) {
      const center = world.toLocal({ x: viewportWidth / 2, y: viewportHeight / 2 });
      viewportWidth = Math.max(1, element?.clientWidth ?? 1); viewportHeight = Math.max(1, element?.clientHeight ?? 1);
      application.renderer.resize(viewportWidth, viewportHeight);
      baseScale = worldCoverScale(viewportWidth, viewportHeight);
      if (reset) zoom = 1;
      world.scale.set(baseScale * zoom);
      const x = reset ? (initialExtent.minX + initialExtent.maxX) / 2 : center.x;
      const y = reset ? (initialExtent.minY + initialExtent.maxY) / 2 : center.y;
      world.position.set(viewportWidth / 2 - x * world.scale.x, viewportHeight / 2 - y * world.scale.y);
      constrainCamera(); invalidate(true);
    }
    function zoomAt(factor: number, x: number, y: number) {
      const local = world.toLocal({ x, y }); zoom = Math.max(1, Math.min(maximumWorldZoom, zoom * factor));
      world.scale.set(baseScale * zoom); world.position.set(x - local.x * world.scale.x, y - local.y * world.scale.y);
      constrainCamera(); invalidate(true);
    }
    function focusLocation(focus: WorldFocus) {
      if (!ready) { queuedFocus = focus; return; }
      const point = project([focus.longitude, focus.latitude]);
      zoom = focus.zoom; world.scale.set(baseScale * zoom);
      world.position.set(viewportWidth / 2 - point[0] * world.scale.x, viewportHeight / 2 - point[1] * world.scale.y);
      constrainCamera(); invalidate(true);
    }
    const focusEvent = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const focus = readWorldFocus(event.detail);
      if (focus) focusLocation(focus);
    };
    window.addEventListener('atlas:focus-location', focusEvent);
    async function initialize() {
      try {
        const [mapValue, terrainValue] = await Promise.all([json('world.json'), json('terrain/terrain.json')]);
        const map = readMap(mapValue);
        terrain = readTerrainManifest(terrainValue);
        if (disposed) return;
        await application.init({ width: Math.max(1, element?.clientWidth ?? 1), height: Math.max(1, element?.clientHeight ?? 1),
          antialias: false, background: 0x123e5d, backgroundAlpha: 1, resolution: Math.min(window.devicePixelRatio || 1, 2),
          autoDensity: true, autoStart: false, preference: 'webgl' });
        initialized = true;
        if (disposed) { application.destroy(true, { children: true }); initialized = false; return; }
        baseResource = await image(`${import.meta.env.BASE_URL}maps/terrain/${terrain.base.file}`, abort.signal);
        if (disposed) return;
        urbanGround.setBiomeReference(baseResource.bitmap);
        const baseBounds = geographicBounds(terrain.base.bounds);
        const base = new Sprite(baseResource.texture); base.position.set(baseBounds.minX, baseBounds.minY);
        base.width = baseBounds.maxX - baseBounds.minX; base.height = baseBounds.maxY - baseBounds.minY;
        base.eventMode = 'none'; surface.addChild(base);
        surface.addChild(tilesLayer, urbanGround.container, coastal.container, riverLayer); coarse = await countryLayer(map);
        if (disposed) return;
        world.addChild(surface, coarse.container, pixelWorld.cities, pixelWorld.smoke, dayNight.container, regionalLights.container,
          analyticalLayer, regionLayer, streetLights.container, cityNight.container, pixelWorld.clouds, coarse.borders, selectedBoundary, markerLayer, labelLayer);
        labels = coarse.map.features.map((feature) => featureLabel(feature, 'country'));
        application.stage.eventMode = 'none'; application.stage.addChild(world); element?.appendChild(application.canvas);
        application.canvas.setAttribute('aria-label', 'Mapa mundial interativo; aproxime o país selecionado para explorar regiões e cidades');
        application.canvas.setAttribute('role', 'img'); ready = true;
        const canvas = application.canvas;
        function position(event: PointerEvent | WheelEvent): Coordinate {
          const rectangle = canvas.getBoundingClientRect(); return [event.clientX - rectangle.left, event.clientY - rectangle.top];
        }
        const wheel = (event: WheelEvent) => {
          event.preventDefault(); const [x, y] = position(event); zoomAt(Math.exp(-event.deltaY * .0015), x, y);
        };
        const down = (event: PointerEvent) => {
          if (event.button !== 0) return;
          dragging = true; dragDistance = 0; lastX = event.clientX; lastY = event.clientY;
          canvas.setPointerCapture(event.pointerId); canvas.style.cursor = 'grabbing';
        };
        const move = (event: PointerEvent) => {
          pointer = position(event); hoverDirty = true;
          if (dragging) {
            const dx = event.clientX - lastX; const dy = event.clientY - lastY;
            dragDistance += Math.abs(dx) + Math.abs(dy); lastX = event.clientX; lastY = event.clientY;
            world.x += dx; world.y += dy; constrainCamera();
          }
          invalidate(dragging);
        };
        const up = (event: PointerEvent) => {
          if (!dragging) return;
          dragging = false;
          if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
          if (event.type === 'pointerup' && dragDistance < 5) {
            const country = hit(position(event)); if (country) current.current.onSelect(country.feature.properties.code);
          }
          invalidate();
        };
        const leave = () => { if (!dragging) { pointer = undefined; hoverCode = ''; setHovered(''); } };
        canvas.style.cursor = 'grab';
        canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('pointerdown', down);
        canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up);
        canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', leave);
        cleanupEvents = () => {
          canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('pointerdown', down);
          canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up);
          canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('pointerleave', leave);
        };
        controls.current = { zoomBy: (factor) => zoomAt(factor, viewportWidth / 2, viewportHeight / 2), reset: () => resize(true) };
        repaint.current = paint; paint(); resize(true);
        void json('night-lights/black-marble-2016-grid.json').then(readRegionalNightLightGrid).then((source) => {
          if (!disposed) { regionalLights.setSource(source); invalidate(true); }
        }).catch(reportDetail);
        if (queuedFocus) { focusLocation(queuedFocus); queuedFocus = undefined; }
        observer = new ResizeObserver(() => resize()); observer.observe(element as Element); setLoading(false);
      } catch (failure: unknown) {
        if (!disposed) { setLoading(false); setError(failure instanceof Error ? failure.message : 'O mapa não pôde ser aberto.'); }
      }
    }
    void initialize();
    return () => {
      disposed = true; ready = false; abort.abort(); observer?.disconnect(); cleanupEvents?.(); cancelAnimationFrame(frame);
      window.removeEventListener('atlas:focus-location', focusEvent);
      document.removeEventListener('visibilitychange', motionStateChanged);
      reducedMotion.removeEventListener('change', motionStateChanged);
      for (const controller of regionalPending.values()) controller.abort();
      controls.current = null; repaint.current = null;
      for (const record of [...tileRecords.values()]) removeTile(record);
      coastal.destroy(); urbanGround.destroy(); pixelWorld.destroy(); cityNight.destroy(); dayNight.destroy();
      regionalLights.destroy(); streetLights.destroy();
      surface.filters = []; material.destroy(); themeInk.destroy();
      if (initialized) application.destroy(true, { children: true });
      if (baseResource) releaseImage(baseResource);
      labelCache.clear(); countryMarkers.clear(); regionalCache.clear();
    };
  }, []);

  return <div className="map-view" ref={host}>
    <div className="map-controls" aria-label="Controles do mapa">
      <button aria-label="Aproximar mapa" title="Aproximar" onClick={() => controls.current?.zoomBy(1.35)}>+</button>
      <button aria-label="Afastar mapa" title="Afastar" onClick={() => controls.current?.zoomBy(1 / 1.35)}>−</button>
      <button aria-label="Enquadrar mapa" title="Enquadrar mundo" onClick={() => controls.current?.reset()}>⌖</button>
    </div>
    <div className={`map-help ${detailNotice ? 'map-detail-notice' : ''}`} role={detailNotice ? 'status' : undefined}>
      <span>{detailNotice || hovered || 'Selecione um país · arraste e aproxime para explorar'}</span><span>SCROLL PARA ZOOM</span>
    </div>
    <a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
      © OpenStreetMap contributors · ODbL
    </a>
    {loading && <div className="map-message"><span className="loading-mark" />Preparando o terreno…</div>}
    {error && <div className="map-message map-error" role="alert">{error}</div>}
  </div>;
}
