import { useState } from 'react';
import type { ReactNode } from 'react';
import { balanceLabels, defaultMapLayerLabel } from '../../countries/country-presentation';
import { mapVisualModeLabels } from './map-visual-types';
import type { MapVisualMode, MapVisualSnapshot } from './map-visual-types';
import { balanceMapGradient, balanceMapStyle } from '../materials/map-balance-style';
import { regionalIncomeLayer, regionalIncomeLabel, regionalIncomeGradient } from '../../countries/regional-indicators';
import './map-presentation-menu.css';

const modes: MapVisualMode[] = ['atlas-vivo', 'operacoes', 'cidades-ao-anoitecer'];
const descriptions: Record<MapVisualMode, string> = {
  'atlas-vivo': 'Relevo mineral, mares profundos e cidades em miniatura.',
  operacoes: 'Carta topográfica, tinta impressa e fronteiras marcantes.',
  'cidades-ao-anoitecer': 'Tons navais e luzes urbanas onde a noite chegar.',
};

export function visualLocalTime(phase01: number): string {
  const phase = Number.isFinite(phase01) ? ((phase01 % 1) + 1) % 1 : .5;
  const minutes = Math.floor(phase * 1440);
  return `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`;
}

export function MapPresentationMenu({ mode, paused, cycleEnabled = true, snapshot, balanceLayer, onMode, onPaused, onCycleEnabled, onLayer, audioControls }: {
  mode: MapVisualMode;
  paused: boolean;
  cycleEnabled?: boolean;
  snapshot: MapVisualSnapshot | null;
  balanceLayer: number | null;
  onMode: (mode: MapVisualMode) => void;
  onPaused: (paused: boolean) => void;
  onCycleEnabled?: (enabled: boolean) => void;
  onLayer: (layer: number | null) => void;
  audioControls: ReactNode;
}) {
  const [section, setSection] = useState<'visual' | 'indicators' | 'sound'>('visual');
  const light = snapshot?.illumination;
  const lightLabel = !light ? 'Preparando iluminação' : light.twilight01 > .3 ? 'Penumbra' : light.daylight01 >= .5 ? 'Dia' : 'Noite';
  return <>
    <span className="eyebrow">EXPLORAR O MAPA</span>
    <nav className="presentation-sections" aria-label="Ajustes do mapa">
      <button aria-pressed={section === 'visual'} onClick={() => setSection('visual')}>Visual</button>
      <button aria-pressed={section === 'indicators'} onClick={() => setSection('indicators')}>Indicadores</button>
      <button aria-pressed={section === 'sound'} onClick={() => setSection('sound')}>Som</button>
    </nav>
    {section === 'visual' && <div className="presentation-content">
      <div className="presentation-options" aria-label="Estilo do mapa">{modes.map((value) => <button key={value}
        className={`presentation-option ${value}`} aria-pressed={mode === value} onClick={() => onMode(value)}>
        <i className="presentation-material" aria-hidden="true" /><span><strong>{mapVisualModeLabels[value]}</strong>{mode === value && <small>{descriptions[value]}</small>}</span>
        <span className="layer-check" aria-hidden="true">{mode === value ? '✓' : ''}</span>
      </button>)}</div>
      <div className="presentation-cycle">
        <div><strong>Iluminação</strong><span>{!cycleEnabled ? 'Sempre dia · mundo inteiro' : light ? `${visualLocalTime(light.localPhase01)} · ${lightLabel}` : lightLabel}</span></div>
        <div className="cycle-actions">
          <button disabled={!cycleEnabled} aria-pressed={paused} onClick={() => onPaused(!paused)}>{paused ? 'Retomar ciclo' : 'Pausar ciclo'}</button>
          <button aria-pressed={!cycleEnabled} onClick={() => onCycleEnabled?.(!cycleEnabled)}>Sempre dia</button>
        </div>
      </div>
      <p className="layer-note">A pausa conserva o momento atual. Sempre dia desliga a alternância; ao reativar, o ciclo continua de onde parou. O mês da partida é independente.</p>
      <p className="layer-note">Luzes regionais: referência histórica NASA Black Marble 2016, com apresentação artística. A luminosidade não é um índice de riqueza ou desenvolvimento.</p>
    </div>}
    {section === 'indicators' && <div className="presentation-content">
      <div className="presentation-indicators">
        <button aria-pressed={balanceLayer === null} onClick={() => onLayer(null)}><span>{defaultMapLayerLabel}</span><span className="layer-check" aria-hidden="true">{balanceLayer === null ? '✓' : ''}</span></button>
        {balanceLabels.map((label, index) => <button key={label} aria-pressed={balanceLayer === index} onClick={() => onLayer(index)}>
          <span className="indicator-symbol" aria-hidden="true" style={{ background: balanceMapGradient(index) }}>{balanceMapStyle(index).symbol}</span>
          <span>{label}</span><span className="layer-check" aria-hidden="true">{balanceLayer === index ? '✓' : ''}</span>
        </button>)}
        <button aria-pressed={balanceLayer === regionalIncomeLayer} onClick={() => onLayer(regionalIncomeLayer)}>
          <span className="indicator-symbol" aria-hidden="true" style={{ background: regionalIncomeGradient() }}>R$</span>
          <span>{regionalIncomeLabel} <small>Brasil · IBGE 2025</small></span><span className="layer-check" aria-hidden="true">{balanceLayer === regionalIncomeLayer ? '✓' : ''}</span>
        </button>
      </div>
      <p className="layer-note">Os sete índices nacionais são sintéticos, de 0 a 100, para quatro governos. Renda por UF usa observações do IBGE em reais por pessoa por mês; faixas de cor editoriais. Ausência de dados tem hachura própria.</p>
    </div>}
    {section === 'sound' && <div className="presentation-content">{audioControls}
      <p className="layer-note">A paisagem sonora acompanha a região e a luz local. Ative o som quando quiser ouvir.</p>
    </div>}
  </>;
}
