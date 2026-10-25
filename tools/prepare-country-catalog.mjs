import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, realpath, lstat } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = resolve(root, 'assets/data/country-catalog');
const publicDirectory = resolve(root, 'frontend/public/country-catalog');
const verifyOnly = process.argv.includes('--verify');
const snapshotDate = '2026-10-21';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const jsonBytes = (value) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const meaningful = (value) => typeof value === 'string' && value.trim() && value !== '-99' ? value.trim() : undefined;
async function locked(file, sha256, bytes) {
  const value = await readFile(file);
  assert.equal(digest(value), sha256, `${relative(root, file)}: SHA-256 divergiu`);
  if (bytes !== undefined) assert.equal(value.length, bytes, `${relative(root, file)}: tamanho divergiu`);
  return value;
}

// Preparation deliberately has no fetch/network branch: all authoring sources are pinned local snapshots.
const naturalEarthFile = resolve(root, 'assets/maps/source/ne-10m-admin-0-countries.geojson');
const naturalEarthSha = '239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255';
const naturalEarthBytes = await locked(naturalEarthFile, naturalEarthSha);
const naturalEarth = JSON.parse(naturalEarthBytes);
const placesFile = resolve(root, 'assets/maps/source/ne-10m-populated-places.geojson');
const placesSha = '9b8e3de09048ef00dfc70357dbb9fa324493f214b5e0ae4daf1aa79a8d10116b';
const placesBytes = await locked(placesFile, placesSha);
const preparedPlacesBytes = await readFile(resolve(root, 'frontend/public/maps/world-places.json'));
const places = JSON.parse(preparedPlacesBytes);
const mapBytes = await readFile(resolve(root, 'frontend/public/maps/world.json'));
const map = JSON.parse(mapBytes);
const expectedCodes = new Set(map.features.map((feature) => feature.properties.code));
assert.equal(expectedCodes.size, 258, 'O catálogo selecionável precisa manter 258 unidades');
assert.equal(naturalEarth.features.length, 258);
assert.deepEqual(new Set(naturalEarth.features.map((feature) => feature.properties.ADM0_A3)), expectedCodes);

const ibgeSource = await readJson(resolve(sourceDirectory, 'sources-ibge.json'));
const ibge = JSON.parse(await locked(resolve(sourceDirectory, 'ibge-countries.json'),
  ibgeSource.artifact.sha256, ibgeSource.artifact.bytes));
const byIso3 = new Map(ibge.map((country) => [country.id['ISO-3166-1-ALPHA-3'], country]));
assert.equal(byIso3.size, 193);
const flagsSourceBytes = await readFile(resolve(sourceDirectory, 'sources-flags.json'));
const flagsSource = JSON.parse(flagsSourceBytes);
assert.equal(flagsSource.commit, '7aa5b2bdddd570ece62c812c0cb588ccdc099e2e');
assert.equal(flagsSource.version, '7.5.0');
const flagFiles = new Map(flagsSource.files.map((file) => [file.file, file]));
const supplementalSources = [];
for (const metadataFile of ['supplemental-flags.json', 'sources-afghanistan-flags.json']) {
  const metadataBytes = await readFile(resolve(sourceDirectory, metadataFile));
  const metadata = JSON.parse(metadataBytes);
  assert.equal(metadata.schemaVersion, 1);
  for (const entry of metadata.entries) {
    assert.match(entry.flagCode, /^[a-z][a-z0-9-]*$/);
    assert.equal(entry.license, 'Public domain', `${entry.id}: licença suplementar não confirmada`);
    const localSource = metadataFile === 'sources-afghanistan-flags.json'
      ? `afghanistan-flags/${entry.file}` : entry.file;
    assert.match(localSource, /^(?:supplemental-flags|afghanistan-flags)\/[a-z][a-z0-9-]*\.svg$/);
    const filename = `${entry.flagCode}.svg`;
    flagFiles.set(filename, { ...entry, file: filename, localSource, sourceId: entry.id });
    supplementalSources.push({ ...entry, localSource, metadataFile, metadataBytesSha256: digest(metadataBytes) });
  }
}
const flagOverridesBytes = await readFile(resolve(sourceDirectory, 'flag-overrides.json'));
const flagOverrides = JSON.parse(flagOverridesBytes);
const currencyOverridesBytes = await readFile(resolve(sourceDirectory, 'currency-overrides.json'));
const currencyOverrides = JSON.parse(currencyOverridesBytes);
const sixSource = await readJson(resolve(sourceDirectory, 'sources-six.json'));
await locked(resolve(sourceDirectory, sixSource.artifact.file), sixSource.artifact.sha256, sixSource.artifact.bytes);
const sixAuditBytes = await readFile(resolve(sourceDirectory, 'six-currency-audit.json'));
const sixAudit = JSON.parse(sixAuditBytes);
assert.equal(sixAudit.sixSnapshotSha256, sixSource.artifact.sha256);
assert.equal(sixAudit.ibgeSnapshotSha256, ibgeSource.artifact.sha256);
assert.equal(sixAudit.countryMappings.length, 193);
const auditedCurrencies = new Map(sixAudit.countryMappings.map((country) => [country.mapCode, country.sixCurrencyCodes]));
assert.equal(auditedCurrencies.size, 193);
assert.equal(flagOverrides.schemaVersion, 1);
assert.equal(currencyOverrides.schemaVersion, 1);
for (const code of Object.keys(flagOverrides.entries)) assert.ok(expectedCodes.has(code), `Override extra: ${code}`);
for (const code of Object.keys(currencyOverrides.entries)) assert.ok(expectedCodes.has(code), `Moeda extra: ${code}`);

