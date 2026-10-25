import { describe, expect, it, vi } from 'vitest';
import { createNativeClient, decodeSnapshot, DisconnectedError, ministryIds } from './bridge';
import type { Cabinet, CabinetAppointCommand, CabinetCandidatesCommand, CabinetDismissCommand, CommandInput, NativeTransport, PolicyCommand, PolicyOption } from './bridge';
import { previewSnapshot } from './preview';

function fixture() { return structuredClone(previewSnapshot); }

function policyCommand(): PolicyCommand {
  return { command: 'apply_policy', countryCode: 'BRA', policy: 'education', expectedMonth: '0' };
}

function policyOptions(): PolicyOption[] {
  return [
    { policy: 'education', cost: 4, available: true, reason: '', description: 'Qualificar a força de trabalho.' },
    { policy: 'health', cost: 3, available: true, reason: '', description: 'Investir em saúde coletiva.' },
    { policy: 'fiscal_stabilization', cost: 2, available: true, reason: '', description: 'Melhorar a administração fiscal.' },
    { policy: 'development', cost: 5, available: false, reason: 'Recursos insuficientes.', description: 'Investir em desenvolvimento.' },
  ];
}

function cabinetFixture(): Cabinet {
  const monthlyEffects = { balances: [.2, -.1, 0, 0, 0, 0, .3], treasury: -.08 };
  return { synthetic: true, revision: '9007199254740993', mandate: 'until_dismissed', monthlyEffects,
    ministries: ministryIds.map((id) => ({ id, name: id, minister: null,
      candidates: Array.from({ length: 3 }, (_, index) => ({ id: `${id}-${index}`, name: `Pessoa fictícia ${index}`,
        portraitKey: `minister-0${index + 1}`, style: 'Especialista', description: 'Perfil fictício da campanha.',
        tradeOff: 'Qualificação com custo mensal.', fictional: true as const, monthlyEffects,
        appointment: { cost: 1, balanceEffects: [0, 0, 0, 0, 0, -.1, -.2], available: true, reason: '' } })),
      dismissal: { cost: 2, balanceEffects: [0, 0, 0, 0, 0, -.3, -.4], available: false, reason: 'Pasta vaga.' } })) };
}

function cabinetSnapshot() {
  const value = fixture(); value.countries[0].cabinet = cabinetFixture(); return value;
}

function appointCommand(): CabinetAppointCommand {
  return { command: 'cabinet.appoint', countryCode: 'BRA', ministryId: 'economy', candidateId: 'economy-0',
    expectedMonth: '0', expectedCabinetRevision: '9007199254740993' };
}

