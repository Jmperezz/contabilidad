import * as db from './db.js';
import { parseImporte, euros, claveComercio, diaISO, mesISO, parseLineaBandeja, aCSV } from './util.js';

const $ = s => document.querySelector(s);
const CUENTA_ID = 'principal';
const CATEGORIAS_INICIALES = [
  ['hogar', 'Hogar', '🏠', 'gasto'], ['alimentacion', 'Alimentación', '🛒', 'gasto'],
  ['restaurantes', 'Restaurantes', '🍽️', 'gasto'], ['transporte', 'Transporte', '🚗', 'gasto'],
  ['ocio', 'Ocio', '🎬', 'gasto'], ['salud', 'Salud', '💊', 'gasto'],
  ['suscripciones', 'Suscripciones', '🔁', 'gasto'], ['ropa', 'Ropa', '👕', 'gasto'],
  ['otros', 'Otros', '📦', 'gasto'],
  ['nomina', 'Nómina', '💼', 'ingreso'], ['dividendos', 'Dividendos e intereses', '📈', 'ingreso'],
  ['otros-ingresos', 'Otros ingresos', '💶', 'ingreso'],
];

const estado = { mes: mesISO(new Date()), soloPendientes: false, categorias: [], cuenta: null, editando: null, catSel: null };

// ---------- Arranque ----------
async function iniciar() {
  await db.abrir();
  db.pedirPersistencia();
  if (!(await db.obtener('cuentas', CUENTA_ID))) {
    await db.guardar('cuentas', { id: CUENTA_ID, nombre: 'Cuenta principal', tipo: 'banco', saldoInicialCent: 0, fechaSaldoInicial: diaISO(new Date()), orden: 0, archivada: false });
    for (const [id, nombre, icono, tipo] of CATEGORIAS_INICIALES)
      await db.guardar('categorias', { id, nombre, icono, tipo, orden: CATEGORIAS_INICIALES.findIndex(c => c[0] === id), archivada: false });
  }
  await recargarBase();
  enlazarEventos();
  await pintar();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
}

async function recargarBase() {
  estado.categorias = (await db.todos('categorias')).sort((a, b) => a.orden - b.orden);
  estado.cuenta = await db.obtener('cuentas', CUENTA_ID);
}
const categoria = id => estado.categorias.find(c => c.id === id);

// ---------- Vista del mes ----------
function rangoMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return [new Date(a, m - 1, 1).toISOString(), new Date(a, m, 1).toISOString()];
}

