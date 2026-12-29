// El agente diario guarda con esto. Compara sus cambios con lo último guardado y solo los sube
// si cumplen las reglas de abajo. Las ofertas nuevas no salen en la página: esperan tu visto bueno.
//   node scripts/publicar-ofertas.js             revisa y no publica
//   node scripts/publicar-ofertas.js --publicar  revisa, guarda y publica

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { estadoDeOferta, hoyEnElSalvador } from "../js/fechas.js";
import { camposDistintos, DATOS_DE_LA_PROMO } from "../js/ofertas.js";
import { revisarCola, revisarLista } from "../js/revisar.js";

const RAIZ = path.resolve(import.meta.dirname, "..");
const ARCHIVO = "data/ofertas.json";
const COLA = "data/pendientes.json";

// Páginas oficiales de donde el agente puede sacar ofertas.
// Las de los bancos llevan el nombre del banco; las de los negocios, el del negocio.
export const FUENTES = {
  "www.bancoagricola.com": "Bancoagrícola",
  "solucionesdigitales.promerica.com.sv": "Promerica",
  "fedecredito.com.sv": "FEDECRÉDITO",
  "www.bancocuscatlan.com": "Cuscatlán",
  "www.mipromo.com": "BAC",
  "promociones.davivienda.com.sv": "Davivienda",
  "credisiman.com": "Credisiman",
};
export const NEGOCIOS = {
  "www.papajohns.com.sv": "Papa John's",
  "www.chinawok.com.sv": "China Wok",
  "sv.siman.com": "Siman",
  "www.omnisport.com": "Omnisport",
};
const MAXIMO_NUEVAS = 40;
const MAXIMO_QUITADAS = 10; // sin contar las vencidas

const fuenteDe = (oferta) => {
  try {
    const { protocol, hostname } = new URL(oferta.enlaceFuente);
    return protocol === "https:" ? FUENTES[hostname] ?? NEGOCIOS[hostname] : undefined;
  } catch {
    return undefined;
  }
};

const porId = (lista) => new Map(lista.map((oferta) => [oferta.id, oferta]));
const iguales = (una, otra) => JSON.stringify(una) === JSON.stringify(otra);

// Lo publicado: el agente solo puede confirmar la fecha de verificación y quitar ofertas.
// Todo lo nuevo o corregido va a data/pendientes.json y espera el visto bueno del dueño.
export function revisarPublicadas(antes, ahora, hoy) {
  const errores = revisarLista(ahora);
  if (errores.length > 0) return { errores, confirmadas: [], quitadas: [] };

  const viejas = porId(antes);
  const actuales = porId(ahora);
  const confirmadas = ahora.filter((oferta) => !iguales(viejas.get(oferta.id), oferta));
  const quitadas = antes.filter((oferta) => !actuales.has(oferta.id));
  const vigentesQuitadas = quitadas.filter((oferta) => estadoDeOferta(oferta, hoy) !== "vencida");

  for (const oferta of confirmadas) {
    const vieja = viejas.get(oferta.id);
    if (!vieja) errores.push(`${oferta.id}: es nueva, así que va en ${COLA} y no en ${ARCHIVO}`);
    else if (!iguales({ ...vieja, fechaVerificada: hoy }, oferta)) errores.push(`${oferta.id}: aquí solo se puede poner "fechaVerificada" en ${hoy}. Los demás cambios van en ${COLA}, con el mismo id`);
    else if (!fuenteDe(vieja)) errores.push(`${oferta.id}: la agregó el administrador y no se puede cambiar`);
  }
  for (const oferta of vigentesQuitadas) {
    if (!fuenteDe(oferta)) errores.push(`${oferta.id}: la agregó el administrador y todavía no vence, no se puede quitar`);
  }
  if (vigentesQuitadas.length > MAXIMO_QUITADAS) errores.push(`se quitan ${vigentesQuitadas.length} ofertas sin vencer y el máximo es ${MAXIMO_QUITADAS}`);
  return { errores, confirmadas, quitadas };
}

