// Utilidades puras (sin DOM ni base de datos), fáciles de probar.

// Convierte un texto de importe a céntimos (entero). Acepta «12,50 €», «1.234,56»,
// «1,234.56», «-12.5», «EUR 3». Devuelve null si no se entiende.
export function parseImporte(texto) {
  if (texto == null) return null;
  let s = String(texto).replace(/[^\d.,-]/g, '');
  s = s.replace(/-/g, '');
  if (!/\d/.test(s)) return null;
  const ultPunto = s.lastIndexOf('.'), ultComa = s.lastIndexOf(',');
  let entero, decimales = '';
  if (ultPunto >= 0 && ultComa >= 0) {
    const sep = ultPunto > ultComa ? '.' : ',';
    const i = s.lastIndexOf(sep);
    entero = s.slice(0, i); decimales = s.slice(i + 1);
  } else if (ultComa >= 0 || ultPunto >= 0) {
    const sep = ultComa >= 0 ? ',' : '.';
    const partes = s.split(sep);
    // «1.234» o «1,234,567»: separador de miles si todos los grupos tienen 3 cifras
    if (partes.length > 2 || (partes.length === 2 && partes[1].length === 3 && sep === '.' )) {
      if (partes.slice(1).every(p => p.length === 3)) { entero = partes.join(''); }
      else { decimales = partes.pop(); entero = partes.join(''); }
    } else { entero = partes[0]; decimales = partes[1] ?? ''; }
  } else entero = s;
  entero = entero.replace(/[.,]/g, '') || '0';
  if (decimales.length > 2) decimales = decimales.slice(0, 2); // se truncan decimales extra
  const cent = parseInt(entero, 10) * 100 + parseInt((decimales + '00').slice(0, 2), 10);
  return Number.isFinite(cent) ? cent : null;
}

const fmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export const euros = cent => fmt.format(cent / 100);

// Clave para agrupar comercios: minúsculas, sin acentos, sin números ni símbolos.
export function claveComercio(c) {
  if (!c) return null;
  const k = c.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return k || null;
}

// Fecha local en formato AAAA-MM-DD y mes AAAA-MM
export const diaISO = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
export const mesISO = d => diaISO(d).slice(0, 7);

// Interpreta una línea de la bandeja: fecha;importe;origen;comercio;nota
export function parseLineaBandeja(linea) {
  const l = linea.trim();
  if (!l || l.startsWith('#')) return null;
  const p = l.split(';');
  if (p.length < 2) return null;
  const importeCent = parseImporte(p[1]);
  if (!importeCent) return null;
  let fecha = new Date(p[0].trim());
  if (isNaN(fecha)) fecha = new Date();
  return {
    clave: l,
    fecha: fecha.toISOString(),
    importeCent,
    origen: (p[2] || 'atajo').trim().toLowerCase() || 'atajo',
    comercio: (p[3] || '').trim() || null,
    nota: p.slice(4).join(';').trim() || null,
  };
}

// Convierte una lista de objetos a CSV con «;» (Excel en español lo abre bien)
export function aCSV(filas, columnas) {
  const esc = v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [columnas.join(';'), ...filas.map(f => columnas.map(c => esc(f[c])).join(';'))].join('\n');
}
