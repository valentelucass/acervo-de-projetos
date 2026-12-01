export const API_VERSION = 1 as const;

export type CommandName = 'get_snapshot' | 'advance_month' | 'save' | 'load';
const policyActions = ['education', 'health', 'fiscal_stabilization', 'development'] as const;
export type PolicyAction = typeof policyActions[number];
export interface PolicyCommand {
  command: 'apply_policy';
  countryCode: string;
  policy: PolicyAction;
  expectedMonth: string;
}
export const ministryIds = ['economy', 'finance', 'infrastructure', 'industry', 'education', 'health', 'security', 'defense', 'foreign_affairs'] as const;
export type MinistryId = typeof ministryIds[number];
export interface CabinetCandidatesCommand {
  command: 'cabinet.candidates';
  countryCode: string;
  ministryId: MinistryId;
}
export interface CabinetDismissCommand {
  command: 'cabinet.dismiss';
  countryCode: string;
  ministryId: MinistryId;
  expectedMonth: string;
  expectedCabinetRevision: string;
}
export interface CabinetAppointCommand extends Omit<CabinetDismissCommand, 'command'> {
  command: 'cabinet.appoint';
  candidateId: string;
}
export type CabinetMutationCommand = CabinetAppointCommand | CabinetDismissCommand;
export type CommandInput = CommandName | PolicyCommand | CabinetCandidatesCommand | CabinetMutationCommand;
export type NativeRequest =
  | { apiVersion: typeof API_VERSION; command: CommandName }
  | ((PolicyCommand | CabinetCandidatesCommand | CabinetMutationCommand) & { apiVersion: typeof API_VERSION });
export type NativeTransport = (request: NativeRequest) => Promise<unknown>;

export interface PolicyOption {
  policy: PolicyAction;
  cost: number;
  available: boolean;
  reason: string;
  description: string;
}

export interface CabinetEffects { balances: number[]; treasury: number }
export interface CabinetActionOption { cost: number; balanceEffects: number[]; available: boolean; reason: string }
export interface MinisterProblem {
  id: string; title: string; description: string; severity: 'attention' | 'serious'; monthlyEffects: CabinetEffects;
}
export interface MinisterProfile {
  name: string; portraitKey: string; style: string; description: string; tradeOff: string; monthlyEffects: CabinetEffects;
}
export interface MinisterCandidate extends MinisterProfile {
  id: string; fictional: true; appointment: CabinetActionOption;
}
export interface CabinetMinister extends MinisterProfile {
  candidateId: string; appointedMonth: string; monthsInOffice: string; problems: MinisterProblem[];
}
export interface CabinetMinistry {
  id: MinistryId; name: string; minister: CabinetMinister | null; candidates: MinisterCandidate[]; dismissal: CabinetActionOption;
}
export interface Cabinet {
  synthetic: true; revision: string; mandate: 'until_dismissed'; monthlyEffects: CabinetEffects; ministries: CabinetMinistry[];
}

export interface Country {
  code: string;
  name: string;
  profile: number;
  population: string;
  balances: number[];
  treasury: number;
  workforceShares: number[];
  policyOptions?: PolicyOption[];
  cabinet?: Cabinet;
}

export interface Decision {
  countryCode: string;
  action: string;
  reason: string;
  utility: number;
  source?: 'ai' | 'player';
  cost?: number;
}

export interface Snapshot {
  apiVersion: typeof API_VERSION;
  synthetic: true;
  seed: string;
  month: string;
  countries: Country[];
  memoryCount: number;
  decisions: Decision[];
}

declare global {
  interface Window { atlas_command?: NativeTransport }
}

const maxUnsigned64 = 18_446_744_073_709_551_615n;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, maximum = 4096): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum;
}

function unsigned64(value: unknown): value is string {
  return typeof value === 'string' && /^(0|[1-9][0-9]{0,19})$/.test(value)
    && BigInt(value) <= maxUnsigned64;
}

function numberArray(value: unknown, count: number, maximum: number): value is number[] {
  return Array.isArray(value) && value.length === count
    && value.every((item: unknown) => typeof item === 'number'
      && Number.isFinite(item) && item >= 0 && item <= maximum);
}

function policyAction(value: unknown): value is PolicyAction {
  return policyActions.some((policy) => policy === value);
}

function ministryId(value: unknown): value is MinistryId {
  return ministryIds.some((id) => id === value);
}

function signedEffects(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 7
    && value.every((effect: unknown) => typeof effect === 'number' && Number.isFinite(effect));
}

