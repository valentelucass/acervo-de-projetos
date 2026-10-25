import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Country, Decision, PolicyAction } from '../../core/native/bridge';
import { CountryFlag } from './country-flag';
import type { CountryCatalogEntry, CountryCatalogSource } from './country-catalog';
import type { CountryFactualReference, CountryReferenceMetric, CountryReferenceObservation } from './country-reference';
import { leadershipPhotoUrl } from './leadership-reference';
import type { LeadershipReferenceEntry } from './leadership-reference';
import {
  actionLabels, balanceColor, balanceLabels, colorHex, countryDisplayName,
  countryPresentation, decisionReasonText,
} from './country-presentation';
import './country-dossier.css';

export type { CountryFactualReference } from './country-reference';
export type { LeadershipReferenceEntry } from './leadership-reference';

export type CountrySection = 'overview' | 'economy' | 'population' | 'development' | 'territory' | 'relations';
export type GovernmentPolicy = PolicyAction;
export type ExploreCity = 'santos' | 'sao-paulo' | 'brasilia' | 'recife';

export const countrySectionLabels: Record<CountrySection, string> = {
  overview: 'Visão geral', economy: 'Economia', population: 'População',
  development: 'Desenvolvimento', territory: 'Território', relations: 'Relações',
};

interface CountryDossierProps {
  geography: CountryCatalogEntry;
  sources?: readonly CountryCatalogSource[];
  factualReference?: CountryFactualReference;
  leadershipReference?: LeadershipReferenceEntry;
  cabinetContent?: ReactNode;
  country?: Country;
  decision?: Decision;
  section: CountrySection;
  connected: boolean;
  busy: boolean;
  onClose(): void;
  onSection?(section: CountrySection): void;
  onExplore(city: ExploreCity): void;
  activeLayer: number | null;
  onLayer(layer: number | null): void;
  onApplyPolicy(policy: GovernmentPolicy): void;
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const precise = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const compactMoney = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 2 });
const referenceLabels: Record<CountryReferenceMetric, string> = {
  population: 'População', gdp: 'PIB nominal', gdpPerCapita: 'PIB por habitante', area: 'Área de superfície',
};
const referenceUnits: Record<CountryReferenceMetric, string> = {
  population: 'habitantes', gdp: 'US$ correntes', gdpPerCapita: 'US$ correntes por habitante', area: 'km²',
};

