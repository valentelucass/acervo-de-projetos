import { useEffect, useState } from 'react';
import { cachedCountryCatalog, countryFlagUrl, loadCountryCatalog } from './country-catalog';
import type { CountryCatalogEntry } from './country-catalog';
import './country-catalog.css';

export interface CountryFlagProps {
  code: string;
  country?: CountryCatalogEntry;
  className?: string;
  decorative?: boolean;
}

export function CountryFlag({ code, country, className = '', decorative = false }: CountryFlagProps) {
  const [resolved, setResolved] = useState<CountryCatalogEntry>();
  const [failedFile, setFailedFile] = useState<string>();
  const entry = country?.code === code ? country : resolved?.code === code ? resolved
    : cachedCountryCatalog()?.byCode.get(code);
  useEffect(() => {
    if (country?.code === code) return;
    const cachedEntry = cachedCountryCatalog()?.byCode.get(code);
    if (cachedEntry) { setResolved(cachedEntry); return; }
    const abort = new AbortController();
    void loadCountryCatalog(abort.signal).then((catalog) => {
      if (!abort.signal.aborted) setResolved(catalog.byCode.get(code));
    }).catch(() => { /* Keep the honest code placeholder if the local catalog is unavailable. */ });
    return () => abort.abort();
  }, [code, country]);
  const file = entry && countryFlagUrl(entry.flag);
  const name = entry?.namePt ?? entry?.name ?? code;
  const label = file ? `Imagem da bandeira indisponível: ${name}`
    : entry?.flag.note ?? `Bandeira indisponível para ${name}`;
  if (!file || file === failedFile) return <span className={`aoi-country-flag aoi-country-flag--fallback ${className}`}
    role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined}
    aria-label={decorative ? undefined : label} title={label}>{code}</span>;
  return <img key={file} className={`aoi-country-flag ${className}`} src={file} loading="lazy" decoding="async"
    alt={decorative ? '' : entry!.flag.alt} aria-hidden={decorative || undefined}
    title={entry!.flag.note} onError={() => setFailedFile(file)} />;
}

export default CountryFlag;