const sources = [
  { id: 'natural-earth-countries', name: 'Natural Earth — unidades geográficas', version: '5.1.2',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson',
    snapshotDate, referenceDate: null, license: 'Domínio público — Natural Earth', sha256: naturalEarthSha, bytes: naturalEarthBytes.length },
  { id: 'natural-earth-places', name: 'Natural Earth — localidades e capitais cartográficas', version: '5.1.2',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places.geojson',
    snapshotDate, referenceDate: null, license: 'Domínio público — Natural Earth', sha256: placesSha, bytes: placesBytes.length },
  { id: 'ibge-countries', name: 'IBGE — API Países', version: ibgeSource.version, url: ibgeSource.url,
    snapshotDate, referenceDate: null, license: 'Licença específica da API não declarada; atribuição IBGE',
    sha256: ibgeSource.artifact.sha256, bytes: ibgeSource.artifact.bytes },
  { id: 'six-currencies', name: 'SIX — códigos monetários ISO 4217, conferência factual', version: sixSource.version,
    url: sixSource.url, snapshotDate, referenceDate: sixSource.publishedDate,
    license: 'SIX: direitos reservados; licença específica de redistribuição do XML não confirmada',
    sha256: sixSource.artifact.sha256, bytes: sixSource.artifact.bytes },
  { id: 'flag-icons', name: 'flag-icons — desenhos SVG', version: `${flagsSource.version} (${flagsSource.commit})`,
    url: flagsSource.url, snapshotDate, referenceDate: null, license: 'MIT',
    sha256: flagsSource.archive.sha256, bytes: flagsSource.archive.bytes },
];
for (const source of supplementalSources) sources.push({ id: source.id, name: `Wikimedia Commons — ${source.flagCode}`,
  version: source.imageTimestamp ?? source.version, url: source.descriptionUrl,
  snapshotDate, referenceDate: (source.imageTimestamp ?? source.version).slice(0, 10),
  license: `Domínio público — ${source.license}`, sha256: source.sha256, bytes: source.bytes });
const regionNames = { Africa: 'África', Asia: 'Ásia', Europe: 'Europa', Oceania: 'Oceania',
  Americas: 'Américas', Antarctica: 'Antártida', 'Seven seas (open ocean)': 'Oceanos' };
const subregionNames = { 'Northern Africa': 'África setentrional', 'Eastern Africa': 'África oriental',
  'Middle Africa': 'África central', 'Southern Africa': 'África austral', 'Western Africa': 'África ocidental',
  'Northern America': 'América do Norte', 'South America': 'América do Sul', 'Central America': 'América Central',
  Caribbean: 'Caribe', 'Central Asia': 'Ásia central', 'Eastern Asia': 'Ásia oriental', 'Southern Asia': 'Ásia meridional',
  'South-Eastern Asia': 'Sudeste asiático', 'Western Asia': 'Ásia ocidental', 'Eastern Europe': 'Europa oriental',
  'Northern Europe': 'Europa setentrional', 'Southern Europe': 'Europa meridional', 'Western Europe': 'Europa ocidental',
  'Australia and New Zealand': 'Austrália e Nova Zelândia', Melanesia: 'Melanésia', Micronesia: 'Micronésia',
  Polynesia: 'Polinésia', Antarctica: 'Antártida', 'Seven seas (open ocean)': 'Oceanos' };