// Lo que espera el visto bueno
export function revisarPropuestas(antes, ahora, publicadas, fotos, hoy) {
  const errores = revisarCola(ahora);
  if (errores.length > 0) return { errores, propuestas: [] };

  const viejas = porId(antes.pendientes);
  const enLaPagina = porId(publicadas);
  const propuestas = ahora.pendientes.filter((oferta) => !iguales(viejas.get(oferta.id), oferta));

  for (const oferta of propuestas) {
    const publicada = enLaPagina.get(oferta.id);
    const fuente = fuenteDe(oferta);
    const esNegocio = Object.values(NEGOCIOS).includes(fuente);
    if (!fuente) errores.push(`${oferta.id}: la fuente no es una de las páginas oficiales permitidas`);
    else if (esNegocio && (oferta.negocio !== fuente || oferta.banco || oferta.tarjeta)) errores.push(`${oferta.id}: el negocio tiene que ser "${fuente}", y va sin banco ni tarjeta`);
    else if (!esNegocio && oferta.banco !== fuente) errores.push(`${oferta.id}: el banco tiene que ser "${fuente}", como su fuente`);
    if (oferta.fechaVerificada !== hoy) errores.push(`${oferta.id}: "fechaVerificada" tiene que ser hoy, ${hoy}`);
    if (oferta.fechaFin < hoy) errores.push(`${oferta.id}: ya venció`);
    if (oferta.imagen !== publicada?.imagen && !fotos.includes(oferta.imagen)) errores.push(`${oferta.id}: la foto tiene que salir de data/fotos.json`);
    if (publicada && !fuenteDe(publicada)) errores.push(`${oferta.id}: la agregó el administrador y no se puede cambiar`);
    const cambiaAlgo = (otra) => camposDistintos(otra, oferta).some((campo) => DATOS_DE_LA_PROMO.includes(campo));
    if (publicada && !cambiaAlgo(publicada)) errores.push(`${oferta.id}: ya está publicada con los mismos datos`);
    if (ahora.descartadas.some((una) => una.id === oferta.id && !cambiaAlgo(una))) errores.push(`${oferta.id}: el dueño ya la descartó`);
  }

  // El agente no anota descartes: solo limpia los que ya vencieron
  const quedan = ahora.descartadas.map((una) => JSON.stringify(una));
  const antiguas = antes.descartadas.map((una) => JSON.stringify(una));
  if (quedan.some((una) => !antiguas.includes(una))) errores.push('no se puede agregar ni cambiar nada en "descartadas"');
  if (antes.descartadas.some((una) => una.fechaFin >= hoy && !quedan.includes(JSON.stringify(una)))) errores.push('de "descartadas" solo se quitan las vencidas');
  if (propuestas.length > MAXIMO_NUEVAS) errores.push(`son ${propuestas.length} propuestas y el máximo es ${MAXIMO_NUEVAS}`);
  return { errores, propuestas };
}

function principal() {
  const git = (...datos) => execFileSync("git", datos, { cwd: RAIZ, encoding: "utf8" }).trim();
  const leer = (texto) => JSON.parse(texto.replace(/^\uFEFF/, ""));
  const terminar = (mensaje) => { console.error(mensaje); process.exit(1); };

  const tocados = git("status", "--porcelain").split("\n").filter(Boolean).map((linea) => linea.trim().split(/\s+/).at(-1));
  if (tocados.length === 0) return console.log("No hay cambios: no se publica nada.");
  const otros = tocados.filter((archivo) => archivo !== ARCHIVO && archivo !== COLA);
  if (otros.length > 0) terminar(`Solo se pueden cambiar ${ARCHIVO} y ${COLA}. También cambió: ${otros.join(", ")}`);

  const hoy = hoyEnElSalvador();
  const guardado = (archivo) => leer(git("show", `HEAD:${archivo}`));
  const actual = (archivo) => leer(readFileSync(path.join(RAIZ, archivo), "utf8"));
  const ahora = actual(ARCHIVO);
  const fotos = leer(readFileSync(path.join(RAIZ, "data/fotos.json"), "utf8")).map((foto) => foto.url);
  const { errores: enPagina, confirmadas, quitadas } = revisarPublicadas(guardado(ARCHIVO), ahora, hoy);
  const { errores: enCola, propuestas } = revisarPropuestas(guardado(COLA), actual(COLA), ahora, fotos, hoy);
  const errores = [...enPagina, ...enCola];
  if (errores.length > 0) terminar(`No se publica. Hay que corregir:\n${errores.map((error) => `  - ${error}`).join("\n")}`);

  const nombres = (lista) => lista.map((oferta) => oferta.id).join(", ") || "ninguna";
  console.log(`Por revisar (${propuestas.length}): ${nombres(propuestas)}\nQuitadas (${quitadas.length}): ${nombres(quitadas)}\nConfirmadas: ${confirmadas.length}\nTotal en la página: ${ahora.length}`);
  if (!process.argv.includes("--publicar")) return console.log("Todo bien. Falta publicar con --publicar.");

  if (git("branch", "--show-current") !== "main") terminar("Solo se publica desde la rama main.");
  // Firma con el mismo autor del último cambio
  const autor = ["-c", `user.name=${git("log", "-1", "--format=%an")}`, "-c", `user.email=${git("log", "-1", "--format=%ae")}`];
  git(...autor, "commit", "-m", `Revisión del ${hoy}: ${propuestas.length} por revisar, ${quitadas.length} quitadas`, "--", ARCHIVO, COLA);
  git("push", "origin", "main"); // si alguien guardó algo mientras tanto, falla y no pisa nada
  console.log("Publicado.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
