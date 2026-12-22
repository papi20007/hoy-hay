// Todo lo que tiene que ver con fechas.
// Las fechas se manejan como texto "AAAA-MM-DD": así se comparan con < y >
// y nunca cambian por la zona horaria del celular.

const ZONA_HORARIA = "America/El_Salvador";
const UN_DIA = 24 * 60 * 60 * 1000;

// La semana empieza en lunes: 0 = lunes, 6 = domingo
export const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Quita tildes y mayúsculas: "Miércoles" y "miercoles" valen igual
export function sinTildes(texto) {
  return String(texto).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

// ---------- Fechas sueltas ----------

// Qué día es en El Salvador, sin importar dónde esté el dispositivo
export function hoyEnElSalvador(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(ahora);
  const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

// Pasa "AAAA-MM-DD" a milisegundos en UTC, para poder sumar y restar días
function aNumero(fecha) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return Date.UTC(anio, mes - 1, dia);
}

// Rechaza formatos raros y fechas que no existen, como 2026-02-30
export function esFechaValida(fecha) {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  return new Date(aNumero(fecha)).toISOString().slice(0, 10) === fecha;
}

export function sumarDias(fecha, cantidad) {
  return new Date(aNumero(fecha) + cantidad * UN_DIA).toISOString().slice(0, 10);
}

export function diasEntre(desde, hasta) {
  return Math.round((aNumero(hasta) - aNumero(desde)) / UN_DIA);
}

// getUTCDay() empieza en domingo; aquí lo corremos para empezar en lunes
export function diaDeLaSemana(fecha) {
  return (new Date(aNumero(fecha)).getUTCDay() + 6) % 7;
}

// Las siete fechas de la semana de "hoy", de lunes a domingo
export function semanaDe(hoy) {
  const lunes = sumarDias(hoy, -diaDeLaSemana(hoy));
  return DIAS.map((_, i) => sumarDias(lunes, i));
}

// "2026-12-22" -> "22 de diciembre"
export function fechaCorta(fecha) {
  const [, mes, dia] = fecha.split("-").map(Number);
  return `${dia} de ${MESES[mes - 1]}`;
}

// "2026-12-22" -> "22 de diciembre de 2026"
export function fechaLarga(fecha) {
  return `${fechaCorta(fecha)} de ${fecha.slice(0, 4)}`;
}

// "del 1 de diciembre al 22 de diciembre de 2026". Si cambia el año, lo dice en las dos
export function textoDeRango(inicio, fin) {
  const mismoAnio = inicio.slice(0, 4) === fin.slice(0, 4);
  return `del ${mismoAnio ? fechaCorta(inicio) : fechaLarga(inicio)} al ${fechaLarga(fin)}`;
}

// ---------- Vigencia de una oferta ----------

// "futura", "vencida" o "vigente", según sus fechas (ambas incluidas)
export function estadoDeOferta(oferta, hoy) {
  if (hoy < oferta.fechaInicio) return "futura";
  if (hoy > oferta.fechaFin) return "vencida";
  return "vigente";
}

// ¿Se puede usar en esa fecha? Las diarias, además, solo en sus días
export function aplicaEnFecha(oferta, fecha) {
  if (estadoDeOferta(oferta, fecha) !== "vigente") return false;
  if (oferta.tipo === "semanal") return true;
  const nombreDelDia = sinTildes(DIAS[diaDeLaSemana(fecha)]);
  return oferta.dias.some((dia) => sinTildes(dia) === nombreDelDia);
}

// Fechas en que se puede usar, de hoy al domingo.
// Si la oferta no ha empezado devuelve una lista vacía: se oculta hasta su primer día.
export function fechasDeEstaSemana(oferta, hoy) {
  if (estadoDeOferta(oferta, hoy) !== "vigente") return [];
  return semanaDe(hoy).filter((fecha) => fecha >= hoy && aplicaEnFecha(oferta, fecha));
}

export function etiquetaVigencia(oferta, hoy) {
  const quedan = diasEntre(hoy, oferta.fechaFin);
  if (quedan < 0) return "Vencida";
  if (quedan === 0) return "Vence hoy";
  if (quedan === 1) return "Vence mañana";
  return `Quedan ${quedan} días`;
}

// ["martes", "jueves"] -> "martes y jueves"
export function unirConY(palabras) {
  if (palabras.length < 2) return palabras.join("");
  return `${palabras.slice(0, -1).join(", ")} y ${palabras.at(-1)}`;
}

// "Solo los martes", "De lunes a viernes" o "Todos los días"
export function textoDeDias(oferta) {
  if (oferta.tipo === "semanal") return "Todos los días";
  const elegidos = oferta.dias.map(sinTildes);
  const dias = DIAS.filter((dia) => elegidos.includes(sinTildes(dia)));
  if (dias.length === 7) return "Todos los días";

  const primero = DIAS.indexOf(dias[0]);
  const vanSeguidos = dias.every((dia, i) => dia === DIAS[primero + i]);
  if (dias.length > 2 && vanSeguidos) return `De ${dias[0]} a ${dias.at(-1)}`;

  // En plural solo cambian sábado y domingo: "los sábados"
  const plural = dias.map((dia) => (dia.endsWith("s") ? dia : `${dia}s`));
  return `Solo los ${unirConY(plural)}`;
}