describe('native boundary', () => {
  it('preserves unsigned 64-bit fields as decimal strings without precision loss', () => {
    const value = fixture();
    value.seed = '18446744073709551615';
    value.month = '9007199254740993';
    value.countries[0].population = '18446744073709551615';
    expect(decodeSnapshot(value)).toEqual(value);
  });

  it.each([
    ['unsafe numeric population', (value: Record<string, unknown>) => {
      (value.countries as Record<string, unknown>[])[0].population = 9007199254740993;
    }],
    ['overflowing seed', (value: Record<string, unknown>) => { value.seed = '18446744073709551616'; }],
    ['numeric month', (value: Record<string, unknown>) => { value.month = 1; }],
    ['API mismatch', (value: Record<string, unknown>) => { value.apiVersion = 2; }],
    ['invalid balances', (value: Record<string, unknown>) => {
      (value.countries as Record<string, unknown>[])[0].balances = [101, 2, 3, 4, 5, 6, 7];
    }],
    ['invalid workforce', (value: Record<string, unknown>) => {
      (value.countries as Record<string, unknown>[])[0].workforceShares = [.9, .9, .9];
    }],
    ['non-finite treasury', (value: Record<string, unknown>) => {
      (value.countries as Record<string, unknown>[])[0].treasury = Number.NaN;
    }],
  ])('rejects %s instead of displaying a corrupt snapshot', (_, mutate) => {
    const value = fixture() as unknown as Record<string, unknown>;
    mutate(value);
    expect(() => decodeSnapshot(value)).toThrow();
  });

  it('rejects duplicate country codes and decisions for absent countries', () => {
    const duplicate = fixture();
    duplicate.countries[1].code = duplicate.countries[0].code;
    expect(() => decodeSnapshot(duplicate)).toThrow();
    const unknown = fixture();
    unknown.decisions = [{ countryCode: 'XXX', action: 'wait', reason: 'fixture', utility: 1 }];
    expect(() => decodeSnapshot(unknown)).toThrow();
  });

  it('sends only the explicit versioned command and validates the native response', async () => {
    const transport = vi.fn(async () => ({ ok: true, snapshot: fixture() }));
    const client = createNativeClient(transport);
    expect(client.connected).toBe(true);
    await expect(client.execute('advance_month')).resolves.toEqual(previewSnapshot);
    expect(transport).toHaveBeenCalledExactlyOnceWith({ apiVersion: 1, command: 'advance_month' });
  });

  it('stays disconnected without a bridge and never fabricates an advanced or saved world', async () => {
    const before = structuredClone(previewSnapshot);
    const client = createNativeClient();
    expect(client.connected).toBe(false);
    for (const command of ['get_snapshot', 'advance_month', 'save', 'load'] as const) {
      await expect(client.execute(command)).rejects.toBeInstanceOf(DisconnectedError);
    }
    expect(previewSnapshot).toEqual(before);
  });

  it('surfaces a native failure instead of falling back to a fake success', async () => {
    const client = createNativeClient(async () => ({ ok: false, error: 'Save incompatível' }));
    await expect(client.execute('load')).rejects.toThrow('Save incompatível');
    const malformed = createNativeClient(async () => ({ snapshot: fixture() }));
    await expect(malformed.execute('save')).rejects.toThrow('Resposta inválida');
  });
});

