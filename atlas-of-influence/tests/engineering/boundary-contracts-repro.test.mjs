import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

// Reproduções manuais da auditoria; não incluídas nas suítes de produto.
// Executar na raiz: node --test tests/engineering/boundary-contracts-repro.test.mjs
// Os asserts expressam os contratos desejados e falham enquanto os defeitos
// estiverem abertos. Transpilação somente em memória, sem instalar dependências.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const frontendRequire = createRequire(resolve(root, 'frontend/package.json'));
const ts = frontendRequire('typescript');
const modules = new Map();
function sourceModule(name) {
  if (modules.has(name)) return modules.get(name);
  const module = { exports: {} };
  modules.set(name, module.exports);
  const filename = resolve(root, 'frontend/src', `${name}.ts`);
  const compiled = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    fileName: filename,
  }).outputText;
  const requireSource = (specifier) => {
    assert.ok(specifier.startsWith('.'), `Import inesperado no repro: ${specifier}`);
    return sourceModule(posix.normalize(posix.join(posix.dirname(name), specifier)).replace(/\.ts$/, ''));
  };
  new Function('exports', 'require', 'module', compiled)(module.exports, requireSource, module);
  modules.set(name, module.exports);
  return module.exports;
}

const { decodeSnapshot } = sourceModule('core/native/bridge');
const { previewSnapshot } = sourceModule('core/native/preview');
const { readPlaces } = sourceModule('features/map/geography/map-geometry');
const schema = JSON.parse(readFileSync(resolve(root, 'shared/contracts/bridge.schema.json'), 'utf8'));
const places = JSON.parse(readFileSync(resolve(root, 'frontend/public/maps/world-places.json'), 'utf8'));

test('Controle: o snapshot de prévia e as localidades publicadas são aceitos', () => {
  assert.equal(decodeSnapshot(structuredClone(previewSnapshot)).apiVersion, 1);
  assert.equal(readPlaces(places).features.length, 7342);
});

test('Bridge v1 rejeita uma ação fora do enum publicado', () => {
  const snapshot = structuredClone(previewSnapshot);
  const action = 'not_a_contract_action';
  assert.equal(schema.$defs.decision.properties.action.enum.includes(action), false);
  snapshot.decisions = [{ countryCode: snapshot.countries[0].code, action, reason: 'repro', utility: 1 }];
  assert.throws(() => decodeSnapshot(snapshot), 'O decoder aceitou uma ação fora do contrato.');
});

test('Bridge v1 respeita additionalProperties:false do snapshot', () => {
  const snapshot = { ...structuredClone(previewSnapshot), unexpected: true };
  assert.equal(schema.$defs.snapshot.additionalProperties, false);
  assert.throws(() => decodeSnapshot(snapshot), 'O decoder aceitou uma propriedade proibida pelo schema.');
});

test('Localidade rejeita isCapital textual antes de alcançar o layout urbano', () => {
  const feature = structuredClone(places.features[0]);
  feature.properties.isCapital = 'false';
  assert.throws(() => readPlaces({ type: 'FeatureCollection', features: [feature] }),
    'O guard declarou isCapital textual como boolean válido.');
});

test('Localidades rejeitam identidades duplicadas antes dos caches por id', () => {
  const feature = structuredClone(places.features[0]);
  assert.throws(() => readPlaces({ type: 'FeatureCollection', features: [feature, structuredClone(feature)] }),
    'O guard aceitou duas localidades com a mesma identidade.');
});