function validCabinetEffects(value: unknown): value is CabinetEffects {
  return record(value) && Object.keys(value).length === 2 && signedEffects(value.balances)
    && typeof value.treasury === 'number' && Number.isFinite(value.treasury);
}

function validCabinetAction(value: unknown): value is CabinetActionOption {
  return record(value) && Object.keys(value).length === 4 && typeof value.cost === 'number'
    && Number.isFinite(value.cost) && value.cost >= 0 && signedEffects(value.balanceEffects)
    && typeof value.available === 'boolean' && typeof value.reason === 'string' && value.reason.length <= 4096;
}

function validMinisterProfile(value: Record<string, unknown>): boolean {
  return text(value.name, 256) && text(value.portraitKey, 32) && /^minister-(0[1-9]|1[0-6])$/.test(value.portraitKey)
    && text(value.style, 256) && text(value.description) && text(value.tradeOff) && validCabinetEffects(value.monthlyEffects);
}

function validMinisterCandidate(value: unknown): value is MinisterCandidate {
  return record(value) && Object.keys(value).length === 9 && text(value.id, 128) && value.fictional === true
    && validMinisterProfile(value) && validCabinetAction(value.appointment);
}

function validMinisterProblem(value: unknown): value is MinisterProblem {
  return record(value) && Object.keys(value).length === 5 && text(value.id, 128) && text(value.title, 256)
    && text(value.description) && (value.severity === 'attention' || value.severity === 'serious')
    && validCabinetEffects(value.monthlyEffects);
}

function validCabinetMinister(value: unknown): value is CabinetMinister {
  return record(value) && Object.keys(value).length === 10 && text(value.candidateId, 128)
    && validMinisterProfile(value) && unsigned64(value.appointedMonth) && unsigned64(value.monthsInOffice)
    && Array.isArray(value.problems) && value.problems.every(validMinisterProblem)
    && new Set(value.problems.map((problem) => problem.id)).size === value.problems.length;
}

function validCabinetMinistry(value: unknown): value is CabinetMinistry {
  if (!record(value) || Object.keys(value).length !== 5 || !ministryId(value.id) || !text(value.name, 256)
    || !Array.isArray(value.candidates) || value.candidates.length !== 3 || !value.candidates.every(validMinisterCandidate)
    || !validCabinetAction(value.dismissal) || (value.minister !== null && !validCabinetMinister(value.minister))) return false;
  const candidateIds = new Set(value.candidates.map((candidate) => candidate.id));
  return candidateIds.size === value.candidates.length && (value.minister === null || candidateIds.has(value.minister.candidateId));
}

function validCabinet(value: unknown): value is Cabinet {
  return record(value) && Object.keys(value).length === 5 && value.synthetic === true && unsigned64(value.revision)
    && value.mandate === 'until_dismissed' && validCabinetEffects(value.monthlyEffects)
    && Array.isArray(value.ministries) && value.ministries.length === ministryIds.length && value.ministries.every(validCabinetMinistry)
    && new Set(value.ministries.map((ministry) => ministry.id)).size === ministryIds.length;
}

function validPolicyOptions(value: unknown): value is PolicyOption[] {
  if (!Array.isArray(value) || value.length !== policyActions.length) return false;
  const policies = new Set<PolicyAction>();
  for (const option of value) {
    if (!record(option) || Object.keys(option).length !== 5 || !policyAction(option.policy)
      || typeof option.cost !== 'number' || !Number.isFinite(option.cost) || option.cost < 0
      || typeof option.available !== 'boolean' || typeof option.reason !== 'string'
      || option.reason.length > 4096 || !text(option.description)) return false;
    policies.add(option.policy);
  }
  return policies.size === policyActions.length;
}

function validCountry(value: unknown): value is Country {
  if (!record(value) || !text(value.code, 16) || !text(value.name, 256)
    || typeof value.profile !== 'number' || !Number.isInteger(value.profile)
    || value.profile < 0 || value.profile > 3 || !unsigned64(value.population)
    || value.population === '0' || !numberArray(value.balances, 7, 100)
    || typeof value.treasury !== 'number' || !Number.isFinite(value.treasury)
    || value.treasury < 0 || !numberArray(value.workforceShares, 3, 1)
    || ('policyOptions' in value && !validPolicyOptions(value.policyOptions))
    || ('cabinet' in value && !validCabinet(value.cabinet))) return false;
  return Math.abs(value.workforceShares.reduce((sum, part) => sum + part, 0) - 1) <= 1e-8;
}

