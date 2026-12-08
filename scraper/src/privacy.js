import { load } from './config.js';
export function redact(text) {
  text = String(text);
  for (const alias of load('keywords').native_script_aliases) {
    const native = String.fromCodePoint(...alias.codepoints.split(' ').map(x => parseInt(x, 16)));
    text = text.replaceAll(native, `${alias.latin} (${alias.english})`);
  }
  text = text.replace(/[\u0900-\u097f\u0c80-\u0cff]+/g, '[English translation required]');
  if (/\b(politics|communal|religious|beaten by|abused by|my address|my home|owner'?s? address|finder'?s? address)\b/i.test(text)) return '[Sensitive details withheld; review the original source with appropriate access.]';
  return String(text).replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email removed]').replace(/(?:\+?91[ -]?)?[6-9]\d(?:[ -]?\d){8}\b/g, '[phone removed]').replace(/\b(?:flat|house|door)\s*(?:no\.?|number|#)?\s*[A-Z0-9/-]+[^\n,.]*/gi, '[private address removed]').replace(/https?:\/\/[^\s]+/gi, '[link withheld]');
}
export function publicIncident(row) {
  const data = typeof row.data === 'string' ? JSON.parse(row.data) : row;
  const { original_text, source_url, ...safe } = data;
  if (safe.geo?.lat != null) safe.geo = { ...safe.geo, lat: +safe.geo.lat.toFixed(3), lon: +safe.geo.lon.toFixed(3), accuracy_m: Math.max(100, safe.geo.accuracy_m ?? 100) };
  return safe;
}
