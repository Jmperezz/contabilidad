// Capa de datos sobre IndexedDB (la base de datos del navegador, solo en este dispositivo).
const NOMBRE = 'contabilidad', VERSION = 1;
let db;

export function abrir() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('cuentas', { keyPath: 'id' });
      d.createObjectStore('categorias', { keyPath: 'id' });
      const m = d.createObjectStore('movimientos', { keyPath: 'id' });
      m.createIndex('fecha', 'fecha');
      m.createIndex('comercioClave', 'comercioClave');
      d.createObjectStore('meta', { keyPath: 'clave' }); // ajustes y líneas de bandeja ya importadas
    };
    r.onsuccess = () => { db = r.result; ok(db); };
    r.onerror = () => mal(r.error);
  });
}

const tx = (almacen, modo = 'readonly') => db.transaction(almacen, modo).objectStore(almacen);
const prom = req => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });

export const todos = almacen => prom(tx(almacen).getAll());
export const obtener = (almacen, id) => prom(tx(almacen).get(id));
export const guardar = (almacen, obj) => prom(tx(almacen, 'readwrite').put(obj));
export const borrar = (almacen, id) => prom(tx(almacen, 'readwrite').delete(id));

// Movimientos entre dos fechas ISO [desde, hasta)
export const movimientosEntre = (desde, hasta) =>
  prom(tx('movimientos').index('fecha').getAll(IDBKeyRange.bound(desde, hasta, false, true)));

export const movimientosDeComercio = clave =>
  prom(tx('movimientos').index('comercioClave').getAll(clave));

// Sustituye todo el contenido (para restaurar una copia de seguridad)
export function reemplazarTodo(datos) {
  return new Promise((ok, mal) => {
    const almacenes = ['cuentas', 'categorias', 'movimientos', 'meta'];
    const t = db.transaction(almacenes, 'readwrite');
    for (const a of almacenes) {
      const s = t.objectStore(a); s.clear();
      for (const o of datos[a] || []) s.put(o);
    }
    t.oncomplete = ok; t.onerror = () => mal(t.error);
  });
}

// Pide al navegador que no borre los datos si falta espacio
export const pedirPersistencia = () => navigator.storage?.persist?.();
