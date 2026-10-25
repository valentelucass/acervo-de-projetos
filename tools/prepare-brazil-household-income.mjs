import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputFile = resolve(root, 'assets/data/brazil-household-income-2025.json');
const cacheDirectory = resolve(process.env.LOCALAPPDATA || homedir(), 'AtlasOfInfluence/cache/country-reference-2026-10-22');
const pdfFile = resolve(cacheDirectory, 'rdpc_2025.pdf');
const pdfUrl = 'https://www.ibge.gov.br/biblioteca/visualizacao/periodicos/3100/rdpc_2025.pdf';
const pdfSha256 = '9f082dd9c3e3eb8d48fe9130a014d71e55aeb6a2cda2858e21b0c29b312f2b1b';
const pdfBytes = 849266;
const regionsFile = 'assets/maps/generated/regions/BRA.json';
const regionsSha256 = '4c9f120f1db70658253c771ec575c9eb98c80e6d44945d5a41b75a187017bf3c';
const sourceId = 'ibge-pnad-rdpc-2025';
const unit = 'BRL/person/month';
const generatedAt = '2026-10-22T19:22:26.000Z';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const jsonBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

// Factual table transcribed from page 4 of the pinned official IBGE PDF and
// checked both in extracted text and the rendered page on 22 October 2026.
// Values are nominal BRL per person per MONTH, never GDP or salary.
export const incomeRows = [
  ['RO', '11', 'Rondônia', 1991], ['AC', '12', 'Acre', 1392],
  ['AM', '13', 'Amazonas', 1484], ['RR', '14', 'Roraima', 1878],
  ['PA', '15', 'Pará', 1420], ['AP', '16', 'Amapá', 1697],
  ['TO', '17', 'Tocantins', 2036], ['MA', '21', 'Maranhão', 1219],
  ['PI', '22', 'Piauí', 1546], ['CE', '23', 'Ceará', 1390],
  ['RN', '24', 'Rio Grande do Norte', 1819], ['PB', '25', 'Paraíba', 1543],
  ['PE', '26', 'Pernambuco', 1600], ['AL', '27', 'Alagoas', 1422],
  ['SE', '28', 'Sergipe', 1697], ['BA', '29', 'Bahia', 1465],
  ['MG', '31', 'Minas Gerais', 2353], ['ES', '32', 'Espírito Santo', 2249],
  ['RJ', '33', 'Rio de Janeiro', 2794], ['SP', '35', 'São Paulo', 2956],
  ['PR', '41', 'Paraná', 2762], ['SC', '42', 'Santa Catarina', 2809],
  ['RS', '43', 'Rio Grande do Sul', 2839], ['MS', '50', 'Mato Grosso do Sul', 2454],
  ['MT', '51', 'Mato Grosso', 2335], ['GO', '52', 'Goiás', 2407],
  ['DF', '53', 'Distrito Federal', 4538],
];

export function buildBrazilHouseholdIncome(regionCollection, regionBytes) {
  assert.equal(regionCollection.type, 'FeatureCollection');
  assert.equal(regionCollection.features.length, 27);
  const mapByUf = new Map(regionCollection.features.map((feature) => [feature.properties.ufCode, feature.properties]));
  assert.equal(mapByUf.size, 27);
  const observation = (value) => ({ value, year: 2025, source: sourceId, unit });
  const regions = {};
  const regionIdToUf = {};
  for (const [ufCode, ibgeCode, name, value] of [...incomeRows].sort((a, b) => a[0].localeCompare(b[0]))) {
    const geometry = mapByUf.get(ufCode);
    assert.ok(geometry, `Missing map UF ${ufCode}`);
    assert.equal(geometry.ibgeCode, ibgeCode);
    assert.equal(geometry.isoCode, `BR-${ufCode}`);
    assert.equal(geometry.name, name);
    assert.equal(geometry.countryCode, 'BRA');
    assert.equal(geometry.id, geometry.code);
    assert.ok(!Object.hasOwn(regionIdToUf, geometry.id));
    regionIdToUf[geometry.id] = ufCode;
    regions[ufCode] = {
      ufCode, ibgeCode, isoCode: `BR-${ufCode}`, regionId: geometry.id, name,
      householdIncomePerCapita: observation(value),
      ...(ufCode === 'RR' ? {
        notes: ['O valor estatístico publicado na tabela é R$ 1.878. A nota (1) informa R$ 1.764 em cumprimento ao Mandado de Segurança, ação 1000261-89.2020.4.01.4200; esse valor judicial é mantido separadamente e não substitui a observação estatística.'],
        judicialFiscalReference: { ...observation(1764), purpose: 'Referência judicial informada na nota (1) para a divulgação destinada ao FPE/TCU', case: '1000261-89.2020.4.01.4200', isStatisticalObservation: false },
      } : {}),
    };
  }
  const result = {
    schemaVersion: 1, generatedAt, countryCode: 'BRA', year: 2025,
    indicator: {
      id: 'householdIncomePerCapita',
      name: 'Rendimento nominal mensal domiciliar per capita',
      unit, currency: 'BRL', period: 'month', priceBasis: 'nominal',
      definition: 'Total dos rendimentos domiciliares brutos efetivamente recebidos, de trabalho e outras fontes, dividido pelo total de moradores; informações das primeiras visitas da PNAD Contínua nos quatro trimestres de 2025.',
      distinction: 'Média domiciliar por pessoa; não equivale a salário, PIB por habitante, patrimônio ou renda de cada indivíduo.',
      comparability: 'Comparar as UFs deste mesmo indicador, ano, moeda e base nominal. Não combinar numericamente com PIB em USD ou com os sete índices sintéticos da campanha.',
    },
    source: {
      id: sourceId, name: 'IBGE — PNAD Contínua, Rendimento Domiciliar Per Capita 2025',
      url: pdfUrl,
      releaseUrl: 'https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/2013-agencia-de-noticias/releases/45942-ibge-divulga-rendimento-domiciliar-per-capita-2025-para-brasil-e-unidades-da-federacao',
      publishedAt: '2026-02-27',
      license: 'Atribuição ao IBGE; nenhuma licença SPDX específica é afirmada para esta publicação.',
      attribution: 'Fonte: IBGE, Diretoria de Pesquisas, PNAD Contínua 2025; publicação de 27 de fevereiro de 2026, tabela da página 4.',
    },
    provenance: {
      sourcePdf: { url: pdfUrl, sha256: pdfSha256, bytes: pdfBytes, pages: 4, tablePage: 4, cacheFile: 'rdpc_2025.pdf', verifiedAt: generatedAt, verification: 'Texto extraído e página 4 renderizada e conferida; dados tabulares transcritos no preparador versionado.' },
      regions: { file: regionsFile, sha256: regionsSha256, bytes: regionBytes },
    },
    national: observation(2316),
    coverage: { federativeUnits: 27, missing: 0, minimum: 1219, maximum: 4538 },
    regions, regionIdToUf,
  };
  validateBrazilHouseholdIncome(result);
  return result;
}

