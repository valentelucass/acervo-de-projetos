export const countryPresentation: Record<string, { name: string; short: string; color: number; css: string }> = {
  BRA: { name: 'Brasil', short: 'BR', color: 0x54b8a5, css: '#54b8a5' },
  USA: { name: 'Estados Unidos', short: 'US', color: 0x749fc8, css: '#749fc8' },
  CAN: { name: 'Canadá', short: 'CA', color: 0xcf8e7f, css: '#cf8e7f' },
  CUB: { name: 'Cuba', short: 'CU', color: 0xd4b976, css: '#d4b976' },
};

const geographicCountryNames: Record<string, string> = {
  ABW: 'Aruba', AIA: 'Anguilla', ARG: 'Argentina', ATG: 'Antígua e Barbuda',
  BHS: 'Bahamas', BLM: 'São Bartolomeu', BLZ: 'Belize', BMU: 'Bermudas',
  BOL: 'Bolívia', BRA: 'Brasil', BRB: 'Barbados', CAN: 'Canadá', CHL: 'Chile',
  COL: 'Colômbia', CRI: 'Costa Rica', CUB: 'Cuba', CUW: 'Curaçao',
  CYM: 'Ilhas Cayman', DMA: 'Dominica', DOM: 'República Dominicana', ECU: 'Equador',
  FLK: 'Ilhas Falkland (Malvinas)', GRD: 'Granada', GRL: 'Groenlândia',
  GTM: 'Guatemala', GUY: 'Guiana', HND: 'Honduras', HTI: 'Haiti', JAM: 'Jamaica',
  KNA: 'São Cristóvão e Névis', LCA: 'Santa Lúcia', MAF: 'São Martinho',
  MEX: 'México', MSR: 'Montserrat', NIC: 'Nicarágua', PAN: 'Panamá',
  PER: 'Peru', PRI: 'Porto Rico', PRY: 'Paraguai', SLV: 'El Salvador',
  SPM: 'São Pedro e Miquelão', SUR: 'Suriname', SXM: 'Sint Maarten',
  TCA: 'Ilhas Turcas e Caicos', TTO: 'Trinidad e Tobago', URY: 'Uruguai',
  USA: 'Estados Unidos', VCT: 'São Vicente e Granadinas', VEN: 'Venezuela',
  VGB: 'Ilhas Virgens Britânicas', VIR: 'Ilhas Virgens Americanas',
};

export function countryDisplayName(code: string, fallback: string, namePt?: string): string {
  return namePt || geographicCountryNames[code] || fallback;
}

export const defaultMapLayerLabel = 'Terreno e fronteiras';

export const profiles = ['Potência global', 'País desenvolvido', 'Potência regional emergente', 'País menor'];

export const balanceLabels = [
  'Estabilidade econômica', 'Sustentabilidade fiscal', 'Condições de vida',
  'Saúde coletiva', 'Segurança pública', 'Coesão social', 'Governabilidade',
];

export const actionLabels: Record<string, string> = {
  wait: 'Preservar recursos', education: 'Investir em qualificação', health: 'Investir em saúde',
  fiscal_stabilization: 'Estabilizar as contas', development: 'Investir em desenvolvimento',
};

const knownDecisionReasons: Record<string, string> = {
  'Fund existing training capacity to gradually improve workforce qualification.':
    'Financiar a capacidade de formação existente para melhorar gradualmente a qualificação da força de trabalho.',
  'Improve public health because unmet care needs outweigh the other viable priorities.':
    'Investir em saúde porque as necessidades de atendimento têm mais peso que as outras prioridades viáveis.',
  'Fund fiscal administration to improve sustainability while preserving the budget constraint.':
    'Melhorar a administração fiscal para sustentar as contas, respeitando o orçamento disponível.',
  'Address economic and living-condition needs through a small development programme.':
    'Atender às necessidades da economia e das condições de vida com um pequeno programa de desenvolvimento.',
  'Preserve resources; no affordable investment has sufficient utility.':
    'Preservar recursos: nenhum investimento disponível no orçamento tem utilidade suficiente.',
};

// Presentation-only translation. Unknown native reasons remain visible verbatim.
export function decisionReasonText(reason: string): string {
  return knownDecisionReasons[reason] ?? reason;
}

export function balanceColor(value: number): number {
  const low = [201, 116, 108];
  const high = [77, 175, 158];
  const fraction = Math.max(0, Math.min(1, value / 100));
  const rgb = low.map((part, index) => Math.round(part + (high[index] - part) * fraction));
  return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
}

export function colorHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
