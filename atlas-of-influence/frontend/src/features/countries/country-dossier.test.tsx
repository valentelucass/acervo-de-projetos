import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { Country, Decision, PolicyOption } from '../../core/native/bridge';
import type { CountryCatalogEntry, CountryCatalogSource } from './country-catalog';
import { CountryDossier } from './country-dossier';
import type { CountrySection } from './country-dossier';
import { readCountryReference } from './country-reference';
import type { CountryFactualReference } from './country-reference';
import type { LeadershipReferenceEntry } from './leadership-reference';
import { readLeadershipReference } from './leadership-reference';

const references = readCountryReference(JSON.parse(readFileSync(new URL('../../../../assets/data/country-reference.json', import.meta.url), 'utf8')));
const leader: LeadershipReferenceEntry = {
  countryCode: 'BRA', name: 'Pessoa de teste', office: 'Cargo de teste', officeKind: 'head-of-state',
  consultedOn: '2026-10-22', verifiedAt: '2026-10-22', referenceOnly: true,
  verificationSources: [{ name: 'Fonte de verificação', url: 'https://example.com/office' }],
  photo: { file: 'assets/art/leaders/bra-test.jpg', imageUrl: 'https://example.com/image.jpg',
    sourcePageUrl: 'https://example.com/photo', author: 'Autoria de teste', licenseId: 'CC-BY-4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Atribuição da foto de teste',
    sha256: 'a'.repeat(64), width: 320, height: 400, mimeType: 'image/jpeg' },
};

const geography: CountryCatalogEntry = {
  code: 'BRA', name: 'Brazil', namePt: 'Brasil', capital: 'Brasília', region: 'Américas',
  flag: { status: 'available', file: 'flags/br.svg', alt: 'Bandeira do Brasil' },
  sourceIds: [],
};
const education: PolicyOption = {
  policy: 'education', cost: 4, available: true, reason: 'Disponível neste mês.',
  description: 'Formação técnica e superior com efeito gradual.',
};
const country: Country = {
  code: 'BRA', name: 'Brazil', profile: 2, population: '12000000', treasury: 36,
  balances: [55, 48, 52, 58, 50, 54, 60], workforceShares: [.6, .25, .15],
  policyOptions: [education],
};

interface RenderOptions {
  country?: Country;
  geography?: CountryCatalogEntry;
  connected?: boolean;
  busy?: boolean;
  decision?: Decision;
  sources?: CountryCatalogSource[];
  factualReference?: CountryFactualReference;
  onSection?: (section: CountrySection) => void;
  cabinetContent?: ReactNode;
  leadershipReference?: LeadershipReferenceEntry;
}

const unavailableScenarios: [string, RenderOptions][] = [
  ['disconnected', { connected: false, country }],
  ['busy', { connected: true, busy: true, country }],
  ['unavailable', { connected: true, country: { ...country, policyOptions: [{ ...education, available: false, reason: 'Orçamento insuficiente.' }] } }],
];

function render(section: CountrySection, options: RenderOptions = {}) {
  return renderToStaticMarkup(<CountryDossier geography={options.geography ?? geography}
    country={options.country} section={section} decision={options.decision} sources={options.sources}
    factualReference={options.factualReference} onSection={options.onSection}
    cabinetContent={options.cabinetContent}
    leadershipReference={options.leadershipReference}
    connected={options.connected ?? false} busy={options.busy ?? false}
    activeLayer={null} onLayer={vi.fn()} onApplyPolicy={vi.fn()} onClose={vi.fn()} onExplore={vi.fn()} />);
}