const statusNames = { Dependency: 'Dependência na cartografia', Lease: 'Área arrendada na cartografia',
  Disputed: 'Unidade com disputa na cartografia', Indeterminate: 'Unidade especial na cartografia',
  Country: 'País/território na cartografia', Sovereignty: 'Unidade soberana na cartografia',
  'Sovereign country': 'País na cartografia' };
const currencyNames = new Intl.DisplayNames(['pt-BR'], { type: 'currency' });
const publishedFlags = new Map();
let profiles = 0;
let capitalFallbacks = 0;
const countries = naturalEarth.features.map(({ properties: property }) => {
  const code = property.ADM0_A3;
  // Only the documented map-code alias is accepted; never inherit a parent's country profile.
  const profile = byIso3.get(code === 'SDS' ? 'SSD' : code);
  const name = meaningful(property.ADMIN);
  const namePt = meaningful(profile?.nome?.abreviado) ?? meaningful(property.NAME_PT);
  const display = namePt ?? name;
  const sourceIds = ['natural-earth-countries'];
  const notes = [];
  const entry = { code, name, ...(namePt && { namePt }), flag: undefined, sourceIds };
  if (profile) {
    profiles++;
    sourceIds.push('ibge-countries', 'six-currencies');
    const capital = meaningful(profile.governo?.capital?.nome);
    if (capital) entry.capital = capital;
    const languages = [...new Set((profile.linguas ?? []).map((language) => meaningful(language.nome)).filter(Boolean))];
    if (languages.length) entry.languages = languages;
    const override = currencyOverrides.entries[code];
    const codes = override?.codes ?? profile['unidades-monetarias'].map((currency) => currency.id['ISO-4217-ALPHA']);
    assert.deepEqual([...new Set(codes)].sort(), [...auditedCurrencies.get(code)].sort(), `${code}: associação monetária diverge da auditoria`);
    assert.ok(codes.length > 0 && codes.every((currency) => /^[A-Z]{3}$/.test(currency)));
    assert.ok(!codes.some((currency) => ['BGN', 'CUC', 'HRK', 'SLL', 'ZWL'].includes(currency)), `${code}: moeda histórica`);
    entry.currencies = [...new Set(codes)].sort().map((currency) => `${currencyNames.of(currency)} (${currency})`);
    entry.region = meaningful(profile.localizacao?.regiao?.nome);
    entry.subregion = meaningful(profile.localizacao?.['regiao-intermediaria']?.nome)
      ?? meaningful(profile.localizacao?.['sub-regiao']?.nome);
    entry.status = 'País no perfil IBGE';
    notes.push('Capital e idiomas conforme o perfil IBGE; ano de referência não declarado e lista de sedes/idiomas não necessariamente exaustiva.');
    if (override) notes.push(override.note);
    // The profile's numeric area has no declared reference year: omit it rather than invent one.
  } else {
    entry.region = regionNames[property.REGION_UN] ?? meaningful(property.REGION_UN);
    entry.subregion = subregionNames[property.SUBREGION] ?? meaningful(property.SUBREGION);
    entry.status = statusNames[property.TYPE] ?? 'Unidade geográfica do catálogo';
    notes.push('Unidade geográfica sem perfil na API Países do IBGE deste snapshot; campos ausentes não foram herdados de outro país.');
    const capitals = places.features.filter((place) => place.properties.countryCode === code && place.properties.isCapital)
      .sort((a, b) => (a.properties.labelRank ?? 9) - (b.properties.labelRank ?? 9));
    if (capitals.length) {
      entry.capital = capitals.map((place) => place.properties.namePt ?? place.properties.name).join(' / ');
      sourceIds.push('natural-earth-places'); capitalFallbacks++;
      notes.push('Capital indicada pela cartografia Natural Earth 5.1.2, sem ano de referência declarado.');
    }
    if (property.TYPE === 'Dependency' && meaningful(property.SOVEREIGNT)) {
      entry.sovereignty = `Vínculo cartográfico: ${property.SOVEREIGNT} (Natural Earth 5.1.2)`;
    }
  }
  const override = flagOverrides.entries[code];
  const flagCode = override?.flagCode ?? (/^[A-Z]{2}$/.test(property.ISO_A2_EH) ? property.ISO_A2_EH.toLowerCase() : undefined);
  const status = override?.status ?? (flagCode ? 'available' : 'unavailable');
  if (status === 'available') {
    assert.ok(flagCode && /^[a-z][a-z0-9-]*$/.test(flagCode), `${code}: código visual ausente`);
    const filename = `${flagCode}.svg`;
    const file = flagFiles.get(filename);
    assert.ok(file, `${code}: bandeira fora da fonte pinada: ${filename}`);
    assert.ok(!flagsSource.exceptions.some((exception) => exception.file === filename
      && ['unavailable', 'not-applicable'].includes(exception.recommendedUse)), `${code}: arte histórica/não oficial bloqueada`);
    entry.flag = { file: `flags/${filename}`, status, alt: override?.alt ?? `Bandeira exibida para ${display}`,
      ...(override?.note && { note: override.note }), sourceId: file.sourceId ?? 'flag-icons', sha256: file.sha256, bytes: file.bytes };
    sourceIds.push(file.sourceId ?? 'flag-icons'); publishedFlags.set(filename, file);
    if (code === 'AFG' && flagCode === 'afghanistan-emirate') {
      const historical = flagFiles.get('af.svg');
      assert.ok(historical, 'Variante histórica afegã precisa de fonte');
      entry.flag.alternatives = [{ file: 'flags/af.svg', status: 'available',
        alt: 'Bandeira tricolor da República Islâmica do Afeganistão — versão histórica, uso diplomático documentado em 2025',
        note: 'Variante histórica/diplomática; não é a bandeira branca das autoridades de facto. Uso registrado pela embaixada em Canberra em 24/08/2025.',
        sourceId: 'flag-icons', sha256: historical.sha256, bytes: historical.bytes }];
      sourceIds.push('flag-icons'); publishedFlags.set('af.svg', historical);
    }
  } else {
    assert.ok(['unavailable', 'not-applicable'].includes(status));
    entry.flag = { status, alt: `Sem imagem de bandeira validada para ${display}`,
      note: override?.note ?? 'Imagem de bandeira não validada para esta unidade; marcador neutro.' };
  }
  if (override?.note) notes.push(override.note);
  entry.notes = notes;
  return entry;
}).sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
assert.equal(profiles, 193);
assert.equal(new Set(countries.map((country) => country.code)).size, 258);