function validDecision(value: unknown, countries: Set<string>): value is Decision {
  return record(value) && text(value.countryCode, 16) && countries.has(value.countryCode)
    && text(value.action, 128) && text(value.reason) && typeof value.utility === 'number'
    && Number.isFinite(value.utility) && value.utility >= 0 && value.utility <= 100
    && (!('source' in value) || value.source === 'ai' || value.source === 'player')
    && (!('cost' in value) || (typeof value.cost === 'number'
      && Number.isFinite(value.cost) && value.cost >= 0));
}

export function decodeSnapshot(value: unknown): Snapshot {
  if (!record(value) || value.apiVersion !== API_VERSION || value.synthetic !== true
    || !unsigned64(value.seed) || !unsigned64(value.month)
    || !Array.isArray(value.countries) || value.countries.length === 0
    || value.countries.length > 512 || !value.countries.every(validCountry)
    || typeof value.memoryCount !== 'number' || !Number.isSafeInteger(value.memoryCount)
    || value.memoryCount < 0 || !Array.isArray(value.decisions)) {
    throw new Error('A simulação enviou um estado incompatível ou inválido.');
  }
  const codes = new Set(value.countries.map((country) => country.code));
  if (codes.size !== value.countries.length
    || !value.decisions.every((decision: unknown) => validDecision(decision, codes))) {
    throw new Error('A simulação enviou países ou decisões inconsistentes.');
  }
  return value as unknown as Snapshot;
}

export class DisconnectedError extends Error {
  constructor() { super('Prévia visual — simulação nativa desconectada.'); }
}

function nativeRequest(input: CommandInput): NativeRequest {
  if (typeof input === 'string') {
    if (input === 'get_snapshot' || input === 'advance_month' || input === 'save' || input === 'load') {
      return { apiVersion: API_VERSION, command: input };
    }
    throw new Error('Comando nativo inválido.');
  }
  if (record(input) && (input.command === 'cabinet.candidates' || input.command === 'cabinet.appoint' || input.command === 'cabinet.dismiss')) {
    const fields = input.command === 'cabinet.candidates' ? 3 : input.command === 'cabinet.appoint' ? 6 : 5;
    if (Object.keys(input).length !== fields || !text(input.countryCode, 16) || !ministryId(input.ministryId)
      || (input.command !== 'cabinet.candidates' && (!unsigned64(input.expectedMonth) || !unsigned64(input.expectedCabinetRevision)))
      || (input.command === 'cabinet.appoint' && !text(input.candidateId, 128))) {
      throw new Error('A solicitação do gabinete contém país, pasta, candidato ou revisão inválidos.');
    }
    if (input.command === 'cabinet.candidates') return { apiVersion: API_VERSION, command: input.command,
      countryCode: input.countryCode, ministryId: input.ministryId };
    const guarded = { apiVersion: API_VERSION, countryCode: input.countryCode, ministryId: input.ministryId,
      expectedMonth: input.expectedMonth, expectedCabinetRevision: input.expectedCabinetRevision };
    return input.command === 'cabinet.appoint'
      ? { ...guarded, command: input.command, candidateId: input.candidateId }
      : { ...guarded, command: input.command };
  }
  if (!record(input) || Object.keys(input).length !== 4 || input.command !== 'apply_policy'
    || !text(input.countryCode, 16) || !policyAction(input.policy) || !unsigned64(input.expectedMonth)) {
    throw new Error('A solicitação de política precisa indicar uma política conhecida, um país e um mês válido.');
  }
  return {
    apiVersion: API_VERSION, command: 'apply_policy', countryCode: input.countryCode,
    policy: input.policy, expectedMonth: input.expectedMonth,
  };
}

export function createNativeClient(transport?: NativeTransport) {
  async function execute(input: CommandInput): Promise<Snapshot> {
      if (!transport) throw new DisconnectedError();
      const response = await transport(nativeRequest(input));
      if (!record(response) || typeof response.ok !== 'boolean') {
        throw new Error('Resposta inválida da simulação nativa.');
      }
      if (!response.ok) {
        throw new Error(text(response.error) ? response.error : 'O comando não pôde ser concluído.');
      }
      return decodeSnapshot(response.snapshot);
  }
  return {
    connected: typeof transport === 'function',
    execute,
    async queryCabinetCandidates(input: CabinetCandidatesCommand): Promise<Snapshot> {
      if (!record(input) || input.command !== 'cabinet.candidates') throw new Error('Consulta de candidatos inválida.');
      return execute(input);
    },
  };
}
