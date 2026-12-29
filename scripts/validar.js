// Revisa data/ofertas.json antes de publicar.
// Uso: npm run validar

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { estadoDeOferta, hoyEnElSalvador } from "../js/fechas.js";
import { avisosDeOferta, revisarCola, revisarLista } from "../js/revisar.js";

const RAIZ = path.resolve(import.meta.dirname, "..");
// Se puede revisar otro archivo: node scripts/validar.js otro.json
const archivo = path.resolve(process.argv[2] ?? path.join(RAIZ, "data", "ofertas.json"));

function terminarConError(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

let ofertas;
try {
  // Algunos editores de Windows agregan una marca invisible al inicio (BOM)
  ofertas = JSON.parse(readFileSync(archivo, "utf8").replace(/^\uFEFF/, ""));
} catch (error) {
  terminarConError(`No se pudo leer ${archivo}\n${error.message}\nRevisá que no falte ni sobre una coma, una comilla o una llave.`);
}

const errores = revisarLista(ofertas);
if (!process.argv[2]) {
  // Lo que espera el visto bueno también tiene que estar bien escrito
  try {
    const cola = JSON.parse(readFileSync(path.join(RAIZ, "data", "pendientes.json"), "utf8").replace(/^\uFEFF/, ""));
    errores.push(...revisarCola(cola).map((error) => `Por revisar: ${error}`));
  } catch (error) {
    errores.push(`No se pudo leer data/pendientes.json: ${error.message}`);
  }
}
if (errores.length > 0) {
  terminarConError(`Hay ${errores.length} ${errores.length === 1 ? "error" : "errores"} por corregir:\n${errores.map((e) => `  - ${e}`).join("\n")}`);
}

// Avisos: no detienen la publicación
const hoy = hoyEnElSalvador();
const avisos = ofertas.flatMap((oferta) => {
  const lista = avisosDeOferta(oferta);
  const esArchivoLocal = oferta.imagen && !/^https?:/.test(oferta.imagen);
  if (esArchivoLocal && !existsSync(path.join(RAIZ, oferta.imagen))) lista.push(`no existe la imagen "${oferta.imagen}"`);
  if (oferta.fechaVerificada > hoy) lista.push('"fechaVerificada" es una fecha futura');
  return lista.map((aviso) => `  - Oferta "${oferta.id}": ${aviso}`);
});

const contar = (estado) => ofertas.filter((oferta) => estadoDeOferta(oferta, hoy) === estado).length;
console.log(`Todo bien: ${ofertas.length} ofertas revisadas.`);
console.log(`Hoy (${hoy}): ${contar("vigente")} vigentes, ${contar("futura")} por empezar, ${contar("vencida")} vencidas.`);
if (avisos.length > 0) console.log(`\nAvisos:\n${avisos.join("\n")}`);