function Section({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return <section className="dossier-section"><div className="dossier-section-heading"><h3>{title}</h3>{detail && <span>{detail}</span>}</div>{children}</section>;
}

function ReferenceValue({ metric, observation, note }: { metric: CountryReferenceMetric; observation?: CountryReferenceObservation | null; note?: string }) {
  const value = observation ? (metric === 'population' ? whole : metric === 'gdp' ? compactMoney : precise).format(observation.value) : undefined;
  return <div className={`dossier-reference-value dossier-reference-${metric}`}>
    <dt>{referenceLabels[metric]}</dt>
    <dd>{observation ? <><strong title={`${precise.format(observation.value)} ${referenceUnits[metric]}`}>{value}</strong>
      <span className="dossier-reference-unit">{referenceUnits[metric]} · <time>{observation.year}</time></span>
      <a href={observation.indicatorUrl} target="_blank" rel="noreferrer" className="dossier-reference-source" aria-label={`Fonte de ${referenceLabels[metric]}, ${observation.year}: ${observation.source.name}`}>{observation.source.id === 'world-bank-wdi' ? 'Banco Mundial · WDI' : observation.source.name}</a>
      {observation.footnote && <span className="dossier-reference-footnote">Nota da fonte: {observation.footnote}</span>}</>
      : <span className="dossier-reference-missing">Sem dado disponível</span>}
      {note && <span className="dossier-reference-footnote">{note.replace('; ver provenance.qualityExclusions.', '.')}</span>}
    </dd>
  </div>;
}

function ReferenceMetrics({ reference, metrics, title = 'Dados de referência' }: {
  reference?: CountryFactualReference; metrics: readonly CountryReferenceMetric[]; title?: string;
}) {
  return <Section title={title}>
    <dl className="dossier-reference-grid">{metrics.map((metric) => <ReferenceValue key={metric} metric={metric} observation={reference?.[metric]} note={reference?.metricNotes?.[metric]} />)}</dl>
    {!reference && <p className="dossier-muted">Não há observações disponíveis para este território no catálogo local. Ausência de dado não significa zero.</p>}
    {reference?.codeNote && <p className="dossier-muted">{reference.codeNote}</p>}
  </Section>;
}

function ReferenceMethod({ reference }: { reference?: CountryFactualReference }) {
  if (!reference) return null;
  const available = (Object.keys(referenceLabels) as CountryReferenceMetric[]).filter((key) => reference[key]);
  if (!available.length) return null;
  const source = reference[available[0]]!.source;
  return <details className="dossier-reference-method"><summary>Fontes e método</summary>
    <p>Última observação disponível de cada indicador. Os anos podem diferir; o ano aparece junto ao valor. Consulta do catálogo: {reference.collectedAt.slice(0, 10)}.</p>
    <p><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a> · <a href={source.licenseUrl} target="_blank" rel="noreferrer">{source.license}</a></p>
    {available.map((key) => <p key={key}><strong>{referenceLabels[key]}:</strong> {reference[key]!.description}</p>)}
    <p>Valores estatísticos documentados, independentes da campanha.</p>
  </details>;
}

function Campaign({ children }: { children: ReactNode }) {
  return <details className="dossier-campaign"><summary><strong>Campanha de demonstração</strong><span>Dados sintéticos</span></summary>
    <p className="dossier-disclaimer">Cenário sintético. População, recursos e indicadores abaixo são valores de jogo e não representam dados reais do país.</p>
    {children}
  </details>;
}

function LeaderPortrait({ reference }: { reference: LeadershipReferenceEntry }) {
  const [failed, setFailed] = useState(false);
  const url = leadershipPhotoUrl(reference.photo);
  return url && !failed ? <img className="dossier-leader-photo" src={url} alt={`Retrato de ${reference.name}`}
    width={reference.photo!.width} height={reference.photo!.height} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    : <div className="dossier-leader-photo is-missing" role="img" aria-label={`Foto de ${reference.name} indisponível`}><span aria-hidden="true">—</span></div>;
}

function LeadershipSummary({ reference }: { reference?: LeadershipReferenceEntry }) {
  if (!reference) return null;
  const consultedOn = reference.consultedOn.split('-').reverse().join('/');
  return <section className="dossier-leadership" aria-label="Liderança de referência">
    <div className="dossier-leader-identity"><LeaderPortrait key={`${reference.countryCode}:${reference.photo?.file ?? 'missing'}`} reference={reference} />
      <div><span>Liderança de referência</span><h3>{reference.name}</h3><p>{reference.office}</p>
        <small>Referência consultada em <time dateTime={reference.consultedOn}>{consultedOn}</time></small></div>
    </div>
    <details className="dossier-leader-sources"><summary>Fonte e créditos</summary>
      <p>Cargo verificado em {reference.verifiedAt.slice(0, 10).split('-').reverse().join('/')}. Referência documental independente do gabinete fictício da campanha.</p>
      <ul>{reference.verificationSources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a></li>)}</ul>
      {reference.photo && <><p>{reference.photo.attribution}</p><p>Foto: {reference.photo.author} · <a href={reference.photo.licenseUrl} target="_blank" rel="noreferrer">{reference.photo.licenseId}</a></p>
        <a href={reference.photo.sourcePageUrl} target="_blank" rel="noreferrer">Origem da fotografia</a></>}
    </details>
  </section>;
}

