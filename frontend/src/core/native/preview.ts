import type { PolicyOption, Snapshot } from './bridge';

// Contract examples for the disconnected preview, never eligibility or state calculations.
// The connected snapshot replaces these costs/descriptions with the C++ options.
const previewPolicies: PolicyOption[] = [
  { policy: 'education', cost: 4, available: false,
    reason: 'Abra o aplicativo nativo para executar políticas.',
    description: 'Programa mensal de qualificação, com efeitos na economia e nas condições de vida.' },
  { policy: 'health', cost: 3, available: false,
    reason: 'Abra o aplicativo nativo para executar políticas.',
    description: 'Programa mensal de saúde coletiva e condições de vida.' },
  { policy: 'fiscal_stabilization', cost: 2, available: false,
    reason: 'Abra o aplicativo nativo para executar políticas.',
    description: 'Programa mensal de administração fiscal.' },
  { policy: 'development', cost: 5, available: false,
    reason: 'Abra o aplicativo nativo para executar políticas.',
    description: 'Programa mensal de desenvolvimento econômico e condições de vida.' },
];

// Display-only fixture. Never advanced, saved or used as a replacement simulation.
// These engineering values are entirely synthetic, including population and money.
export const previewSnapshot: Snapshot = {
  apiVersion: 1,
  synthetic: true,
  seed: '20261021',
  month: '0',
  memoryCount: 0,
  decisions: [],
  countries: [
    { code: 'BRA', name: 'Brazil', profile: 2, population: '12000000',
      balances: [55, 48, 52, 58, 50, 54, 60], treasury: 36, workforceShares: [.60, .25, .15],
      policyOptions: previewPolicies },
    { code: 'USA', name: 'United States', profile: 0, population: '18000000',
      balances: [72, 45, 68, 50, 65, 44, 58], treasury: 48, workforceShares: [.40, .35, .25],
      policyOptions: previewPolicies },
    { code: 'CAN', name: 'Canada', profile: 1, population: '6000000',
      balances: [70, 62, 72, 74, 78, 68, 72], treasury: 24, workforceShares: [.35, .35, .30],
      policyOptions: previewPolicies },
    { code: 'CUB', name: 'Cuba', profile: 3, population: '3000000',
      balances: [42, 40, 46, 60, 58, 55, 50], treasury: 12, workforceShares: [.55, .30, .15],
      policyOptions: previewPolicies },
  ],
};
