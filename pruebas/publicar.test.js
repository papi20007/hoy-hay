// Pruebas del control que revisa los cambios del agente diario. Uso: npm test

import test from "node:test";
import assert from "node:assert/strict";
import { revisarCambios } from "../scripts/publicar-ofertas.js";

const HOY = "2026-12-29";
const FOTO = "https://images.unsplash.com/a";
const oferta = (cambios) => ({
  id: "x", negocio: "Negocio", titulo: "Producto", descripcion: "Texto", categoria: "comida", tipo: "semanal",
  fechaInicio: "2026-12-01", fechaFin: "2026-12-31", descuento: "25%", zona: "San Salvador", condiciones: "Ninguna",
  enlaceFuente: "https://www.bancoagricola.com/promociones", fechaVerificada: HOY, banco: "Bancoagrícola", imagen: FOTO,
  destacada: false, ...cambios,
});
const revisar = (antes, ahora) => revisarCambios(antes, ahora, [FOTO], HOY).errores;

test("acepta ofertas nuevas de una fuente permitida y quita vencidas", () => {
  const vencida = oferta({ id: "vieja", fechaFin: "2026-12-20" });
  assert.deepEqual(revisar([vencida], [oferta()]), []);
});

test("rechaza otras fuentes, otro banco, otras fotos y fechas viejas", () => {
  assert.match(revisar([], [oferta({ enlaceFuente: "https://www.bancoagricola.com.malo.com/" })])[0], /fuente/);
  assert.match(revisar([], [oferta({ enlaceFuente: "http://www.bancoagricola.com/" })])[0], /fuente|https/);
  assert.match(revisar([], [oferta({ banco: "BAC" })])[0], /banco/);
  assert.match(revisar([], [oferta({ imagen: "https://example.com/logo.png" })])[0], /foto/);
  assert.match(revisar([], [oferta({ fechaVerificada: "2026-12-20" })])[0], /fechaVerificada/);
});

test("las ofertas de un negocio llevan su nombre y no piden banco", () => {
  const propia = { enlaceFuente: "https://www.papajohns.com.sv/site/ofertas.html", negocio: "Papa John's", banco: undefined };
  assert.deepEqual(revisar([], [oferta(propia)]), []);
  assert.match(revisar([], [oferta({ ...propia, banco: "BAC" })])[0], /sin banco/);
  assert.match(revisar([], [oferta({ ...propia, negocio: "Otro" })])[0], /negocio/);
});

test("no toca lo que agregó el administrador", () => {
  const propia = oferta({ id: "propia", enlaceFuente: "https://example.com/", banco: undefined });
  assert.match(revisar([propia], [])[0], /administrador/);
  assert.ok(revisar([propia], [{ ...propia, titulo: "Otro" }]).some((error) => /administrador/.test(error)));
  assert.deepEqual(revisar([propia], [propia]), []);
});

test("frena si de repente desaparecen muchas ofertas", () => {
  const muchas = Array.from({ length: 12 }, (_, i) => oferta({ id: `o-${i}` }));
  assert.match(revisar(muchas, muchas.slice(11))[0], /máximo/);
  assert.deepEqual(revisar(muchas, muchas.slice(5)), []);
});