function GeographicFacts({ geography, compact: compactFacts = false, includeArea = true }: { geography: CountryCatalogEntry; compact?: boolean; includeArea?: boolean }) {
  const facts = compactFacts ? [
    ['Capital', geography.capital],
    ['Região', geography.subregion ?? geography.region],
  ] : [
    ['Capital', geography.capital],
    ['Região', geography.region],
    ['Sub-região', geography.subregion],
    [geography.areaReferenceYear ? `Área (${geography.areaReferenceYear})` : 'Área de referência', !includeArea || geography.areaKm2 === undefined ? undefined : `${whole.format(geography.areaKm2)} km²`],
    ['Idiomas', geography.languages?.join(', ')],
    ['Moedas', geography.currencies?.join(', ')],
    ['Situação territorial', geography.status],
    ['Soberania de referência', geography.sovereignty],
  ];
  const knownFacts = facts.filter((fact): fact is [string, string] => !!fact[1]);
  if (knownFacts.length === 0) return <p className="dossier-copy">As informações disponíveis para esta área estão sendo documentadas. O território permanece disponível para exploração no mapa.</p>;
  return <dl className="dossier-facts">{knownFacts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function SimulationUnavailable({ subject }: { subject: string }) {
  return <div className="dossier-callout"><strong>Exploração geográfica</strong><p>{subject} ainda não faz parte da simulação deste país ou território. Os quatro casos de governo disponíveis são Brasil, Estados Unidos, Canadá e Cuba.</p></div>;
}

function Balances({ country, indices, activeLayer, onLayer }: {
  country: Country; indices: readonly number[]; activeLayer: number | null; onLayer(layer: number | null): void;
}) {
  return <div className="dossier-balances">{indices.map((index) => {
    const value = country.balances[index];
    const selected = activeLayer === index;
    return <button key={index} className={`dossier-balance${selected ? ' is-active' : ''}`} aria-pressed={selected}
      title={`Mostrar ${balanceLabels[index].toLocaleLowerCase('pt-BR')} no mapa`}
      onClick={() => onLayer(selected ? null : index)}>
      <span className="dossier-balance-title"><span>{balanceLabels[index]}</span><strong>{decimal.format(value)}</strong></span>
      <span className="dossier-balance-track"><span style={{ width: `${value}%`, background: colorHex(balanceColor(value)) }} /></span>
    </button>;
  })}</div>;
}

function DecisionSummary({ decision, connected }: { decision?: Decision; connected: boolean }) {
  return <Section title={decision?.source === 'player' ? 'Sua última decisão' : 'Última prioridade do governo'} detail={decision?.source === 'player' ? 'Jogador' : 'IA local'}>
    {decision ? <><div className="dossier-decision-title"><strong>{actionLabels[decision.action] ?? decision.action}</strong>{decision.cost !== undefined && <span>{decimal.format(decision.cost)} u.</span>}</div><p className="dossier-copy">{decisionReasonText(decision.reason)}</p></>
      : <p className="dossier-copy">{connected ? 'Avance um mês ou escolha uma política de desenvolvimento para acompanhar as decisões deste governo.' : 'As decisões de governo ficam disponíveis no aplicativo desktop.'}</p>}
  </Section>;
}

function PopulationSummary({ country }: { country: Country }) {
  return <>
    <div className="dossier-stat"><span>População simulada</span><strong>{compact.format(BigInt(country.population))}</strong><small>Valor do cenário de demonstração</small></div>
    <Section title="Qualificação do trabalho">
      <p className="dossier-copy">Distribuição agregada da força de trabalho na campanha.</p>
      <div className="dossier-workforce-track" role="img" aria-label={country.workforceShares.map((share, index) => `${['Básica', 'Técnica', 'Superior'][index]}: ${percent.format(share)}`).join('; ')}>
        {country.workforceShares.map((share, index) => <span key={index} className={`dossier-qualification-${index}`} style={{ width: `${share * 100}%` }} />)}
      </div>
      <dl className="dossier-workforce-legend">{['Básica', 'Técnica', 'Superior'].map((label, index) => <div key={label}><dt><i className={`dossier-qualification-${index}`} />{label}</dt><dd>{percent.format(country.workforceShares[index])}</dd></div>)}</dl>
    </Section>
  </>;
}

function Development({ country, connected, busy, onApplyPolicy }: {
  country: Country; connected: boolean; busy: boolean; onApplyPolicy(policy: GovernmentPolicy): void;
}) {
  const options = country.policyOptions;
  return <>
    <Section title="Políticas de governo" detail={`${decimal.format(country.treasury)} u. disponíveis`}>
      <p className="dossier-copy">Escolha uma prioridade para este mês. Ao aplicá-la, o mês avança e os outros países tomam suas próprias decisões.</p>
      {!connected && <p className="dossier-inline-note">Abra o aplicativo desktop para aplicar políticas nesta campanha.</p>}
      {!options?.length && <p className="dossier-inline-note">As opções de governo não estão disponíveis nesta sessão.</p>}
      <div className="dossier-policies">{options?.map((option) => <article key={option.policy} className="dossier-policy">
        <div className="dossier-policy-heading"><h4>{actionLabels[option.policy] ?? option.policy}</h4><span>{decimal.format(option.cost)}<small> u.</small></span></div>
        <p>{option.description}</p>
        {!option.available && <p className="dossier-policy-reason">{option.reason}</p>}
        <button disabled={!connected || busy || !option.available}
          aria-label={`${actionLabels[option.policy] ?? option.policy} — aplicar e avançar mês`}
          title={!connected ? 'Disponível no aplicativo desktop' : !option.available ? option.reason : undefined}
          onClick={() => onApplyPolicy(option.policy)}>{busy ? 'Processando…' : 'Aplicar e avançar mês'}<span aria-hidden="true">→</span></button>
      </article>)}</div>
    </Section>
  </>;
}

function Territory({ geography, sources, reference, onExplore }: { geography: CountryCatalogEntry; sources?: readonly CountryCatalogSource[]; reference?: CountryFactualReference; onExplore(city: ExploreCity): void }) {
  const references = sources?.filter((source) => geography.sourceIds.includes(source.id));
  return <>
    {geography.code === 'BRA' && <Section title="Explorar cidades"><p className="dossier-copy">Aproxime a composição de cada cidade no mapa.</p><div className="dossier-destinations">
      <button onClick={() => onExplore('santos')}>Explorar litoral de Santos<span aria-hidden="true">↗</span></button>
      <div><button onClick={() => onExplore('sao-paulo')}>São Paulo</button><button onClick={() => onExplore('brasilia')}>Brasília</button><button onClick={() => onExplore('recife')}>Recife</button></div>
    </div><p className="dossier-muted">Construções e ruas são composições ilustrativas.</p></Section>}
    {(reference || geography.areaKm2 === undefined) && <ReferenceMetrics reference={reference} metrics={['area']} title="Dimensão do território" />}
    <Section title="Referência geográfica"><GeographicFacts geography={geography} includeArea={!reference?.area} /></Section>
    {!!geography.notes?.length && <Section title="Sobre este território"><ul className="dossier-notes">{geography.notes.map((note) => <li key={note}>{note}</li>)}</ul></Section>}
    <div className="dossier-source-note"><strong>Dados de referência</strong><p>As informações geográficas pertencem ao catálogo documentado e são independentes dos valores da campanha.</p>{!!references?.length && <details className="dossier-sources"><summary>Fontes e datas do catálogo</summary>{references.map((source) => <div key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>{source.version && <span>Versão {source.version}</span>}<span>Consulta: {source.snapshotDate}</span>{source.referenceDate && <span>Referência: {source.referenceDate}</span>}</div>)}</details>}</div>
  </>;
}

export function CountryDossier({ geography, sources, factualReference, leadershipReference, cabinetContent, country, decision, section, connected, busy, onClose, onSection, onExplore, activeLayer, onLayer, onApplyPolicy }: CountryDossierProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const name = countryDisplayName(geography.code, geography.name, geography.namePt);
  const presentation = countryPresentation[geography.code];
  const reference = factualReference?.code === geography.code ? factualReference : undefined;
  const contextLabel = section === 'development' && country ? 'Governo da campanha' : reference ? 'Dados de referência' : 'Catálogo geográfico';
  const leadership = leadershipReference?.countryCode === geography.code && leadershipReference.referenceOnly ? leadershipReference : undefined;
  const balancesProps = { country: country!, activeLayer, onLayer };
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [geography.code]);
  useEffect(() => {
    navigation.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [geography.code, section]);
  return <aside className="country-dossier" role="dialog" aria-modal="false" aria-labelledby="country-title"
    style={{ '--dossier-accent': presentation?.css ?? '#c6b580' } as CSSProperties}>
    <header className="dossier-header"><div className="dossier-header-meta"><span>{geography.code}</span><span>{contextLabel}</span></div><button className="dossier-close" aria-label="Fechar painel do país" onClick={onClose}>×</button>
      <div className="dossier-identity"><CountryFlag code={geography.code} country={geography} className="dossier-flag" decorative /><div><h2 id="country-title" ref={heading} tabIndex={-1}>{name}</h2><p>{geography.subregion ?? geography.region ?? 'País ou território'}</p></div></div>
      <div className={onSection ? 'sr-only' : 'dossier-current-section'} id="country-section-title">{countrySectionLabels[section]}</div>
    </header>
    {onSection && <nav ref={navigation} className="dossier-navigation" aria-label="Assuntos do país">{(Object.keys(countrySectionLabels) as CountrySection[]).map((key) => <button key={key} type="button" aria-current={section === key ? 'page' : undefined} onClick={() => onSection(key)}>{countrySectionLabels[key]}</button>)}</nav>}
    <div className="dossier-body" role="region" aria-labelledby="country-section-title" key={`${geography.code}:${section}`}>
      {section === 'overview' && <><ReferenceMetrics reference={reference} metrics={['population', 'gdp', 'gdpPerCapita', 'area']} />
        <LeadershipSummary reference={leadership} />
        <Section title="Conheça o território"><GeographicFacts geography={geography} compact /></Section><ReferenceMethod reference={reference} />
        {country ? <Campaign><div className="dossier-stat-pair"><div><span>População simulada</span><strong>{compact.format(BigInt(country.population))}</strong></div><div><span>Recursos disponíveis</span><strong>{decimal.format(country.treasury)}<small> u.</small></strong></div></div><Section title="Balanças internas" detail="0 — 100"><Balances {...balancesProps} indices={[0, 1, 2, 3, 4, 5, 6]} /><p className="dossier-muted">Selecione um indicador para destacá-lo no mapa.</p></Section><DecisionSummary decision={decision} connected={connected} /></Campaign>
          : <SimulationUnavailable subject="O governo" />}</>}
      {section === 'economy' && <><ReferenceMetrics reference={reference} metrics={['gdp', 'gdpPerCapita']} title="Economia de referência" />
        <p className="dossier-context-note">PIB por habitante não representa salário ou renda domiciliar. Cada indicador conserva seu próprio ano de referência.</p>
        <Section title="Referência monetária"><p className="dossier-copy">{geography.currencies?.length ? geography.currencies.join(', ') : 'Moedas ainda não documentadas neste catálogo.'}</p></Section>
        {country ? <Campaign><div className="dossier-stat"><span>Recursos disponíveis</span><strong>{decimal.format(country.treasury)}<small> u.</small></strong><small>Orçamento disponível para políticas de governo</small></div><Section title="Situação econômica" detail="0 — 100"><Balances {...balancesProps} indices={[0, 1]} /></Section><Section title="Escolhas de governo"><p className="dossier-copy">Os investimentos usam o orçamento disponível. Compare custos e prioridades em Desenvolvimento antes de avançar o mês.</p></Section></Campaign>
          : <SimulationUnavailable subject="A economia" />}</>}
      {section === 'population' && <><ReferenceMetrics reference={reference} metrics={['population']} title="População de referência" />
        <Section title="Idiomas de referência"><p className="dossier-copy">{geography.languages?.length ? geography.languages.join(', ') : 'Idiomas ainda não documentados neste catálogo.'}</p></Section>
        {country ? <Campaign><PopulationSummary country={country} /><Section title="Condições da população" detail="0 — 100"><Balances {...balancesProps} indices={[2, 3, 4, 5]} /></Section></Campaign>
          : <SimulationUnavailable subject="A população" />}</>}
      {section === 'development' && (country ? <><div className="dossier-campaign-heading"><strong>Campanha de demonstração</strong><p>Cenário sintético. Recursos, custos e efeitos pertencem à simulação.</p></div>{cabinetContent}<Development country={country} connected={connected} busy={busy} onApplyPolicy={onApplyPolicy} /><DecisionSummary decision={decision} connected={connected} /></> : <SimulationUnavailable subject="O desenvolvimento" />)}
      {section === 'territory' && <Territory geography={geography} sources={sources} reference={reference} onExplore={onExplore} />}
      {section === 'relations' && <><Section title="Contexto territorial"><dl className="dossier-facts"><div><dt>Região</dt><dd>{geography.subregion ?? geography.region ?? 'Ainda não documentada'}</dd></div>{geography.sovereignty && <div><dt>Soberania de referência</dt><dd>{geography.sovereignty}</dd></div>}{geography.status && <div><dt>Situação territorial</dt><dd>{geography.status}</dd></div>}</dl></Section><div className="dossier-callout"><strong>Diplomacia em construção</strong><p>Acordos, comércio entre países e crises diplomáticas ainda não participam desta versão da simulação. Esta área reúne o contexto territorial disponível.</p></div></>}
    </div>
  </aside>;
}
