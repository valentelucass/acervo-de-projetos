import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ministryIds } from '../../core/native/bridge';
import type { Cabinet, Country } from '../../core/native/bridge';
import { CabinetPanel } from './cabinet-panel';
import { previewSnapshot } from '../../core/native/preview';

function fixture(): Country {
  const monthlyEffects = { balances: [.2, -.1, 0, 0, 0, 0, .3], treasury: -.08 };
  const cabinet: Cabinet = { synthetic: true, revision: '7', mandate: 'until_dismissed', monthlyEffects,
    ministries: ministryIds.map((id) => ({ id, name: id === 'economy' ? 'Economia' : id, minister: null,
      candidates: Array.from({ length: 3 }, (_, index) => ({ id: `${id}-${index}`, name: `Pessoa fictícia ${index}`,
        portraitKey: `minister-0${index + 1}`, style: 'Especialista', description: 'Perfil ilustrativo da campanha.',
        tradeOff: 'Qualificação com custo mensal.', fictional: true, monthlyEffects,
        appointment: { cost: 1, balanceEffects: [0, 0, 0, 0, 0, -.1, -.2], available: true, reason: '' } })),
      dismissal: { cost: 2, balanceEffects: [0, 0, 0, 0, 0, -.3, -.4], available: true, reason: '' } })) };
  return { ...structuredClone(previewSnapshot.countries[0]), cabinet };
}

function render(country?: Country, connected = true, busy = false) {
  return renderToStaticMarkup(<CabinetPanel country={country} month="12" connected={connected} busy={busy} onCommand={vi.fn()} />);
}

describe('cabinet panel', () => {
  it('offers nine ministries and three fictional candidates with separate immediate and monthly consequences', () => {
    const html = render(fixture());
    expect(html.match(/<option /g)).toHaveLength(9);
    expect(html.match(/class="cabinet-candidate"/g)).toHaveLength(3);
    expect(html).toContain('Personagens fictícios'); expect(html).toContain('Pasta vaga.');
    expect(html).toContain('Custo imediato: 1 u.'); expect(html).toContain('Efeitos por mês no cargo');
    expect(html).toContain('-0,08 u./mês'); expect(html).toContain('-0,2 pt.');
    expect(html).toContain('conserva o mês atual'); expect(html).toContain('permanecem até serem demitidos');
    expect(html).not.toContain('disabled=""');
  });

  it('keeps geographic-only countries and legacy hosts free of invented candidates', () => {
    const geographic = render(); expect(geographic).toContain('não possui governo simulado'); expect(geographic).not.toContain('<button');
    const legacy = render(previewSnapshot.countries[0]); expect(legacy).toContain('não está disponível'); expect(legacy).not.toContain('<button');
  });

  it.each([[false, false], [true, true]])('disables every mutation when connected=%s and busy=%s', (connected, busy) => {
    const html = render(fixture(), connected, busy);
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(3);
    expect(html).toContain(connected ? 'Aguardando a simulação' : 'Prévia visual');
  });

  it('uses native availability and its reason without recomputing affordability', () => {
    const country = fixture(); country.treasury = 999;
    country.cabinet!.ministries[0].candidates[0].appointment = { cost: 1, balanceEffects: [0, 0, 0, 0, 0, 0, 0], available: false, reason: 'Candidato indisponível nesta revisão.' };
    const html = render(country);
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(1);
    expect(html).toContain('Candidato indisponível nesta revisão.');
  });

  it.each([['minister-01', '0% 0%'], ['minister-04', '100% 0%'], ['minister-13', '0% 100%'], ['minister-16', '100% 100%']])(
    'selects the correct atlas frame for %s and retains initials underneath', (portraitKey, position) => {
      const country = fixture(); country.cabinet!.ministries[0].candidates[0].portraitKey = portraitKey;
      const html = render(country);
      expect(html).toContain(`background-position:${position}`); expect(html).toContain('background-size:400% 400%');
      expect(html).toContain('art/ministers/minister-portraits-v1.png'); expect(html).toContain('aria-label="Personagem fictício: Pessoa fictícia 0"');
      expect(html).toContain('<span aria-hidden="true">Pf</span>'); expect(html).not.toContain('art/portraits/');
    },
  );

  it('shows the incumbent, indefinite tenure, mandate problems and dismissal consequences', () => {
    const country = fixture(); const ministry = country.cabinet!.ministries[0]; const candidate = ministry.candidates[0];
    ministry.minister = { candidateId: candidate.id, name: candidate.name, portraitKey: candidate.portraitKey, style: candidate.style,
      description: candidate.description, tradeOff: candidate.tradeOff, appointedMonth: '5', monthsInOffice: '7', monthlyEffects: candidate.monthlyEffects,
      problems: [{ id: 'strain', title: 'Desgaste político', description: 'Perda gradual de articulação.', severity: 'serious',
        monthlyEffects: { balances: [0, 0, 0, 0, 0, -.1, -.2], treasury: 0 } }] };
    const html = render(country);
    expect(html).toContain('Desde o mês 5'); expect(html).toContain('7 meses no cargo · sem prazo fixo');
    expect(html).toContain('Grave · Desgaste político'); expect(html).toContain('Perda gradual de articulação.');
    expect(html).toContain('Custo imediato: 2 u.'); expect(html).toContain('Demitir Pessoa fictícia 0');
    expect(html).toContain('Substituir por Pessoa fictícia 1');
  });
});