const catalog = { schemaVersion: 1, snapshotDate, sources, countries };
const catalogBytes = jsonBytes(catalog);
const outputs = new Map([['catalog.json', catalogBytes]]);
for (const [file, metadata] of [...publishedFlags].sort(([a], [b]) => a < b ? -1 : 1)) {
  assert.match(file, /^[a-z][a-z0-9-]*\.svg$/);
  const bytes = await locked(resolve(sourceDirectory, metadata.localSource ?? `flags-source/${file}`), metadata.sha256, metadata.bytes);
  const svg = bytes.toString('utf8');
  assert.match(svg, /<svg[\s>]/);
  assert.ok(!/<(?:script|foreignObject|image|iframe|object)\b|\bon[a-z]+\s*=|<!ENTITY|<!DOCTYPE/i.test(svg), `${file}: SVG ativo`);
  for (const match of svg.matchAll(/(?:href\s*=\s*["']([^"']+)|url\(\s*["']?([^\s)'";]+))/gi)) {
    assert.ok((match[1] ?? match[2]).startsWith('#'), `${file}: referência externa`);
  }
  outputs.set(`flags/${file}`, bytes);
}
const mit = await locked(resolve(sourceDirectory, flagsSource.licenseFile), flagsSource.licenseSha256);
outputs.set('flag-icons-LICENSE.txt', mit);
outputs.set('NOTICE.md', Buffer.from('# Fontes do catálogo geográfico\n\n'
  + 'Bandeiras: flag-icons 7.5.0, commit ' + flagsSource.commit + ', licença MIT em flag-icons-LICENSE.txt.\n'
  + 'SVGs suplementares de Somalilândia, norte de Chipre e autoridades de facto do Afeganistão: domínio público conforme metadados Commons preservados, sem redesenho.\n'
  + 'Afeganistão: bandeira branca restabelecida em 2021; tricolor histórica/diplomática identificada como variante. Saara Ocidental: símbolo da RASD explicitamente identificado.\n'
  + 'Cartografia: Natural Earth 5.1.2, domínio público. Perfis: IBGE — API Países 1.0.0; licença específica da API não declarada.\n'
  + 'Moedas: conferência factual pela SIX List One publicada em ' + sixSource.publishedDate + '; XML de auditoria não distribuído no runtime. Direitos reservados; licença específica de redistribuição não confirmada.\n'
  + 'Coleta em 21/10/2026 não é ano de referência dos fatos. População/PIB e áreas sem ano foram omitidos.\n'
  + 'Exceções de bandeira são explícitas; ausência de imagem não significa ausência de bandeira ou posição sobre reconhecimento.\n'));
const manifest = { schemaVersion: 1, snapshotDate, catalog: { file: 'catalog.json', bytes: catalogBytes.length, sha256: digest(catalogBytes) },
  coverage: { units: countries.length, flags: countries.filter((country) => country.flag.status === 'available').length,
    unavailable: countries.filter((country) => country.flag.status === 'unavailable').map((country) => country.code),
    notApplicable: countries.filter((country) => country.flag.status === 'not-applicable').map((country) => country.code),
    uniqueFlagFiles: publishedFlags.size, ibgeProfiles: profiles, capitalFallbacks },
  inputs: { mapSha256: digest(mapBytes), preparedPlacesSha256: digest(preparedPlacesBytes), flagsSourceSha256: digest(flagsSourceBytes),
    flagOverridesSha256: digest(flagOverridesBytes), currencyOverridesSha256: digest(currencyOverridesBytes),
    currencyAuditSha256: digest(sixAuditBytes),
    supplementalSources: supplementalSources.map((source) => ({ file: source.metadataFile, sha256: source.metadataBytesSha256 })) },
  files: [...outputs].map(([file, bytes]) => ({ file, bytes: bytes.length, sha256: digest(bytes) })),
  omissions: ['População e PIB não coletados.', 'Área omitida: nenhum perfil declara ano de referência.',
    'Histórico textual e XML SIX permanecem somente na autoria/auditoria.'] };
outputs.set('manifest.json', jsonBytes(manifest));

async function publish(directory) {
  if (!verifyOnly) await mkdir(resolve(directory, 'flags'), { recursive: true });
  const actualRoot = await realpath(root); const actualDirectory = await realpath(directory);
  const remainder = relative(actualRoot, actualDirectory);
  assert.ok(remainder && !isAbsolute(remainder) && remainder !== '..' && !remainder.startsWith(`..${sep}`));
  for (const [file, bytes] of outputs) {
    assert.match(file, /^(?:[a-z-]+\.(?:json|md|txt)|NOTICE\.md|flag-icons-LICENSE\.txt|flags\/[a-z][a-z0-9-]*\.svg)$/);
    const target = resolve(actualDirectory, file);
    try { const stat = await lstat(target); assert.ok(stat.isFile() && !stat.isSymbolicLink(), `Destino inseguro: ${file}`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (verifyOnly) assert.ok((await readFile(target)).equals(bytes), `Cópia divergente: ${relative(root, target)}`);
    else await writeFile(target, bytes);
  }
  const actualFlags = (await readdir(resolve(actualDirectory, 'flags'))).sort();
  assert.deepEqual(actualFlags, [...publishedFlags.keys()].sort(), 'Arquivos extras de bandeira; preservar e revisar antes de publicar');
}
await publish(sourceDirectory);
await publish(publicDirectory);
console.log(JSON.stringify({ mode: verifyOnly ? 'verified-offline' : 'prepared-offline', ...manifest.coverage,
  catalogBytes: catalogBytes.length, svgBytes: [...outputs].filter(([file]) => file.endsWith('.svg')).reduce((sum, [, bytes]) => sum + bytes.length, 0),
  catalogSha256: manifest.catalog.sha256 }, null, 2));
