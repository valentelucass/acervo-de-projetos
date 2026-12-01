import { useState } from 'react';
import type { CabinetActionOption, CabinetEffects, CabinetMutationCommand, Country, MinisterProfile, MinistryId } from '../../core/native/bridge';
import { balanceLabels } from '../countries/country-presentation';
import './cabinet-panel.css';

const amount = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const delta = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

function Portrait({ profile }: { profile: MinisterProfile }) {
  const index = /^minister-(0[1-9]|1[0-6])$/.test(profile.portraitKey) ? Number(profile.portraitKey.slice(-2)) - 1 : -1;
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return <span className="cabinet-portrait" role="img" aria-label={`Personagem fictício: ${profile.name}`}>
    <span aria-hidden="true">{initials}</span>
    {index >= 0 && <span className="cabinet-portrait-atlas" aria-hidden="true" style={{
      backgroundImage: `url(${import.meta.env.BASE_URL}art/ministers/minister-portraits-v1.png)`,
      backgroundSize: '400% 400%', backgroundPosition: `${(index % 4) / 3 * 100}% ${Math.floor(index / 4) / 3 * 100}%`,
    }} />}
  </span>;
}

function Effects({ effects, monthly = false }: { effects: CabinetEffects; monthly?: boolean }) {
  const balances = effects.balances.map((value, index) => ({ value, label: balanceLabels[index] })).filter(({ value }) => value !== 0);
  if (!balances.length && effects.treasury === 0) return <p className="cabinet-muted">Sem alteração prevista.</p>;
  return <dl className="cabinet-effects">{balances.map(({ value, label }) => <div key={label}>
    <dt>{label}</dt><dd>{delta.format(value)} {monthly ? 'pt./mês' : 'pt.'}</dd>
  </div>)}{effects.treasury !== 0 && <div><dt>Recursos</dt><dd>{delta.format(effects.treasury)} {monthly ? 'u./mês' : 'u.'}</dd></div>}</dl>;
}

function ActionEffects({ option }: { option: CabinetActionOption }) {
  return <div className="cabinet-action-effects"><strong>Custo imediato: {amount.format(option.cost)} u.</strong>
    <Effects effects={{ balances: option.balanceEffects, treasury: 0 }} />
    {option.reason && <p className="cabinet-muted">{option.reason}</p>}
  </div>;
}

export interface CabinetPanelProps {
  country?: Country;
  month: string;
  connected: boolean;
  busy: boolean;
  onCommand(command: CabinetMutationCommand): void;
}

export function CabinetPanel({ country, month, connected, busy, onCommand }: CabinetPanelProps) {
  const [selectedId, setSelectedId] = useState<MinistryId>('economy');
  const cabinet = country?.cabinet;
  if (!country) return <section className="cabinet-panel" aria-label="Gabinete"><h3>Gabinete</h3>
    <p>Este território não possui governo simulado nesta campanha.</p></section>;
  if (!cabinet) return <section className="cabinet-panel" aria-label="Gabinete"><h3>Gabinete</h3>
    <p>O gabinete não está disponível nesta sessão.{!connected && ' Abra o aplicativo nativo para administrar o governo.'}</p></section>;
  const ministry = cabinet.ministries.find(({ id }) => id === selectedId) ?? cabinet.ministries[0];
  const minister = ministry.minister;
  const canAct = connected && !busy;
  const guarded = { countryCode: country.code, ministryId: ministry.id, expectedMonth: month, expectedCabinetRevision: cabinet.revision };
  return <section className="cabinet-panel" aria-label="Gabinete">
    <div className="cabinet-heading"><h3>Gabinete</h3><span>Personagens fictícios</span></div>
    <p className="cabinet-intro">Os perfis, custos e efeitos são valores da campanha. Ministros permanecem até serem demitidos.
      Nomear, substituir ou demitir aplica as consequências imediatas e conserva o mês atual.</p>
    {!connected && <p className="cabinet-status" role="status">Prévia visual. Abra o aplicativo nativo para alterar o gabinete.</p>}
    {busy && <p className="cabinet-status" role="status">Aguardando a simulação concluir a ação…</p>}
    <details className="cabinet-total"><summary>Efeitos mensais do gabinete</summary>
      <Effects effects={cabinet.monthlyEffects} monthly />
    </details>
    <label className="cabinet-ministry-select">Pasta
      <select value={ministry.id} onChange={(event) => setSelectedId(event.target.value as MinistryId)}>
        {cabinet.ministries.map((item) => <option key={item.id} value={item.id}>{item.name}{item.minister ? '' : ' · vaga'}</option>)}
      </select>
    </label>
    <article className="cabinet-incumbent" aria-label={`Titular de ${ministry.name}`}>
      {minister ? <><div className="cabinet-profile"><Portrait profile={minister} /><div><span className="cabinet-kicker">{ministry.name}</span>
        <h4>{minister.name}</h4><p>{minister.style}</p></div></div>
        <p className="cabinet-tenure">Desde o mês {minister.appointedMonth} · {minister.monthsInOffice} {minister.monthsInOffice === '1' ? 'mês' : 'meses'} no cargo · sem prazo fixo.</p>
        <p>{minister.description}</p><p className="cabinet-tradeoff">{minister.tradeOff}</p>
        <h5>Efeitos mensais</h5><Effects effects={minister.monthlyEffects} monthly />
        {minister.problems.length > 0 && <div className="cabinet-problems"><h5>Problemas do mandato</h5>
          {minister.problems.map((problem) => <div key={problem.id} className={`cabinet-problem ${problem.severity}`}>
            <strong>{problem.severity === 'serious' ? 'Grave' : 'Atenção'} · {problem.title}</strong><p>{problem.description}</p>
            <Effects effects={problem.monthlyEffects} monthly />
          </div>)}</div>}
        <h5>Consequências de demitir</h5><ActionEffects option={ministry.dismissal} />
        <button type="button" className="cabinet-dismiss" disabled={!canAct || !ministry.dismissal.available}
          onClick={() => { if (canAct && ministry.dismissal.available) onCommand({ ...guarded, command: 'cabinet.dismiss' }); }}>Demitir {minister.name}</button>
      </> : <><h4>{ministry.name}</h4><p className="cabinet-muted">Pasta vaga. Escolha um dos perfis abaixo para nomear um ministro.</p></>}
    </article>
    <h4 className="cabinet-candidates-title">{minister ? 'Candidatos para substituição' : 'Candidatos disponíveis'}</h4>
    <div className="cabinet-candidates">{ministry.candidates.map((candidate) => <article key={candidate.id} className="cabinet-candidate">
      <div className="cabinet-profile"><Portrait profile={candidate} /><div><h4>{candidate.name}</h4><p>{candidate.style}</p></div></div>
      <p>{candidate.description}</p><p className="cabinet-tradeoff">{candidate.tradeOff}</p>
      <h5>Efeitos por mês no cargo</h5><Effects effects={candidate.monthlyEffects} monthly />
      <h5>Consequências {minister ? 'da substituição' : 'da nomeação'}</h5><ActionEffects option={candidate.appointment} />
      <button type="button" disabled={!canAct || !candidate.appointment.available}
        onClick={() => { if (canAct && candidate.appointment.available) onCommand({ ...guarded, command: 'cabinet.appoint', candidateId: candidate.id }); }}>
        {minister ? 'Substituir por' : 'Nomear'} {candidate.name}
      </button>
    </article>)}</div>
  </section>;
}