describe('player policy boundary', () => {
  it('accepts older API v1 snapshots without policy options or decision metadata', () => {
    const value = fixture();
    for (const country of value.countries) delete country.policyOptions;
    value.decisions = [{ countryCode: 'BRA', action: 'education', reason: 'fixture', utility: 1 }];
    expect(decodeSnapshot(value)).toEqual(value);
    expect(decodeSnapshot(value).countries[0].policyOptions).toBeUndefined();
  });

  it('preserves all four native options, including an unavailable reason and empty available reasons', () => {
    const value = fixture();
    value.countries[0].policyOptions = policyOptions();
    expect(decodeSnapshot(value).countries[0].policyOptions).toEqual(policyOptions());
  });

  it.each([
    ['unknown policy', (options: Record<string, unknown>[]) => { options[0].policy = 'wait'; }],
    ['duplicate policy', (options: Record<string, unknown>[]) => { options[1].policy = options[0].policy; }],
    ['negative cost', (options: Record<string, unknown>[]) => { options[0].cost = -1; }],
    ['non-finite cost', (options: Record<string, unknown>[]) => { options[0].cost = Number.POSITIVE_INFINITY; }],
    ['NaN cost', (options: Record<string, unknown>[]) => { options[0].cost = Number.NaN; }],
    ['textual cost', (options: Record<string, unknown>[]) => { options[0].cost = '4'; }],
    ['textual availability', (options: Record<string, unknown>[]) => { options[0].available = 'false'; }],
    ['missing reason', (options: Record<string, unknown>[]) => { delete options[0].reason; }],
    ['invalid reason', (options: Record<string, unknown>[]) => { options[0].reason = null; }],
    ['missing description', (options: Record<string, unknown>[]) => { delete options[0].description; }],
    ['invalid description', (options: Record<string, unknown>[]) => { options[0].description = false; }],
    ['unexpected option field', (options: Record<string, unknown>[]) => { options[0].simulation = true; }],
    ['missing option', (options: Record<string, unknown>[]) => { options.pop(); }],
    ['extra option', (options: Record<string, unknown>[]) => { options.push({ ...options[0] }); }],
  ])('rejects policy options with %s', (_, mutate) => {
    const value = fixture();
    value.countries[0].policyOptions = policyOptions();
    mutate(value.countries[0].policyOptions as unknown as Record<string, unknown>[]);
    expect(() => decodeSnapshot(value)).toThrow('estado incompatível ou inválido');
  });

  it.each([null, undefined, {}, 'not-options'])('rejects a present non-array policy extension (%s)', (options) => {
    const value = fixture();
    (value.countries[0] as unknown as Record<string, unknown>).policyOptions = options;
    expect(() => decodeSnapshot(value)).toThrow();
  });

  it.each(['ai', 'player'] as const)('accepts optional %s decision provenance and finite cost', (source) => {
    const value = fixture();
    value.decisions = [{ countryCode: 'BRA', action: 'education', reason: 'fixture', utility: 1, source, cost: 4 }];
    expect(decodeSnapshot(value).decisions[0]).toEqual(value.decisions[0]);
    value.decisions[0].cost = 0;
    expect(decodeSnapshot(value).decisions[0].cost).toBe(0);
  });

  it.each([
    ['unknown source', { source: 'preview' }],
    ['numeric source', { source: 1 }],
    ['null source', { source: null }],
    ['negative cost', { cost: -1 }],
    ['non-finite cost', { cost: Number.POSITIVE_INFINITY }],
    ['NaN cost', { cost: Number.NaN }],
    ['textual cost', { cost: '4' }],
    ['null cost', { cost: null }],
  ])('rejects decision metadata with %s', (_, metadata) => {
    const value = fixture();
    value.decisions = [{ countryCode: 'BRA', action: 'education', reason: 'fixture', utility: 1 }];
    Object.assign(value.decisions[0], metadata);
    expect(() => decodeSnapshot(value)).toThrow('decisões inconsistentes');
  });

  it.each(['0', '9007199254740993', '18446744073709551615'])(
    'sends the exact versioned policy request with expected month %s', async (expectedMonth) => {
      const response = fixture();
      const before = structuredClone(response);
      const transport = vi.fn(async () => ({ ok: true, snapshot: response }));
      const command = { ...policyCommand(), expectedMonth };
      await expect(createNativeClient(transport).execute(command)).resolves.toEqual(before);
      expect(transport).toHaveBeenCalledExactlyOnceWith({
        apiVersion: 1, command: 'apply_policy', countryCode: 'BRA', policy: 'education', expectedMonth,
      });
      expect(response).toEqual(before);
      expect(command).toEqual({ ...policyCommand(), expectedMonth });
    },
  );

  it.each([
    ['bare policy command', 'apply_policy'],
    ['unknown base command', 'execute_shell'],
    ['wrong object command', { ...policyCommand(), command: 'advance_month' }],
    ['missing month', { command: 'apply_policy', countryCode: 'BRA', policy: 'education' }],
    ['numeric month', { ...policyCommand(), expectedMonth: 0 }],
    ['negative month', { ...policyCommand(), expectedMonth: '-1' }],
    ['non-canonical month', { ...policyCommand(), expectedMonth: '01' }],
    ['overflowing month', { ...policyCommand(), expectedMonth: '18446744073709551616' }],
    ['unknown policy', { ...policyCommand(), policy: 'wait' }],
    ['empty country', { ...policyCommand(), countryCode: '' }],
    ['invalid country', { ...policyCommand(), countryCode: 1 }],
    ['oversized country', { ...policyCommand(), countryCode: 'A'.repeat(17) }],
    ['extra field', { ...policyCommand(), path: 'unexpected.sqlite' }],
    ['null input', null],
  ])('rejects %s before invoking the transport', async (_, input) => {
    const transport = vi.fn(async () => ({ ok: true, snapshot: fixture() }));
    await expect(createNativeClient(transport).execute(input as CommandInput)).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
  });

  it('keeps policy execution disconnected without a native transport', async () => {
    const before = fixture();
    const client = createNativeClient();
    expect(client.connected).toBe(false);
    await expect(client.execute(policyCommand())).rejects.toBeInstanceOf(DisconnectedError);
    expect(previewSnapshot).toEqual(before);
  });

  it('surfaces native refusal and transport errors without inventing a policy result', async () => {
    const before = fixture();
    const nativeReason = 'O mês esperado mudou; atualize o estado antes de escolher uma política.';
    const refused = createNativeClient(async () => ({ ok: false, error: nativeReason }));
    await expect(refused.execute(policyCommand())).rejects.toThrow(nativeReason);
    const failedTransport = createNativeClient(async () => { throw new Error('Bridge indisponível.'); });
    await expect(failedTransport.execute(policyCommand())).rejects.toThrow('Bridge indisponível.');
    expect(previewSnapshot).toEqual(before);
  });
});

