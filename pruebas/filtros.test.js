// Pruebas de los filtros, los descuentos y las destacadas. Uso: npm test

import test from "node:test";
import assert from "node:assert/strict";
import { bancoDe, destacadasDeHoy, filtrar, porcentaje, SIN_BANCO, textoDePago } from "../js/ofertas.js";
import { revisarOferta } from "../js/revisar.js";
import { claves } from "../js/visitas.js";
import { aBase64, deBase64 } from "../js/github.js";

const oferta = (cambios) => ({
  id: "x", negocio: "Negocio", titulo: "Producto", descripcion: "Texto", categoria: "comida", tipo: "semanal",
  fechaInicio: "2026-12-01", fechaFin: "2026-12-31", descuento: "25%", zona: "San Salvador", condiciones: "Ninguna",
  enlaceFuente: "https://example.com/", fechaVerificada: "2026-12-20", destacada: false, ...cambios,
});
const ids = (lista) => lista.map((una) => una.id);

test("filtra por banco, forma de pago y descuento, y se combinan", () => {
  const lista = [
    oferta({ id: "a", banco: "BAC", tarjeta: ["credito"], descuento: "15%" }),
    oferta({ id: "b", banco: "BAC", tarjeta: ["credito", "debito"], descuento: "40%" }),
    oferta({ id: "c", banco: "Promerica", tarjeta: ["debito"], descuento: "40%" }),
    oferta({ id: "d" }),
  ];
  assert.deepEqual(ids(filtrar(lista, { banco: "BAC" })), ["a", "b"]);
  assert.deepEqual(ids(filtrar(lista, { tarjeta: "debito" })), ["b", "c"]);
  assert.deepEqual(ids(filtrar(lista, { descuento: 30 })), ["b", "c"]);
  assert.deepEqual(ids(filtrar(lista, { banco: "BAC", tarjeta: "debito", descuento: 30 })), ["b"]);
  assert.deepEqual(ids(filtrar(lista, { banco: SIN_BANCO })), ["d"]);
  assert.deepEqual(ids(filtrar(lista, { texto: "promerica" })), ["c"]);
  assert.equal(filtrar(lista).length, 4);
});

test("el descuento como número", () => {
  assert.equal(porcentaje(oferta({ descuento: "40%" })), 40);
  assert.equal(porcentaje(oferta({ descuento: "2x1" })), 50);
  assert.equal(porcentaje(oferta({ descuento: "7% de vuelta" })), 7);
  assert.equal(porcentaje(oferta({ descuento: "Hasta 80%" })), 0);
  assert.equal(porcentaje(oferta({ descuento: undefined, precioAntes: 10, precioOferta: 5 })), 50);
  assert.equal(porcentaje(oferta({ descuento: undefined, precioOferta: 9.65 })), 0);
});

test("las destacadas se completan hasta 3 sin repetir categoría", () => {
  const lista = [
    oferta({ id: "fija", destacada: true, descuento: "10%" }),
    oferta({ id: "comida", descuento: "50%" }),
    oferta({ id: "ropa", categoria: "ropa", descuento: "30%" }),
    oferta({ id: "ropa-mejor", categoria: "ropa", descuento: "40%" }),
    oferta({ id: "otros", categoria: "otros", descuento: "20%" }),
  ];
  assert.deepEqual(ids(destacadasDeHoy(lista, "2026-12-22")), ["fija", "ropa-mejor", "otros"]);
});

test("banco y tarjeta", () => {
  assert.equal(bancoDe(oferta()), SIN_BANCO);
  assert.equal(textoDePago({ banco: "BAC", tarjeta: ["credito", "debito"] }), "Tarjeta de crédito o débito BAC");
  assert.equal(textoDePago({}), "Con cualquier forma de pago");
  assert.deepEqual(revisarOferta(oferta({ banco: "BAC", tarjeta: ["credito"], imagen: "img/a.jpg" })), []);
  assert.ok(revisarOferta(oferta({ tarjeta: ["credito"] }))[0].includes("banco"));
  assert.ok(revisarOferta(oferta({ banco: "BAC", tarjeta: ["efectivo"] }))[0].includes("tarjeta"));
  assert.ok(revisarOferta(oferta({ imagen: "javascript:alert(1)" }))[0].includes("imagen"));
});

test("el contador acepta los nombres y GitHub recibe bien las tildes", () => {
  for (const clave of [claves.total, claves.visitas("2026-12-29"), claves.hora("2026-12-29", "09"), claves.oferta("a".repeat(90))]) {
    assert.match(clave, /^[a-zA-Z0-9_.-]{3,64}$/);
  }
  const texto = "Compañía: 25% en café ☕".repeat(900);
  assert.equal(new TextDecoder().decode(deBase64(aBase64(new TextEncoder().encode(texto)))), texto);
});
