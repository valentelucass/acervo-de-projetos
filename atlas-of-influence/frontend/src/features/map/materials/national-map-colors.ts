import type { MapVisualMode } from '../presentation/map-visual-types';

type ModeColors = readonly [number, number, number];

// Order: Atlas Vivo, Operações, Cidades ao anoitecer. Reference inks come from
// the art direction; these identities must also be used for a future controller.
const referenceColors = new Map<string, ModeColors>([
  ['BRA', [0x28774b, 0x2d603f, 0x399475]],
  ['USA', [0x3b6fa5, 0x3f5786, 0x769cc2]],
  ['PRY', [0xb75a36, 0xa94835, 0xc96548]],
  ['ARG', [0xc3ac73, 0xb8a16e, 0xc4b38c]],
  ['BOL', [0x9a7956, 0x8a7153, 0xa28361]],
  ['URY', [0x4b929b, 0x497d84, 0x79adb1]],
  ['PER', [0x7c6e8a, 0x756081, 0x9f7cb0]],
  ['COL', [0x9c9b68, 0x989265, 0xb2ae83]],
  ['VEN', [0xa96c46, 0x995f3f, 0xc58a62]],
  ['GUY', [0x789e8d, 0x71917e, 0x91b5a2]],
  ['SUR', [0x8f684f, 0x805d48, 0xa1836f]],
  ['FRA', [0x597d97, 0x526b82, 0x91aec3]],
  ['CAN', [0x9c8c65, 0x968363, 0xb2a389]],
  ['MEX', [0x6a8371, 0x637864, 0x8ea491]],
  ['CUB', [0xb78155, 0xa07852, 0xc59c7b]],
  ['CHL', [0x507a7c, 0x496c71, 0x7ba0a2]],
  ['ECU', [0x749d98, 0x6d918b, 0x96bcb6]],
]);

const modePalettes = [
  {
    colors: [0x527864, 0xa6a477, 0x9b734a, 0x6f5152, 0x527c88,
      0xb9a887, 0x858877, 0xa2664b, 0x6c7089, 0x809b93],
    neutral: 0x8f998d, ice: 0xd4ded7,
  },
  {
    colors: [0x3f6752, 0xaaa17b, 0x96734a, 0x76504f, 0x4f6d7d,
      0xc5b18f, 0x7e886c, 0x9a5d46, 0x636681, 0x78988f],
    neutral: 0x9a9889, ice: 0xd8d9cb,
  },
  {
    colors: [0x507b6d, 0xb1ad8a, 0xa4845d, 0x8c5b61, 0x678696,
      0xc6b89e, 0x7e8b6f, 0xb07559, 0x7b7f9e, 0x86a8a1],
    neutral: 0x7d9094, ice: 0xb2c6c9,
  },
] as const;

// Fixed visual groups for the packaged Natural Earth v5.1.2 catalog (258 codes).
// Authored once with code-seeded ordering and a cartographic adjacency pass;
// never recolor from fetch order, selection, zoom, the clock or translated names.
// Groups reuse a coherent set of inks; they do not classify sovereignty or war.
const codeGroups: ReadonlyMap<string, number> = new Map([
  'AIA ASM AUS BDI COK CPV CSI CUW JOR KGZ LVA MHL MWI NCL PAK SEN SVN TTO TUV UMI VGB VNM ZWE'
    + ' ARG ATA BJN BOL BRA BRI BRT CAN CHL CNM COL CUB ECU FRA GRL GUY KAB KAS MEX PER PGA PRY SCR SER SPI SUR URY USA USG VEN',
  'ATC BHR CRI DMA FSM ISL KNA',
  'ALD BHS BWA CHN CIV COG COM GRC LTU MDV MNP MUS PCN PSX RWA SAU SGS SYR THA TON UKR VCT ZMB',
  'ABW AFG AGO ARE BLR BMU BRB BTN CAF CYP CZE DOM EGY ETH FIN GAB GEO GIN GTM HUN IRL IRQ KAZ'
    + ' KHM KIR LBN LCA LIE LKA MAF MKD MMR MNE MNG MSR NIC NPL PAN PHL PNG PRK TLS TZA YEM ZAF',
  'BFA BLM DZA FRO GGY GRD NLD POL SYC TUR VIR VUT WSM',
  'ALB AND AUT BEL BEN BGR BLZ BRN CMR CYN DJI DNK GHA GIB GMB GNB HKG HND HRV HTI IDN IMN IND IRN'
    + ' ISR JAM JEY KOR KWT LAO LBR LBY LSO MAC MAR MDA MDG MLI MOZ NAM OMN PRT QAT RUS SDS SGP SMR SOM SWE SXM UZB VAT WSB',
  'BGD CHE CYM ESB GBR GNQ KEN LUX MLT NFK NOR NRU PLW PRI SDN SHN SLE SLV SOL SRB SWZ TKM WLF',
  'ATG AZE DEU ESP EST ITA JPN MCO MRT NER SPM TCA TGO TUN',
  'ATF BIH CLP ERI FJI FLK GUM HMD IOA KOS MYS PYF ROU SLB STP TCD TWN UGA',
  'ARM COD IOT NGA NIU NZL SAH SVK TJK',
].flatMap((codes, group) => codes.split(' ').map((code) => [code, group] as const)));

// Presentation exceptions only. No parent color is inherited for special units.
const iceCodes = new Set(['ATA', 'GRL', 'KAS', 'SPI']);
const specialCodes = new Set(['BJN', 'BRI', 'BRT', 'CNM', 'KAB', 'PGA', 'SCR', 'SER', 'USG']);

/**
 * Stable national pigment, as 24-bit RGB. Illumination/materials are applied by
 * the renderer separately; this function never reads position, time or control.
 * Unknown/malformed codes are neutral. Invalid runtime modes use Atlas Vivo.
 * A color is a visual identity, not evidence that a catalog unit is simulated.
 */
export function nationalMapColor(code: string, mode: MapVisualMode): number {
  const modeIndex = mode === 'operacoes' ? 1 : mode === 'cidades-ao-anoitecer' ? 2 : 0;
  const palette = modePalettes[modeIndex];
  const trimmed = typeof code === 'string' ? code.trim() : '';
  if (!/^[a-z]{3}$/i.test(trimmed)) return palette.neutral;
  const normalized = trimmed.toUpperCase();
  const group = codeGroups.get(normalized);
  if (group === undefined) return palette.neutral;
  if (iceCodes.has(normalized)) return palette.ice;
  if (specialCodes.has(normalized)) return palette.neutral;
  return referenceColors.get(normalized)?.[modeIndex] ?? palette.colors[group];
}
