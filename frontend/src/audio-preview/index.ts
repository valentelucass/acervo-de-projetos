import { createAmbientEngine } from '../audio/ambient-engine';
import { attachAmbientVisibility } from '../audio/lifecycle';
import { daylightAt, mixForFrame } from '../audio/environment';
import type { AmbientEnvironment } from '../audio/environment';

function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (!result) throw new Error(`Controle ausente: ${id}`);
  return result as T;
}
const embedded = JSON.parse(element('recordings').textContent ?? '{}') as Record<'gulls' | 'birds', string[]>;
function decodeBytes(base64: string): ArrayBuffer {
  const bytes = Uint8Array.from(atob(base64), (value) => value.charCodeAt(0));
  return bytes.buffer;
}
const engine = createAmbientEngine({
  recordings: { gulls: embedded.gulls.map(decodeBytes), birds: embedded.birds.map(decodeBytes) }, seed: 713029,
});
const detachVisibility = attachAmbientVisibility(engine);
const zoom = element<HTMLInputElement>('zoom');
const position = element<HTMLInputElement>('position');
const volume = element<HTMLInputElement>('volume');
const daylight = element<HTMLInputElement>('daylight');
const longitude = element<HTMLInputElement>('longitude');
const enable = element<HTMLButtonElement>('enable');
const mute = element<HTMLButtonElement>('mute');
const pause = element<HTMLButtonElement>('pause-cycle');
let muted = false;
let automatic = false;
let solarPhase = .5;
let scene = 'altitude';
let lastTime = performance.now();
const presets: Record<string, { zoom: number; position: number; title: string; description: string }> = {
  altitude: { zoom: 0, position: 12, title: 'Vento de altitude', description: 'Um campo amplo, distante e discreto. O lugar aparece conforme você se aproxima.' },
  ocean: { zoom: 7.5, position: 0, title: 'Mar aberto', description: 'Sopro grave e ondulação lenta. Sem gaivotas longe da costa.' },
  beach: { zoom: 7.5, position: 50, title: 'Costa e praia', description: 'Rebentação mais próxima e gaivotas ocasionais, com intervalos de silêncio.' },
  forest: { zoom: 7.5, position: 100, title: 'Entre as árvores', description: 'Folhagem e gravações de aves reais. À noite, as aves diurnas recuam.' },
};
function currentEnvironment(): AmbientEnvironment {
  const p = Number(position.value) / 100;
  const ocean = 1 - Math.min(1, p / .8);
  const land = 1 - ocean;
  const vegetation = land * Math.max(0, (p - .6) / .4);
  return { ocean, land, vegetation, inlandWater: 0 };
}
function currentPhase(): number {
  return ((solarPhase + Number(longitude.value) / 360) % 1 + 1) % 1;
}
function update() {
  const phase01 = currentPhase();
  const light = daylightAt({ phase01 });
  const actualZoom = Math.pow(2, Number(zoom.value));
  const mix = mixForFrame({ zoom: actualZoom, environment: currentEnvironment(), daylight01: light });
  engine.setMix(mix);
  element('zoom-value').textContent = `${actualZoom.toFixed(0)}×`;
  element('position-value').textContent = Number(position.value) < 25 ? 'Mar aberto' : Number(position.value) > 80 ? 'Vegetação' : 'Costa';
  element('phase-value').textContent = light > .8 ? 'Dia local' : light < .2 ? 'Noite local' : 'Penumbra local';
  element('longitude-value').textContent = `${Math.abs(Number(longitude.value))}° ${Number(longitude.value) < 0 ? 'O' : 'L'}`;
  document.documentElement.style.setProperty('--daylight', light.toFixed(3));
  document.documentElement.style.setProperty('--shore', (Number(position.value) / 100).toFixed(3));
  document.documentElement.style.setProperty('--distance', (1 - Number(zoom.value) / 8).toFixed(3));
  for (const key of ['wind', 'ocean', 'surf', 'foliage', 'gulls', 'birds'] as const) {
    const meter = element<HTMLMeterElement>(`meter-${key}`);
    meter.value = mix[key];
    meter.setAttribute('aria-valuetext', mix[key] > .01 ? 'Presente na mistura' : 'Silencioso');
  }
}
function syncStatus() {
  const status = engine.getStatus();
  enable.textContent = status.activated && !status.needsGesture ? 'Som ativado' : 'Ativar som';
  const message = status.error || status.needsGesture ? `Clique em Ativar som para liberar o áudio${status.error ? `: ${status.error}` : ''}.`
    : status.hidden ? 'Janela oculta: áudio pausado.'
      : muted || Number(volume.value) === 0 ? 'Som silenciado.'
        : status.activated ? 'Reproduzindo localmente. As aves aparecem em intervalos; aguarde alguns segundos.'
          : 'Clique em Ativar som. Comece com volume baixo.';
  if (element('status').textContent !== message) element('status').textContent = message;
  element('diagnostics').textContent = `${status.loopCount} bases · ${status.activeVoices} gravações ativas · ${status.contextState} · gaivotas ${status.recordings.gulls} · aves ${status.recordings.birds}`;
}
enable.addEventListener('click', async () => { await engine.activate(); syncStatus(); });
mute.addEventListener('click', () => {
  muted = !muted; engine.setMuted(muted); mute.textContent = muted ? 'Retomar som' : 'Silenciar';
  mute.setAttribute('aria-pressed', String(muted)); syncStatus();
});
volume.addEventListener('input', () => {
  engine.setVolume(Number(volume.value) / 100);
  element('volume-value').textContent = `${volume.value}%`; syncStatus();
});
for (const input of [zoom, position, longitude]) input.addEventListener('input', update);
daylight.addEventListener('input', () => { solarPhase = Number(daylight.value); update(); });
pause.addEventListener('click', () => {
  automatic = !automatic;
  pause.textContent = automatic ? 'Pausar ciclo de demonstração' : 'Iniciar ciclo de demonstração';
  pause.setAttribute('aria-pressed', String(automatic));
});
document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((button) => button.addEventListener('click', () => {
  scene = button.dataset.scene!;
  const preset = presets[scene];
  zoom.value = String(preset.zoom); position.value = String(preset.position);
  element('scene-title').textContent = preset.title;
  element('scene-description').textContent = preset.description;
  document.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
  update();
}));
engine.setVolume(.45);
update(); syncStatus();
// Demo clock belongs to this isolated page. Production engine has no clock.
const tick = window.setInterval(() => {
  const now = performance.now();
  const dt = Math.min(1, (now - lastTime) / 1000); lastTime = now;
  if (automatic && !document.hidden) {
    solarPhase = (solarPhase + dt / 120) % 1;
    daylight.value = String(solarPhase); update();
  }
  syncStatus();
}, 250);
window.addEventListener('pagehide', () => { clearInterval(tick); detachVisibility(); void engine.dispose(); }, { once: true });
// Read-only probe for the isolated verification harness; never available in the game.
Object.assign(window, { atlasAudioPreview: { engine, update, currentEnvironment, currentPhase } });