export function validateBrazilHouseholdIncome(data) {
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.countryCode, 'BRA');
  assert.equal(data.year, 2025);
  assert.equal(data.indicator.unit, unit);
  assert.equal(data.indicator.priceBasis, 'nominal');
  assert.equal(data.source.id, sourceId);
  assert.equal(data.source.publishedAt, '2026-02-27');
  assert.equal(data.provenance.sourcePdf.sha256, pdfSha256);
  assert.equal(data.provenance.sourcePdf.tablePage, 4);
  assert.equal(data.provenance.regions.sha256, regionsSha256);
  assert.equal(Object.keys(data.regions).length, 27);
  assert.equal(Object.keys(data.regionIdToUf).length, 27);
  const verifyObservation = (actual, expected) => {
    assert.equal(actual.value, expected);
    assert.equal(actual.year, 2025);
    assert.equal(actual.source, sourceId);
    assert.equal(actual.unit, unit);
  };
  for (const [ufCode, ibgeCode, name, value] of incomeRows) {
    const region = data.regions[ufCode];
    assert.ok(region, `Missing UF ${ufCode}`);
    assert.equal(region.ufCode, ufCode);
    assert.equal(region.ibgeCode, ibgeCode);
    assert.equal(region.isoCode, `BR-${ufCode}`);
    assert.equal(region.name, name);
    assert.match(region.regionId, /^BRA-\d+$/);
    assert.equal(data.regionIdToUf[region.regionId], ufCode);
    verifyObservation(region.householdIncomePerCapita, value);
  }
  verifyObservation(data.national, 2316);
  assert.equal(data.regions.RR.judicialFiscalReference.value, 1764);
  assert.equal(data.regions.RR.judicialFiscalReference.isStatisticalObservation, false);
  assert.equal(data.regions.SP.regionId, 'BRA-1311');
  assert.equal(data.regions.RR.regionId, 'BRA-670');
  const values = Object.values(data.regions).map((region) => region.householdIncomePerCapita.value);
  assert.equal(Math.min(...values), data.coverage.minimum);
  assert.equal(Math.max(...values), data.coverage.maximum);
  assert.equal(data.coverage.federativeUnits, 27);
  assert.equal(data.coverage.missing, 0);
  return data.coverage;
}

async function main() {
  const args = process.argv.slice(2);
  const index = args.indexOf('--output');
  const destination = index < 0 ? outputFile : resolve(args[index + 1]);
  if (!args.includes('--prepare')) {
    const bytes = await readFile(destination);
    const data = JSON.parse(bytes.toString('utf8'));
    const coverage = validateBrazilHouseholdIncome(data);
    console.log(JSON.stringify({ mode: 'offline-verify', file: destination, sha256: digest(bytes), bytes: bytes.length, ...coverage }));
    return;
  }
  if (args.includes('--download-source')) {
    const response = await fetch(pdfUrl, { signal: AbortSignal.timeout(25_000) });
    assert.ok(response.ok, `IBGE PDF: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, pdfBytes);
    assert.equal(digest(bytes), pdfSha256, 'IBGE PDF changed; review the source and table before updating');
    await mkdir(cacheDirectory, { recursive: true });
    await writeFile(pdfFile, bytes);
  }
  const pdf = await readFile(pdfFile);
  assert.equal(digest(pdf), pdfSha256, 'Pinned IBGE PDF hash mismatch');
  assert.equal(pdf.length, pdfBytes);
  const geometryBytes = await readFile(resolve(root, regionsFile));
  assert.equal(digest(geometryBytes), regionsSha256, 'Brazil region asset changed; review the identifier mapping');
  const result = buildBrazilHouseholdIncome(JSON.parse(geometryBytes.toString('utf8')), geometryBytes.length);
  const bytes = jsonBytes(result);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  console.log(JSON.stringify({ mode: 'offline-prepare', file: destination, sha256: digest(bytes), bytes: bytes.length, ...result.coverage }));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
