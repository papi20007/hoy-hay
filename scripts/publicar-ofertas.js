// El agente diario publica con esto. Compara data/ofertas.json con lo último guardado
// y solo lo publica si los cambios cumplen las reglas de abajo.
//   node scripts/publicar-ofertas.js             revisa y no publica
//   node scripts/publicar-ofertas.js --publicar  revisa, guarda y publica

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { estadoDeOferta, hoyEnElSalvador } from "../js/fechas.js";
import { revisarLista } from "../js/revisar.js";

const RAIZ = path.resolve(import.meta.dirname, "..");
const ARCHIVO = "data/ofertas.json";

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

// Devuelve los errores y un resumen de lo que cambió
export function revisarCambios(antes, ahora, fotos, hoy) {
  const errores = revisarLista(ahora);
  if (errores.length > 0) return { errores, nuevas: [], cambiadas: [], quitadas: [] };

  const viejas = new Map(antes.map((oferta) => [oferta.id, oferta]));
  const actuales = new Set(ahora.map((oferta) => oferta.id));
  const nuevas = ahora.filter((oferta) => !viejas.has(oferta.id));
  const cambiadas = ahora.filter((oferta) => viejas.has(oferta.id) && JSON.stringify(viejas.get(oferta.id)) !== JSON.stringify(oferta));
  const quitadas = antes.filter((oferta) => !actuales.has(oferta.id));
  const vigentesQuitadas = quitadas.filter((oferta) => estadoDeOferta(oferta, hoy) !== "vencida");

  for (const oferta of [...nuevas, ...cambiadas]) {
    const vieja = viejas.get(oferta.id);
    const fuente = fuenteDe(oferta);
    const esNegocio = Object.values(NEGOCIOS).includes(fuente);
    if (!fuente) errores.push(`${oferta.id}: la fuente no es una de las páginas oficiales permitidas`);
    else if (esNegocio && (oferta.negocio !== fuente || oferta.banco || oferta.tarjeta)) errores.push(`${oferta.id}: el negocio tiene que ser "${fuente}", y va sin banco ni tarjeta`);
    else if (!esNegocio && oferta.banco !== fuente) errores.push(`${oferta.id}: el banco tiene que ser "${fuente}", como su fuente`);
    if (vieja && !fuenteDe(vieja)) errores.push(`${oferta.id}: la agregó el administrador y no se puede cambiar`);
    if (oferta.fechaVerificada !== hoy) errores.push(`${oferta.id}: "fechaVerificada" tiene que ser hoy, ${hoy}`);
    if (oferta.fechaFin < hoy) errores.push(`${oferta.id}: ya venció`);
    if (oferta.imagen !== vieja?.imagen && !fotos.includes(oferta.imagen)) errores.push(`${oferta.id}: la foto tiene que salir de data/fotos.json`);
  }
  for (const oferta of vigentesQuitadas) {
    if (!fuenteDe(oferta)) errores.push(`${oferta.id}: la agregó el administrador y todavía no vence, no se puede quitar`);
  }
  if (nuevas.length > MAXIMO_NUEVAS) errores.push(`son ${nuevas.length} ofertas nuevas y el máximo es ${MAXIMO_NUEVAS}`);
  if (vigentesQuitadas.length > MAXIMO_QUITADAS) errores.push(`se quitan ${vigentesQuitadas.length} ofertas sin vencer y el máximo es ${MAXIMO_QUITADAS}`);
  return { errores, nuevas, cambiadas, quitadas };
}

function principal() {
  const git = (...datos) => execFileSync("git", datos, { cwd: RAIZ, encoding: "utf8" }).trim();
  const leer = (texto) => JSON.parse(texto.replace(/^\uFEFF/, ""));
  const terminar = (mensaje) => { console.error(mensaje); process.exit(1); };

  const tocados = git("status", "--porcelain").split("\n").filter(Boolean).map((linea) => linea.trim().split(/\s+/).at(-1));
  if (tocados.length === 0) return console.log("No hay cambios: no se publica nada.");
  const otros = tocados.filter((archivo) => archivo !== ARCHIVO);
  if (otros.length > 0) terminar(`Solo se puede cambiar ${ARCHIVO}. También cambió: ${otros.join(", ")}`);

  const hoy = hoyEnElSalvador();
  const antes = leer(git("show", `HEAD:${ARCHIVO}`));
  const ahora = leer(readFileSync(path.join(RAIZ, ARCHIVO), "utf8"));
  const fotos = leer(readFileSync(path.join(RAIZ, "data/fotos.json"), "utf8")).map((foto) => foto.url);
  const { errores, nuevas, cambiadas, quitadas } = revisarCambios(antes, ahora, fotos, hoy);
  if (errores.length > 0) terminar(`No se publica. Hay que corregir:\n${errores.map((error) => `  - ${error}`).join("\n")}`);

  const nombres = (lista) => lista.map((oferta) => oferta.id).join(", ") || "ninguna";
  console.log(`Nuevas (${nuevas.length}): ${nombres(nuevas)}\nQuitadas (${quitadas.length}): ${nombres(quitadas)}\nActualizadas: ${cambiadas.length}\nTotal: ${ahora.length}`);
  if (!process.argv.includes("--publicar")) return console.log("Todo bien. Falta publicar con --publicar.");

  if (git("branch", "--show-current") !== "main") terminar("Solo se publica desde la rama main.");
  // Firma con el mismo autor del último cambio
  const autor = ["-c", `user.name=${git("log", "-1", "--format=%an")}`, "-c", `user.email=${git("log", "-1", "--format=%ae")}`];
  git(...autor, "commit", "-m", `Actualiza ofertas del ${hoy}: ${nuevas.length} nuevas, ${quitadas.length} quitadas`, "--", ARCHIVO);
  git("push", "origin", "main"); // si alguien guardó algo mientras tanto, falla y no pisa nada
  console.log("Publicado.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
