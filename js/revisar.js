// Reglas para saber si una oferta está bien escrita.
// Las usan el validador (npm run validar) y la página, que esconde las que vienen mal.

import { DIAS, esFechaValida, sinTildes } from "./fechas.js";
import { CATEGORIAS, MAXIMO_DESTACADAS, TARJETAS } from "./ofertas.js";

const TEXTOS_OBLIGATORIOS = ["id", "negocio", "titulo", "descripcion", "categoria", "tipo",
  "fechaInicio", "fechaFin", "zona", "condiciones", "enlaceFuente", "fechaVerificada"];
const FECHAS = ["fechaInicio", "fechaFin", "fechaVerificada"];
const NOMBRES_DE_DIAS = DIAS.map(sinTildes);

const esTexto = (valor) => typeof valor === "string" && valor.trim() !== "";
const falta = (valor) => valor === undefined || valor === null;

function esEnlaceWeb(texto) {
  try {
    return ["http:", "https:"].includes(new URL(texto).protocol);
  } catch {
    return false;
  }
}

// Devuelve una lista de errores. Lista vacía = la oferta está bien.
export function revisarOferta(oferta) {
  if (typeof oferta !== "object" || oferta === null || Array.isArray(oferta)) {
    return ["no es una oferta: tiene que ir entre llaves { }"];
  }
  const errores = [];

  for (const campo of TEXTOS_OBLIGATORIOS) {
    if (!esTexto(oferta[campo])) errores.push(`falta el campo "${campo}"`);
  }
  if (typeof oferta.destacada !== "boolean") errores.push('"destacada" tiene que ser true o false');

  // El id va en el enlace para compartir, por eso no lleva espacios ni tildes
  if (esTexto(oferta.id) && !/^[a-z0-9-]+$/.test(oferta.id)) {
    errores.push('"id" solo puede llevar minúsculas, números y guiones');
  }
  if (esTexto(oferta.categoria) && !Object.hasOwn(CATEGORIAS, oferta.categoria)) {
    errores.push(`la categoría "${oferta.categoria}" no existe. Usá: ${Object.keys(CATEGORIAS).join(", ")}`);
  }
  if (esTexto(oferta.enlaceFuente) && !esEnlaceWeb(oferta.enlaceFuente)) {
    errores.push('"enlaceFuente" tiene que empezar con https:// o http://');
  }

  // Fechas
  for (const campo of FECHAS) {
    if (esTexto(oferta[campo]) && !esFechaValida(oferta[campo])) {
      errores.push(`"${campo}" no es una fecha válida: "${oferta[campo]}". Usá AAAA-MM-DD`);
    }
  }
  if (esFechaValida(oferta.fechaInicio) && esFechaValida(oferta.fechaFin) && oferta.fechaFin < oferta.fechaInicio) {
    errores.push('"fechaFin" es anterior a "fechaInicio"');
  }

  // Tipo y días
  if (esTexto(oferta.tipo) && !["diaria", "semanal"].includes(oferta.tipo)) {
    errores.push(`el tipo "${oferta.tipo}" no existe. Usá "diaria" o "semanal"`);
  }
  if (oferta.tipo === "diaria") {
    if (!Array.isArray(oferta.dias) || oferta.dias.length === 0) {
      errores.push('es "diaria" y no dice qué días aplica. Ejemplo: "dias": ["martes"]');
    } else {
      for (const dia of oferta.dias) {
        if (!NOMBRES_DE_DIAS.includes(sinTildes(dia))) errores.push(`"${dia}" no es un día de la semana`);
      }
    }
  }

  // Campos opcionales: solo se revisan si vienen
  for (const campo of ["precioAntes", "precioOferta"]) {
    if (!falta(oferta[campo]) && !(Number.isFinite(oferta[campo]) && oferta[campo] >= 0)) {
      errores.push(`"${campo}" tiene que ser un número, sin comillas ni signo de dólar`);
    }
  }
  if (Number.isFinite(oferta.precioAntes) && Number.isFinite(oferta.precioOferta) && oferta.precioOferta >= oferta.precioAntes) {
    errores.push('"precioOferta" tiene que ser menor que "precioAntes"');
  }
  for (const campo of ["descuento", "imagen", "banco"]) {
    if (!falta(oferta[campo]) && !esTexto(oferta[campo])) errores.push(`"${campo}" tiene que ser un texto`);
  }
  if (esTexto(oferta.imagen) && !/^(https:\/\/|img\/)/.test(oferta.imagen)) {
    errores.push('"imagen" tiene que empezar con https:// o con img/');
  }
  if (!falta(oferta.tarjeta)) {
    const valida = Array.isArray(oferta.tarjeta) && oferta.tarjeta.every((una) => Object.hasOwn(TARJETAS, una));
    if (!valida) errores.push(`"tarjeta" es una lista con: ${Object.keys(TARJETAS).join(", ")}`);
    else if (oferta.tarjeta.length > 0 && !esTexto(oferta.banco)) errores.push('dice qué "tarjeta" pide, pero no de qué "banco"');
  }
  return errores;
}

// Cosas que no rompen la página, pero conviene ver
export function avisosDeOferta(oferta) {
  const avisos = [];
  if (!esTexto(oferta.descuento) && !Number.isFinite(oferta.precioOferta)) {
    avisos.push('no tiene "descuento" ni "precioOferta": en grande va a decir solo "Oferta"');
  }
  if (esTexto(oferta.descuento) && oferta.descuento.length > 14) {
    avisos.push('"descuento" es muy largo para verse en grande. Usá algo como "2x1"');
  }
  if (oferta.tipo === "semanal" && Array.isArray(oferta.dias) && oferta.dias.length > 0) {
    avisos.push('es "semanal", así que sus "dias" no se usan');
  }
  return avisos;
}

// Revisa el archivo completo: cada oferta, los ids repetidos y las destacadas
export function revisarLista(ofertas) {
  if (!Array.isArray(ofertas)) return ["El archivo tiene que ser una lista: empieza con [ y termina con ]"];
  const errores = [];
  const nombre = (oferta, i) => (esTexto(oferta?.id) ? `"${oferta.id}"` : `número ${i + 1}`);

  ofertas.forEach((oferta, i) => {
    for (const error of revisarOferta(oferta)) errores.push(`Oferta ${nombre(oferta, i)}: ${error}`);
  });

  const ids = ofertas.map((oferta) => oferta?.id).filter(esTexto);
  const repetidos = new Set(ids.filter((id, i) => ids.indexOf(id) !== i));
  for (const id of repetidos) errores.push(`El id "${id}" está repetido`);

  const destacadas = ofertas.filter((oferta) => oferta?.destacada === true);
  if (destacadas.length > MAXIMO_DESTACADAS) {
    errores.push(`Hay ${destacadas.length} destacadas y el máximo es ${MAXIMO_DESTACADAS}: ${destacadas.map((o) => o.id).join(", ")}`);
  }
  return errores;
}

// Revisa data/pendientes.json: lo que espera el visto bueno y lo que ya se descartó
export function revisarCola(cola) {
  if (!Array.isArray(cola?.pendientes) || !Array.isArray(cola?.descartadas)) {
    return ['pendientes.json tiene que llevar dos listas: "pendientes" y "descartadas"'];
  }
  const errores = revisarLista(cola.pendientes.map((oferta) => ({ ...oferta, destacada: false })));
  for (const una of cola.descartadas) {
    if (!esTexto(una?.id) || !esFechaValida(una?.fechaFin)) errores.push('cada descartada necesita "id" y "fechaFin"');
  }
  return errores;
}