describe('cabinet native boundary', () => {
  it('preserves legacy snapshots and accepts nine vacant ministries with signed effects and an exact uint64 revision', () => {
    expect(decodeSnapshot(fixture()).countries[0].cabinet).toBeUndefined();
    const value = cabinetSnapshot();
    expect(decodeSnapshot(value)).toEqual(value);
    expect(value.countries[0].cabinet!.revision).toBe('9007199254740993');
    expect(value.countries[0].cabinet!.monthlyEffects.treasury).toBe(-.08);
  });

  it('validates an incumbent and mandate problems without converting month strings or clamping deltas', () => {
    const value = cabinetSnapshot(); const cabinet = value.countries[0].cabinet!; const ministry = cabinet.ministries[0];
    const candidate = ministry.candidates[0];
    ministry.minister = { candidateId: candidate.id, name: candidate.name, portraitKey: candidate.portraitKey,
      style: candidate.style, description: candidate.description, tradeOff: candidate.tradeOff,
      appointedMonth: '0', monthsInOffice: '9007199254740993', monthlyEffects: candidate.monthlyEffects,
      problems: [{ id: 'tenure', title: 'Desgaste', description: 'Problema de campanha.', severity: 'serious',
        monthlyEffects: { balances: [-.3, 0, 0, 0, 0, 0, -.5], treasury: 0 } }] };
    value.month = '9007199254740993';
    cabinet.monthlyEffects.balances[0] = -120;
    expect(decodeSnapshot(value)).toEqual(value);
  });

  it.each([
    ['numeric revision', (cabinet: Cabinet) => Object.assign(cabinet, { revision: 1 })],
    ['overflow revision', (cabinet: Cabinet) => { cabinet.revision = '18446744073709551616'; }],
    ['false synthetic label', (cabinet: Cabinet) => Object.assign(cabinet, { synthetic: false })],
    ['automatic mandate expiry', (cabinet: Cabinet) => Object.assign(cabinet, { mandate: 'four_years' })],
    ['missing ministry', (cabinet: Cabinet) => { cabinet.ministries.pop(); }],
    ['duplicate ministry', (cabinet: Cabinet) => { cabinet.ministries[1].id = cabinet.ministries[0].id; }],
    ['unknown ministry', (cabinet: Cabinet) => Object.assign(cabinet.ministries[0], { id: 'unknown' })],
    ['missing candidate', (cabinet: Cabinet) => { cabinet.ministries[0].candidates.pop(); }],
    ['duplicate candidate', (cabinet: Cabinet) => { cabinet.ministries[0].candidates[1].id = cabinet.ministries[0].candidates[0].id; }],
    ['unlabeled candidate', (cabinet: Cabinet) => Object.assign(cabinet.ministries[0].candidates[0], { fictional: false })],
    ['unsafe portrait path', (cabinet: Cabinet) => { cabinet.ministries[0].candidates[0].portraitKey = '../../private'; }],
    ['negative appointment cost', (cabinet: Cabinet) => { cabinet.ministries[0].candidates[0].appointment.cost = -1; }],
    ['nonfinite dismissal cost', (cabinet: Cabinet) => { cabinet.ministries[0].dismissal.cost = Infinity; }],
    ['short effects', (cabinet: Cabinet) => { cabinet.monthlyEffects.balances.pop(); }],
    ['NaN balance effect', (cabinet: Cabinet) => { cabinet.ministries[0].candidates[0].appointment.balanceEffects[0] = NaN; }],
    ['infinite monthly treasury', (cabinet: Cabinet) => { cabinet.monthlyEffects.treasury = Infinity; }],
    ['invalid incumbent', (cabinet: Cabinet) => Object.assign(cabinet.ministries[0], { minister: {} })],
    ['unexpected field', (cabinet: Cabinet) => Object.assign(cabinet, { shell: 'ignored' })],
  ])('rejects cabinet data with %s', (_, mutate) => {
    const value = cabinetSnapshot(); mutate(value.countries[0].cabinet!);
    expect(() => decodeSnapshot(value)).toThrow('estado incompatível ou inválido');
  });

  it.each([null, undefined, [], 'cabinet'])('rejects a malformed present cabinet (%s)', (cabinet) => {
    const value = fixture(); Object.assign(value.countries[0], { cabinet });
    expect(() => decodeSnapshot(value)).toThrow();
  });

  it('sends all three exact commands and keeps query results separate from existing state', async () => {
    const snapshot = cabinetSnapshot(); const before = structuredClone(snapshot);
    const transport = vi.fn<NativeTransport>(async () => ({ ok: true, snapshot })); const client = createNativeClient(transport);
    const appoint = appointCommand();
    const dismiss: CabinetDismissCommand = { command: 'cabinet.dismiss', countryCode: 'BRA', ministryId: 'economy',
      expectedMonth: '0', expectedCabinetRevision: '18446744073709551615' };
    const query: CabinetCandidatesCommand = { command: 'cabinet.candidates', countryCode: 'BRA', ministryId: 'health' };
    await expect(client.execute(appoint)).resolves.toEqual(before);
    await expect(client.execute(dismiss)).resolves.toEqual(before);
    await expect(client.queryCabinetCandidates(query)).resolves.toEqual(before);
    expect(transport.mock.calls.map(([request]) => request)).toEqual([appoint, dismiss, query].map((command) => ({ apiVersion: 1, ...command })));
    expect(snapshot).toEqual(before); expect(snapshot.month).toBe('0'); expect(appoint).toEqual(appointCommand());
  });

  it.each([
    { ...appointCommand(), expectedMonth: 0 },
    { ...appointCommand(), expectedCabinetRevision: '01' },
    { ...appointCommand(), expectedCabinetRevision: '18446744073709551616' },
    { ...appointCommand(), candidateId: '' },
    { ...appointCommand(), ministryId: 'unknown' },
    { ...appointCommand(), countryCode: '' },
    { ...appointCommand(), arbitrary: true },
    { command: 'cabinet.dismiss', countryCode: 'BRA', ministryId: 'economy', expectedMonth: '0' },
    { command: 'cabinet.candidates', countryCode: 'BRA', ministryId: 'economy', expectedMonth: '0' },
    { command: 'cabinet.candidates', countryCode: 'BRA', ministryId: 'unknown' },
  ])('rejects malformed cabinet requests before transport: %j', async (command) => {
    const transport = vi.fn(async () => ({ ok: true, snapshot: cabinetSnapshot() }));
    await expect(createNativeClient(transport).execute(command as CommandInput)).rejects.toThrow();
    expect(transport).not.toHaveBeenCalled();
  });

  it('keeps cabinet requests disconnected in preview and surfaces stale revision refusals', async () => {
    await expect(createNativeClient().execute(appointCommand())).rejects.toBeInstanceOf(DisconnectedError);
    await expect(createNativeClient().queryCabinetCandidates({ command: 'cabinet.candidates', countryCode: 'BRA', ministryId: 'economy' }))
      .rejects.toBeInstanceOf(DisconnectedError);
    const transport = vi.fn(async () => ({ ok: false, error: 'A revisão do gabinete mudou.' }));
    await expect(createNativeClient(transport).execute(appointCommand())).rejects.toThrow('A revisão do gabinete mudou.');
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('never allows a mutation through the candidates-only method, including untyped callers', async () => {
    const transport = vi.fn(async () => ({ ok: true, snapshot: cabinetSnapshot() }));
    await expect(createNativeClient(transport).queryCabinetCandidates(appointCommand() as unknown as CabinetCandidatesCommand))
      .rejects.toThrow('Consulta de candidatos inválida.');
    expect(transport).not.toHaveBeenCalled();
  });
});
