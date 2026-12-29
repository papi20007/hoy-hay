// Cuenta visitas de forma anónima: solo suma números, no guarda quién entró.
// El panel de administrador lee esos mismos números.

import { CONTADOR, DIRECCIONES, ESPACIO } from "./config.js";
import { hoyEnElSalvador } from "./fechas.js";

// Los nombres de cada contador. El servicio acepta hasta 64 letras
export const claves = {
  total: "visitas-total",
  visitas: (fecha) => `visitas-${fecha}`,
  personas: (fecha) => `personas-${fecha}`,
  hora: (fecha, hora) => `hora-${fecha}-${hora}`,
  oferta: (id) => `oferta-${id}`.slice(0, 64),
};

export function horaEnElSalvador(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/El_Salvador", hour: "2-digit", hourCycle: "h23" }).format(ahora);
}

// localStorage puede estar bloqueado en modo privado: eso no debe romper la página
function leer(almacen, clave) {
  try { return globalThis[almacen].getItem(clave); } catch { return null; }
}
function guardar(almacen, clave, valor) {
  try { globalThis[almacen].setItem(clave, valor); } catch { /* sin permiso para guardar */ }
}

// No se cuentan las pruebas en la computadora, los robots, el administrador
// ni quien pidió en su navegador que no lo midan
function seCuenta() {
  return DIRECCIONES.includes(location.hostname)
    && !navigator.webdriver
    && !navigator.globalPrivacyControl
    && leer("localStorage", "hoyhay-no-contar") !== "si";
}

function sumar(clave) {
  // Si el contador falla o está caído, la página sigue igual
  fetch(`${CONTADOR}/hit/${ESPACIO}/${clave}`, { keepalive: true, referrerPolicy: "no-referrer" }).catch(() => {});
}

// Una visita por pestaña y una persona por dispositivo al día
export function contarVisita() {
  if (!seCuenta()) return;
  const hoy = hoyEnElSalvador();
  if (leer("sessionStorage", "hoyhay-visita") !== hoy) {
    guardar("sessionStorage", "hoyhay-visita", hoy);
    sumar(claves.total);
    sumar(claves.visitas(hoy));
    sumar(claves.hora(hoy, horaEnElSalvador()));
  }
  if (leer("localStorage", "hoyhay-dia") !== hoy) {
    guardar("localStorage", "hoyhay-dia", hoy);
    sumar(claves.personas(hoy));
  }
}

// Cada oferta cuenta una vez por pestaña, aunque la abran varias veces
export function contarOferta(id) {
  if (!seCuenta() || leer("sessionStorage", `hoyhay-${id}`)) return;
  guardar("sessionStorage", `hoyhay-${id}`, "1");
  sumar(claves.oferta(id));
}