describe('country dossier', () => {
  it('shows the documented Brazilian population first and keeps campaign figures inside a closed synthetic section', () => {
    const html = render('overview', { country, factualReference: references.byCode.get('BRA') });
    expect(html).toContain('212.812.405');
    expect(html).toContain('habitantes · <time>2025</time>');
    expect(html).toContain('https://data.worldbank.org/indicator/SP.POP.TOTL');
    expect(html).toContain('Banco Mundial · WDI');
    const campaignStart = html.indexOf('<details class="dossier-campaign">');
    expect(campaignStart).toBeGreaterThan(html.indexOf('212.812.405'));
    expect(html.slice(0, campaignStart)).not.toContain('População simulada');
    expect(html.slice(campaignStart)).toContain('Dados sintéticos');
    expect(html.slice(campaignStart)).toContain('População simulada');
    expect(html).not.toMatch(/<details[^>]*class="dossier-campaign"[^>]*open/);
  });

  it('shows facts for countries beyond the four simulations and preserves individual reference years', () => {
    const mexico = render('population', { geography: { ...geography, code: 'MEX' }, factualReference: references.byCode.get('MEX') });
    expect(mexico).toContain(new Intl.NumberFormat('pt-BR').format(references.byCode.get('MEX')!.population!.value));
    expect(mexico).not.toContain('População simulada');
    expect(mexico).not.toContain('Campanha de demonstração');
    const cuba = render('economy', { geography: { ...geography, code: 'CUB' }, factualReference: references.byCode.get('CUB') });
    expect(cuba).toContain('<time>2020</time>');
    expect(cuba).toContain('US$ correntes por habitante');
    expect(cuba).not.toContain('<time>2025</time>');
    expect(cuba).toContain('não representa salário');
  });

  it('does not replace missing facts with campaign numbers or a different country reference', () => {
    const missing = render('overview', { country });
    expect(missing).toContain('Sem dado disponível');
    expect(missing.slice(0, missing.indexOf('<details class="dossier-campaign">'))).not.toContain('12 mi');
    const mismatched = render('population', { geography: { ...geography, code: 'TWN' }, factualReference: references.byCode.get('BRA') });
    expect(mismatched).toContain('Sem dado disponível');
    expect(mismatched).not.toContain('212.812.405');
    const virginIslands = render('economy', { geography: { ...geography, code: 'VGB' }, factualReference: references.byCode.get('VGB') });
    expect(virginIslands).toContain('Sem dado disponível');
    expect(virginIslands).not.toContain('>0<');
  });

  it('offers six accessible subjects inside the dossier while preserving the active section', () => {
    const html = render('population', { onSection: vi.fn() });
    expect(html).toContain('aria-label="Assuntos do país"');
    const navigation = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect(navigation.match(/<button/g)).toHaveLength(6);
    expect(navigation).toContain('aria-current="page">População');
    expect(html).toContain('role="region" aria-labelledby="country-section-title"');
    expect(html).toContain('aria-label="Fechar painel do país"');
  });

  it('preserves coastal exploration and shows the factual surface area with its own source year', () => {
    const html = render('territory', { factualReference: references.byCode.get('BRA') });
    expect(html).toContain('Explorar litoral de Santos');
    expect(html).toContain('São Paulo');
    expect(html).toContain('Brasília');
    expect(html).toContain('Recife');
    expect(html).toContain('8.510.420');
    expect(html).toContain('km² · <time>2024</time>');
    expect(html).toContain('AG.SRF.TOTL.K2');
  });

  it('explains omitted observations and source qualifications without exposing internal metadata paths', () => {
    const html = render('overview', { geography: { ...geography, code: 'CAN' }, factualReference: references.byCode.get('CAN') });
    expect(html).toContain('Sem dado disponível');
    expect(html).toContain('divergência de escopo entre fontes oficiais');
    expect(html).toContain('Nota da fonte: Preliminary.');
    expect(html).not.toContain('provenance.qualityExclusions');
  });

  it('places an integrated cabinet only in the government section before policy actions', () => {
    const options = { country, factualReference: references.byCode.get('BRA'), cabinetContent: <section>Gabinete da campanha</section> };
    const html = render('development', options);
    const header = html.slice(0, html.indexOf('</header>'));
    expect(header).toContain('Governo da campanha');
    expect(header).not.toContain('Dados de referência');
    expect(html).toContain('Gabinete da campanha');
    expect(html.indexOf('Gabinete da campanha')).toBeLessThan(html.indexOf('Políticas de governo'));
    expect(render('overview', options)).not.toContain('Gabinete da campanha');
    for (const section of ['overview', 'economy', 'population', 'territory'] as const) {
      const factual = render(section, options);
      expect(factual.slice(0, factual.indexOf('</header>'))).toContain('Dados de referência');
    }
  });

  it('shows a dated leader and locally packaged photograph with verification and attribution apart from campaign data', () => {
    const html = render('overview', { country, factualReference: references.byCode.get('BRA'), leadershipReference: leader });
    expect(html).toContain('Liderança de referência');
    expect(html).toContain('Pessoa de teste');
    expect(html).toContain('Cargo de teste');
    expect(html).toContain('Referência consultada em');
    expect(html).toContain('22/10/2026');
    expect(html).toContain(`${import.meta.env.BASE_URL}art/leaders/bra-test.jpg`);
    expect(html).not.toContain('src="https://example.com/image.jpg"');
    expect(html).toContain('https://example.com/office');
    expect(html).toContain('Atribuição da foto de teste');
    expect(html).toContain('https://creativecommons.org/licenses/by/4.0/');
    expect(html.indexOf('212.812.405')).toBeLessThan(html.indexOf('Pessoa de teste'));
    expect(html.indexOf('Pessoa de teste')).toBeLessThan(html.indexOf('<details class="dossier-campaign">'));
  });

  it('retains a sourced leader without a portrait and hides mismatched or out-of-section leadership', () => {
    const html = render('overview', { leadershipReference: { ...leader, photo: null } });
    expect(html).toContain('Foto de Pessoa de teste indisponível');
    expect(html).toContain('https://example.com/office');
    expect(html).not.toContain('<img class="dossier-leader-photo"');
    expect(render('overview', { geography: { ...geography, code: 'CAN' }, leadershipReference: leader })).not.toContain('Pessoa de teste');
    expect(render('development', { country, leadershipReference: leader })).not.toContain('Pessoa de teste');
  });

  it('presents the delivered factual leader outside the four simulated countries without adding a campaign', () => {
    const leaders = readLeadershipReference(JSON.parse(readFileSync(new URL('../../../../assets/data/leadership-reference.json', import.meta.url), 'utf8')));
    const reference = leaders.byCode.get('CHN')!;
    const html = render('overview', { geography: { ...geography, code: 'CHN', name: 'China', namePt: 'China' },
      factualReference: references.byCode.get('CHN'), leadershipReference: reference });
    expect(html).toContain(reference.name);
    expect(html).toContain(reference.office);
    expect(html).toContain(reference.photo!.attribution.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
    expect(html).toContain('Banco Mundial · WDI');
    expect(html).not.toContain('Campanha de demonstração');
  });

  it('presents geographic-only areas without invented simulation values or policies', () => {
    const html = render('overview', { geography: { ...geography, code: 'MEX', name: 'Mexico', namePt: 'México', capital: 'Cidade do México' } });
    expect(html).toContain('Cidade do México');
    expect(html).toContain('Catálogo geográfico');
    expect(html).toContain('Exploração geográfica');
    expect(html).not.toContain('Recursos disponíveis');
    expect(html).not.toContain('População simulada');
    expect(html).not.toContain('Aplicar e avançar mês');
  });

  it('offers the authoritative policy cost and explicitly states that applying advances the world', () => {
    const html = render('development', { country, connected: true });
    expect(html).toContain(education.description);
    expect(html).toContain('4<small> u.</small>');
    expect(html).toContain('o mês avança e os outros países tomam suas próprias decisões');
    expect(html).toContain('Aplicar e avançar mês');
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });

  it.each(unavailableScenarios)('blocks policy submission when %s', (scenario, options) => {
    const html = render('development', options);
    expect(html).toMatch(/<button[^>]*disabled/);
    if (scenario === 'unavailable') expect(html).toContain('Orçamento insuficiente.');
  });

  it('does not invent policy options when an older host omits them', () => {
    const html = render('development', { connected: true, country: { ...country, policyOptions: undefined } });
    expect(html).toContain('As opções de governo não estão disponíveis nesta sessão.');
    expect(html).not.toContain('Aplicar e avançar mês');
  });

  it('distinguishes the player decision from AI in the resulting snapshot', () => {
    const html = render('development', { country, connected: true, decision: {
      countryCode: 'BRA', action: 'education', reason: 'Prioridade escolhida pelo jogador.',
      utility: 0, source: 'player', cost: 4,
    } });
    expect(html).toContain('Sua última decisão');
    expect(html).toContain('Prioridade escolhida pelo jogador.');
    expect(html).toContain('Cenário sintético.');
  });

  it('shows the area reference year and only sources assigned to this geography', () => {
    const source: CountryCatalogSource = {
      id: 'ibge-area', name: 'IBGE — Países', url: 'https://servicodados.ibge.gov.br/api/docs/paises',
      snapshotDate: '2026-10-21', referenceDate: '2024', license: 'Referência de teste',
      sha256: 'a'.repeat(64), bytes: 1,
    };
    const html = render('territory', {
      geography: { ...geography, areaKm2: 8_510_000, areaReferenceYear: 2024, sourceIds: [source.id] },
      sources: [source, { ...source, id: 'other', name: 'Fonte de outro território' }],
    });
    expect(html).toContain('Área (2024)');
    expect(html).toContain('8.510.000 km²');
    expect(html).toContain('IBGE — Países');
    expect(html).toContain('Consulta: 2026-10-21');
    expect(html).toContain('Referência: 2024');
    expect(html).not.toContain('Fonte de outro território');
  });
});
