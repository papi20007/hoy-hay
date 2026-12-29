// Pruebas del control que revisa los cambios del agente diario. Uso: npm test

import test from "node:test";
import assert from "node:assert/strict";
import { revisarPropuestas, revisarPublicadas } from "../scripts/publicar-ofertas.js";
import { camposDistintos } from "../js/ofertas.js";

const HOY = "2026-12-29";
const FOTO = "https://images.unsplash.com/a";
const oferta = (cambios) => ({
  id: "x", negocio: "Negocio", titulo: "Producto", descripcion: "Texto", categoria: "comida", tipo: "semanal",
  fechaInicio: "2026-12-01", fechaFin: "2026-12-31", descuento: "25%", zona: "San Salvador", condiciones: "Ninguna",
  enlaceFuente: "https://www.bancoagricola.com/promociones", fechaVerificada: HOY, banco: "Bancoagrícola", imagen: FOTO,
  destacada: false, ...cambios,
});
const publicar = (antes, ahora) => revisarPublicadas(antes, ahora, HOY).errores;
const cola = (pendientes = [], descartadas = []) => ({ pendientes, descartadas });
const proponer = (pendientes, { publicadas = [], descartadas = [], antes = cola([], descartadas) } = {}) =>
  revisarPropuestas(antes, cola(pendientes, descartadas), publicadas, [FOTO], HOY).errores;

test("el agente no publica ofertas nuevas ni corrige las publicadas", () => {
  assert.match(publicar([], [oferta()])[0], /pendientes/);
  assert.match(publicar([oferta()], [oferta({ descuento: "30%" })])[0], /pendientes/);
  assert.match(publicar([oferta()], [oferta({ imagen: "https://images.unsplash.com/b" })])[0], /pendientes/);
});

test("el agente sí confirma la fecha y quita vencidas", () => {
  assert.deepEqual(publicar([oferta({ fechaVerificada: "2026-12-20" })], [oferta()]), []);
  assert.deepEqual(publicar([oferta({ fechaFin: "2026-12-20" })], []), []);
  assert.match(publicar([oferta()], [oferta({ fechaVerificada: "2026-12-30" })])[0], /fechaVerificada/);
});

test("rechaza propuestas de otras fuentes, otro banco, otras fotos y fechas viejas", () => {
  assert.deepEqual(proponer([oferta()]), []);
  assert.match(proponer([oferta({ enlaceFuente: "https://www.bancoagricola.com.malo.com/" })])[0], /fuente/);
  assert.match(proponer([oferta({ enlaceFuente: "http://www.bancoagricola.com/" })])[0], /fuente/);
  assert.match(proponer([oferta({ banco: "BAC" })])[0], /banco/);
  assert.match(proponer([oferta({ imagen: "https://example.com/logo.png" })])[0], /foto/);
  assert.match(proponer([oferta({ fechaVerificada: "2026-12-20" })])[0], /fechaVerificada/);
});

test("las ofertas de un negocio llevan su nombre y no piden banco", () => {
  const propia = { enlaceFuente: "https://www.papajohns.com.sv/site/ofertas.html", negocio: "Papa John's", banco: undefined };
  assert.deepEqual(proponer([oferta(propia)]), []);
  assert.match(proponer([oferta({ ...propia, banco: "BAC" })])[0], /sin banco/);
  assert.match(proponer([oferta({ ...propia, negocio: "Otro" })])[0], /negocio/);
});

test("propone un cambio con el mismo id, pero no repite lo publicado", () => {
  const publicadas = [oferta({ imagen: "img/ofertas/mia.jpg", titulo: "Mi título" })];
  assert.deepEqual(proponer([oferta({ imagen: "img/ofertas/mia.jpg", descuento: "30%" })], { publicadas }), []);
  assert.match(proponer([oferta()], { publicadas })[0], /ya está publicada/);
});

test("no vuelve a proponer lo descartado, salvo que cambie la promoción", () => {
  const descartadas = [oferta()];
  assert.match(proponer([oferta({ titulo: "Otro texto" })], { descartadas })[0], /descartó/);
  assert.deepEqual(proponer([oferta({ descuento: "40%" })], { descartadas }), []);
  assert.match(revisarPropuestas(cola([], descartadas), cola(), [], [FOTO], HOY).errores[0], /vencidas/);
  assert.match(revisarPropuestas(cola(), cola([], descartadas), [], [FOTO], HOY).errores[0], /descartadas/);
});

test("no toca lo que agregó el administrador", () => {
  const propia = oferta({ id: "propia", enlaceFuente: "https://example.com/", banco: undefined });
  assert.match(publicar([propia], [])[0], /administrador/);
  assert.match(publicar([{ ...propia, fechaVerificada: "2026-12-20" }], [propia])[0], /administrador/);
  assert.deepEqual(publicar([propia], [propia]), []);
});

test("frena si de repente desaparecen muchas ofertas", () => {
  const muchas = Array.from({ length: 12 }, (_, i) => oferta({ id: `o-${i}` }));
  assert.match(publicar(muchas, muchas.slice(11))[0], /máximo/);
  assert.deepEqual(publicar(muchas, muchas.slice(5)), []);
});

test("compara dos versiones sin fijarse en tildes de los días ni en la verificación", () => {
  const una = oferta({ tipo: "diaria", dias: ["miércoles"] });
  assert.deepEqual(camposDistintos(una, { ...una, dias: ["miercoles"], fechaVerificada: "2026-12-01" }), []);
  assert.deepEqual(camposDistintos(una, { ...una, descuento: "30%" }), ["descuento"]);
});