async function pintar() {
  const [desde, hasta] = rangoMes(estado.mes);
  const movs = (await db.movimientosEntre(desde, hasta)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const [a, m] = estado.mes.split('-').map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  $('#titulo-mes').textContent = t[0].toUpperCase() + t.slice(1);

  let gastos = 0, ingresos = 0;
  for (const x of movs) x.tipo === 'ingreso' ? ingresos += x.importeCent : gastos += x.importeCent;
  $('#total-gastos').textContent = euros(gastos);
  $('#total-ingresos').textContent = euros(ingresos);
  $('#saldo-cuenta').textContent = euros(await saldoCuenta());

  // Pendientes de revisar (de cualquier mes)
  const pendientes = (await db.todos('movimientos')).filter(x => x.pendienteRevisar);
  const aviso = $('#ver-pendientes');
  aviso.hidden = pendientes.length === 0 && !estado.soloPendientes;
  aviso.textContent = estado.soloPendientes ? '✕ Ver todo el mes'
    : `⚠︎ ${pendientes.length} ${pendientes.length === 1 ? 'movimiento pendiente' : 'movimientos pendientes'} de revisar`;

  const lista = estado.soloPendientes ? pendientes.sort((a, b) => b.fecha.localeCompare(a.fecha)) : movs;
  const cont = $('#lista');
  cont.innerHTML = '';
  if (!lista.length) { cont.innerHTML = '<p class="vacio">Sin movimientos. Pulsa + para añadir uno.</p>'; return; }

  // Agrupar por día
  const porDia = new Map();
  for (const x of lista) { const d = diaISO(x.fecha); if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(x); }
  for (const [dia, items] of porDia) {
    const neto = items.reduce((s, x) => s + (x.tipo === 'ingreso' ? x.importeCent : -x.importeCent), 0);
    const cab = document.createElement('div');
    cab.className = 'dia';
    cab.innerHTML = `<span>${new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</span><span>${euros(neto)}</span>`;
    cont.append(cab);
    items.forEach((x, i) => {
      const c = categoria(x.categoriaId);
      const b = document.createElement('button');
      b.className = 'mov' + (x.pendienteRevisar ? ' pendiente' : '') + (i === items.length - 1 ? ' ultimo' : '');
      const titulo = x.comercio || c?.nombre || 'Sin categoría';
      const sub = x.pendienteRevisar ? 'Pendiente de revisar' : [c?.nombre, x.nota].filter(Boolean).join(' · ');
      b.innerHTML = `<span class="emoji">${c?.icono ?? '❓'}</span><span class="txt"><div></div><div class="sub"></div></span><span class="imp ${x.tipo}">${x.tipo === 'ingreso' ? '+' : '−'}${euros(x.importeCent)}</span>`;
      b.querySelector('.txt div').textContent = titulo;   // textContent evita inyectar HTML
      b.querySelector('.sub').textContent = sub;
      b.onclick = () => abrirHoja(x);
      cont.append(b);
    });
  }
}

// Saldo = saldo inicial + ingresos − gastos desde la fecha del saldo inicial
async function saldoCuenta() {
  const c = estado.cuenta;
  const desde = new Date(c.fechaSaldoInicial + 'T00:00').toISOString();
  const movs = (await db.todos('movimientos')).filter(x => x.cuentaId === c.id && x.fecha >= desde);
  return movs.reduce((s, x) => s + (x.tipo === 'ingreso' ? x.importeCent : -x.importeCent), c.saldoInicialCent);
}

function cambiarMes(delta) {
  const [a, m] = estado.mes.split('-').map(Number);
  estado.mes = mesISO(new Date(a, m - 1 + delta, 15));
  estado.soloPendientes = false;
  pintar();
}

// ---------- Hoja de alta y edición ----------
function pintarCategorias(tipo, sugerida) {
  const cont = $('#f-categorias');
  cont.innerHTML = '';
  for (const c of estado.categorias.filter(c => c.tipo === tipo && !c.archivada)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span>${c.icono}</span>`;
    b.append(c.nombre);
    if (c.id === estado.catSel) b.classList.add('sel');
    else if (c.id === sugerida) b.classList.add('sug');
    b.onclick = () => { estado.catSel = estado.catSel === c.id ? null : c.id; pintarCategorias(tipo, sugerida); };
    cont.append(b);
  }
}

// Categoría más usada para un comercio en movimientos ya revisados
async function sugerirCategoria(comercio) {
  const clave = claveComercio(comercio);
  if (!clave) return null;
  const cuenta = {};
  for (const x of await db.movimientosDeComercio(clave))
    if (x.categoriaId && !x.pendienteRevisar) cuenta[x.categoriaId] = (cuenta[x.categoriaId] || 0) + 1;
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const tipoSel = () => document.querySelector('input[name=tipo]:checked').value;

async function abrirHoja(mov = null) {
  estado.editando = mov;
  estado.catSel = mov?.categoriaId ?? null;
  $('#hoja-titulo').textContent = mov ? (mov.pendienteRevisar ? 'Revisar movimiento' : 'Editar movimiento') : 'Nuevo movimiento';
  document.querySelector(`input[name=tipo][value=${mov?.tipo ?? 'gasto'}]`).checked = true;
  $('#f-importe').value = mov ? (mov.importeCent / 100).toFixed(2).replace('.', ',') : '';
  $('#f-comercio').value = mov?.comercio ?? '';
  $('#f-nota').value = mov?.nota ?? '';
  $('#f-fecha').value = diaISO(mov?.fecha ?? new Date());
  $('#btn-borrar').hidden = !mov;
  const sugerida = mov && !mov.categoriaId ? await sugerirCategoria(mov.comercio) : null;
  if (mov?.pendienteRevisar && sugerida) estado.catSel = sugerida; // propone la sugerencia ya marcada
  pintarCategorias(tipoSel(), sugerida);
  $('#hoja').showModal();
  if (!mov) $('#f-importe').focus();
}

async function guardarHoja() {
  const importeCent = parseImporte($('#f-importe').value);
  if (!importeCent) { toast('Escribe un importe'); return false; }
  const previo = estado.editando;
  const comercio = $('#f-comercio').value.trim() || null;
  // Conserva la hora original si no cambia el día; si es nuevo, usa la hora actual
  const dia = $('#f-fecha').value || diaISO(new Date());
  let fecha;
  if (previo && diaISO(previo.fecha) === dia) fecha = previo.fecha;
  else { const ahora = new Date(); const [a, m, d] = dia.split('-').map(Number); fecha = new Date(a, m - 1, d, ahora.getHours(), ahora.getMinutes(), ahora.getSeconds()).toISOString(); }
  await db.guardar('movimientos', {
    ...(previo ?? {}),
    id: previo?.id ?? crypto.randomUUID(),
    fecha, tipo: tipoSel(), importeCent,
    cuentaId: previo?.cuentaId ?? CUENTA_ID,
    categoriaId: estado.catSel,
    comercio, comercioClave: claveComercio(comercio),
    nota: $('#f-nota').value.trim() || null,
    origen: previo?.origen ?? 'manual',
    pendienteRevisar: !estado.catSel,
  });
  if (!previo) estado.mes = mesISO(fecha);
  toast(estado.catSel ? 'Guardado' : 'Guardado como pendiente de revisar');
  return true;
}

// ---------- Bandeja de atajos ----------
async function importarBandeja(texto) {
  let nuevos = 0, repetidos = 0, ilegibles = 0;
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea.trim()) continue;
    const p = parseLineaBandeja(linea);
    if (!p) { ilegibles++; continue; }
    if (await db.obtener('meta', 'bandeja:' + p.clave)) { repetidos++; continue; }
    const comercioClave = claveComercio(p.comercio);
    await db.guardar('movimientos', {
      id: crypto.randomUUID(), fecha: p.fecha, tipo: 'gasto', importeCent: p.importeCent, cuentaId: CUENTA_ID,
      categoriaId: null, comercio: p.comercio, comercioClave, nota: p.nota, origen: p.origen, pendienteRevisar: true,
    });
    await db.guardar('meta', { clave: 'bandeja:' + p.clave, importado: new Date().toISOString() });
    nuevos++;
  }
  toast(`${nuevos} nuevos` + (repetidos ? `, ${repetidos} ya importados` : '') + (ilegibles ? `, ${ilegibles} ${ilegibles === 1 ? 'línea no válida' : 'líneas no válidas'}` : ''));
  if (nuevos) estado.soloPendientes = true;
}

// ---------- Copias de seguridad ----------
function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function exportarJSON() {
  const datos = { app: 'contabilidad', version: 1, exportado: new Date().toISOString() };
  for (const a of ['cuentas', 'categorias', 'movimientos', 'meta']) datos[a] = await db.todos(a);
  descargar(`contabilidad-${diaISO(new Date())}.json`, JSON.stringify(datos, null, 1), 'application/json');
}

async function exportarCSV() {
  const movs = (await db.todos('movimientos')).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const filas = movs.map(x => ({
    fecha: diaISO(x.fecha), tipo: x.tipo,
    importe: ((x.tipo === 'ingreso' ? 1 : -1) * x.importeCent / 100).toFixed(2).replace('.', ','),
    categoria: categoria(x.categoriaId)?.nombre ?? '', comercio: x.comercio ?? '', nota: x.nota ?? '',
    cuenta: estado.cuenta.nombre, origen: x.origen, pendiente: x.pendienteRevisar ? 'sí' : '',
  }));
  // El BOM inicial hace que Excel reconozca los acentos
  descargar(`movimientos-${diaISO(new Date())}.csv`, '﻿' + aCSV(filas, Object.keys(filas[0] ?? { fecha: 0 })), 'text/csv');
}

async function restaurarJSON(texto) {
  const datos = JSON.parse(texto);
  if (datos.app !== 'contabilidad') throw new Error('No es una copia de esta app');
  if (!confirm(`Se sustituirán todos los datos actuales por la copia del ${datos.exportado?.slice(0, 10)} (${datos.movimientos.length} movimientos). ¿Continuar?`)) return;
  await db.reemplazarTodo(datos);
  await recargarBase();
  toast('Copia restaurada');
}

function elegirArchivo(accept) {
  return new Promise(ok => {
    const inp = $('#selector-archivo');
    inp.accept = accept; inp.value = '';
    inp.onchange = () => inp.files[0] ? inp.files[0].text().then(ok) : ok(null);
    inp.click();
  });
}

// ---------- Ajustes ----------
function abrirAjustes() {
  $('#cuenta-nombre').value = estado.cuenta.nombre;
  $('#cuenta-saldo').value = (estado.cuenta.saldoInicialCent / 100).toFixed(2).replace('.', ',');
  $('#cuenta-fecha').value = estado.cuenta.fechaSaldoInicial;
  $('#vista-mes').hidden = true; $('#vista-ajustes').hidden = false;
}
function cerrarAjustes() { $('#vista-ajustes').hidden = true; $('#vista-mes').hidden = false; pintar(); }

// ---------- Eventos ----------
function enlazarEventos() {
  $('#mes-ant').onclick = () => cambiarMes(-1);
  $('#mes-sig').onclick = () => cambiarMes(1);
  $('#nuevo').onclick = () => abrirHoja();
  $('#ver-pendientes').onclick = () => { estado.soloPendientes = !estado.soloPendientes; pintar(); };
  document.querySelectorAll('input[name=tipo]').forEach(r => r.onchange = () => { estado.catSel = null; pintarCategorias(tipoSel()); });

  // Sugerencia de categoría al escribir el comercio
  $('#f-comercio').addEventListener('change', async () => {
    const sug = await sugerirCategoria($('#f-comercio').value);
    if (sug && !estado.catSel && categoria(sug)?.tipo === tipoSel()) { estado.catSel = sug; }
    pintarCategorias(tipoSel(), sug);
  });

  $('#form-mov').addEventListener('submit', async e => {
    const accion = e.submitter?.value;
    if (accion === 'guardar') {
      e.preventDefault();
      if (await guardarHoja()) { $('#hoja').close(); pintar(); }
    } else if (accion === 'borrar') {
      e.preventDefault();
      if (confirm('¿Borrar este movimiento?')) { await db.borrar('movimientos', estado.editando.id); $('#hoja').close(); pintar(); }
    }
  });

  $('#abrir-ajustes').onclick = abrirAjustes;
  $('#cerrar-ajustes').onclick = cerrarAjustes;
  $('#guardar-cuenta').onclick = async () => {
    const saldo = $('#cuenta-saldo').value.trim();
    const cent = saldo === '' ? 0 : parseImporte(saldo);
    if (cent == null) { toast('Saldo no válido'); return; }
    const negativo = saldo.trim().startsWith('-');
    estado.cuenta = { ...estado.cuenta, nombre: $('#cuenta-nombre').value.trim() || 'Cuenta principal',
      saldoInicialCent: negativo ? -cent : cent, fechaSaldoInicial: $('#cuenta-fecha').value || diaISO(new Date()) };
    await db.guardar('cuentas', estado.cuenta);
    toast('Cuenta guardada');
  };
  $('#importar-bandeja').onclick = async () => {
    const t = await elegirArchivo('.csv,.txt,text/plain,text/csv');
    if (t != null) { await importarBandeja(t); cerrarAjustes(); }
  };
  $('#exportar-json').onclick = exportarJSON;
  $('#exportar-csv').onclick = exportarCSV;
  $('#importar-json').onclick = async () => {
    const t = await elegirArchivo('.json,application/json');
    if (t != null) { try { await restaurarJSON(t); } catch (err) { toast('Error: ' + err.message); } }
  };
}

let tToast;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('visible');
  clearTimeout(tToast); tToast = setTimeout(() => t.classList.remove('visible'), 2500);
}

iniciar();
