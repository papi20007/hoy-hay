// Pruebas del validador. Uso: npm test

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { revisarLista } from "../js/revisar.js";

// Una oferta sin errores. Cada prueba le cambia algo
const BUENA = {
  id: "prueba", negocio: "Negocio", titulo: "Producto", descripcion: "Texto", categoria: "comida",
  tipo: "diaria", dias: ["martes"], fechaInicio: "2026-12-01", fechaFin: "2026-12-31", descuento: "2x1",
  zona: "San Salvador", condiciones: "Ninguna", enlaceFuente: "https://example.com/",
  fechaVerificada: "2026-12-20", destacada: false,
};
const con = (cambios) => ({ ...BUENA, ...cambios });
const encuentra = (lista, texto) => {
  const errores = revisarLista(lista);
  assert.ok(errores.some((error) => error.includes(texto)), `Esperaba "${texto}" y salió: ${JSON.stringify(errores)}`);
};

test("una oferta bien escrita no da errores", () => {
  assert.deepEqual(revisarLista([BUENA]), []);
});

test("data/ofertas.json está bien", () => {
  const ofertas = JSON.parse(readFileSync(new URL("../data/ofertas.json", import.meta.url), "utf8"));
  assert.deepEqual(revisarLista(ofertas), []);
});

test("campos faltantes", () => {
  encuentra([con({ negocio: undefined })], 'falta el campo "negocio"');
  encuentra([con({ condiciones: "  " })], 'falta el campo "condiciones"');
  encuentra([con({ destacada: undefined })], '"destacada"');
  encuentra([con({ tipo: "diaria", dias: [] })], "no dice qué días aplica");
});

test("fechas inválidas", () => {
  encuentra([con({ fechaFin: "2026-02-30" })], '"fechaFin" no es una fecha válida');
  encuentra([con({ fechaInicio: "22/12/2026" })], '"fechaInicio" no es una fecha válida');
  encuentra([con({ fechaInicio: "2026-12-10", fechaFin: "2026-12-09" })], "es anterior");
});

test("ids repetidos", () => {
  encuentra([con({ id: "igual" }), con({ id: "igual" })], 'El id "igual" está repetido');
});

test("más de 3 destacadas", () => {
  const lista = [1, 2, 3, 4].map((n) => con({ id: `d${n}`, destacada: true }));
  encuentra(lista, "Hay 4 destacadas y el máximo es 3");
  assert.deepEqual(revisarLista(lista.slice(0, 3)), []);
});

test("otros descuidos comunes", () => {
  encuentra([con({ categoria: "comidas" })], "no existe");
  encuentra([con({ dias: ["marte"] })], "no es un día de la semana");
  encuentra([con({ precioAntes: "$6" })], "tiene que ser un número");
  encuentra([con({ precioAntes: 4, precioOferta: 6 })], "menor que");
  encuentra([con({ enlaceFuente: "javascript:alert(1)" })], "enlaceFuente");
  encuentra([null], "no es una oferta");
  encuentra({}, "tiene que ser una lista");
});
