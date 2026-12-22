// Pruebas de fechas y secciones. Uso: npm test
// "Hoy" es siempre el martes 22 de diciembre de 2026, para que el resultado no cambie.

import test from "node:test";
import assert from "node:assert/strict";
import {
  aplicaEnFecha, diaDeLaSemana, esFechaValida, etiquetaVigencia, fechasDeEstaSemana,
  hoyEnElSalvador, semanaDe, textoDeDias, textoDeRango,
} from "../js/fechas.js";
import { destacadasDeHoy, filtrar, ofertasDeHoy, ofertasDeLaSemana, ordenar, textoDescuento } from "../js/ofertas.js";

const HOY = "2026-12-22";

// Crea una oferta válida y cambia solo lo que importa en cada prueba
const crear = (cambios) => ({
  id: "x", negocio: "Negocio", titulo: "Producto", descripcion: "", categoria: "otros", tipo: "semanal",
  fechaInicio: "2026-12-01", fechaFin: "2026-12-31", fechaVerificada: "2026-12-20", zona: "San Salvador",
  destacada: false, ...cambios,
});
const ids = (lista) => lista.map((oferta) => oferta.id);

test("vence hoy: todavía se puede usar y lo avisa", () => {
  const oferta = crear({ fechaFin: HOY });
  assert.equal(aplicaEnFecha(oferta, HOY), true);
  assert.equal(etiquetaVigencia(oferta, HOY), "Vence hoy");
  assert.deepEqual(fechasDeEstaSemana(oferta, HOY), [HOY]);
});

test("vencida ayer: no sale en ninguna sección", () => {
  const lista = [crear({ fechaFin: "2026-12-21", destacada: true })];
  assert.deepEqual(ofertasDeHoy(lista, HOY), []);
  assert.deepEqual(ofertasDeLaSemana(lista, HOY), []);
  assert.deepEqual(destacadasDeHoy(lista, HOY), []);
});

test("empieza mañana: queda oculta hoy y aparece mañana", () => {
  const lista = [crear({ fechaInicio: "2026-12-23", destacada: true })];
  assert.deepEqual(ofertasDeHoy(lista, HOY), []);
  assert.deepEqual(ofertasDeLaSemana(lista, HOY), []);
  assert.deepEqual(destacadasDeHoy(lista, HOY), []);
  assert.equal(ofertasDeHoy(lista, "2026-12-23").length, 1);
});

test("diaria en un día que no aplica: no sale en Hoy, pero sí en Esta semana", () => {
  const lista = [crear({ tipo: "diaria", dias: ["jueves"], destacada: true })];
  assert.deepEqual(ofertasDeHoy(lista, HOY), []);
  assert.deepEqual(destacadasDeHoy(lista, HOY), []);
  assert.deepEqual(fechasDeEstaSemana(lista[0], HOY), ["2026-12-24"]);
});

test("diaria cuyo día ya pasó esta semana: no sale hasta el otro lunes", () => {
  const lista = [crear({ tipo: "diaria", dias: ["lunes"] })];
  assert.deepEqual(ofertasDeLaSemana(lista, HOY), []);
  assert.equal(ofertasDeLaSemana(lista, "2026-12-28").length, 1);
});

test("diaria que vence antes de su próximo día: no sale en Esta semana", () => {
  const oferta = crear({ tipo: "diaria", dias: ["viernes"], fechaFin: "2026-12-24" });
  assert.deepEqual(fechasDeEstaSemana(oferta, HOY), []);
});

test("diaria que aplica hoy, escrita con o sin tilde", () => {
  assert.equal(aplicaEnFecha(crear({ tipo: "diaria", dias: ["miércoles"] }), "2026-12-23"), true);
  assert.equal(aplicaEnFecha(crear({ tipo: "diaria", dias: ["Miercoles"] }), "2026-12-23"), true);
});

test("etiquetas de vigencia", () => {
  assert.equal(etiquetaVigencia(crear({ fechaFin: "2026-12-23" }), HOY), "Vence mañana");
  assert.equal(etiquetaVigencia(crear({ fechaFin: "2026-12-24" }), HOY), "Quedan 2 días");
  assert.equal(etiquetaVigencia(crear({ fechaFin: "2027-01-01" }), HOY), "Quedan 10 días");
});

test("hoy se calcula con la hora de El Salvador, aunque el dispositivo esté en otro país", () => {
  const zonaOriginal = process.env.TZ;
  for (const zona of ["America/El_Salvador", "Asia/Tokyo", "Europe/Madrid", "Pacific/Honolulu"]) {
    process.env.TZ = zona;
    // Un minuto antes y a la medianoche exacta de El Salvador (UTC-6)
    assert.equal(hoyEnElSalvador(new Date("2026-12-23T05:59:00Z")), "2026-12-22", zona);
    assert.equal(hoyEnElSalvador(new Date("2026-12-23T06:00:00Z")), "2026-12-23", zona);
    assert.equal(diaDeLaSemana(HOY), 1, zona);
  }
  if (zonaOriginal === undefined) delete process.env.TZ;
  else process.env.TZ = zonaOriginal;
});

test("la semana va de lunes a domingo, también cuando cambia el año", () => {
  assert.equal(semanaDe(HOY)[0], "2026-12-21");
  assert.equal(semanaDe("2026-12-27")[6], "2026-12-27");
  assert.deepEqual([semanaDe("2027-01-01")[0], semanaDe("2027-01-01")[6]], ["2026-12-28", "2027-01-03"]);
});

test("en domingo, Esta semana solo incluye ese día", () => {
  assert.deepEqual(fechasDeEstaSemana(crear({}), "2026-12-27"), ["2026-12-27"]);
});

test("fechas que no existen", () => {
  assert.equal(esFechaValida("2028-02-29"), true);
  for (const mala of ["2026-02-29", "2026-13-01", "22/12/2026", "2026-1-5", "", null]) {
    assert.equal(esFechaValida(mala), false, String(mala));
  }
});

test("orden: vence antes primero; en empate, la verificada más recientemente", () => {
  const lista = [
    crear({ id: "lejos", fechaFin: "2026-12-30", fechaVerificada: "2026-12-22" }),
    crear({ id: "vieja", fechaFin: "2026-12-24", fechaVerificada: "2026-12-10" }),
    crear({ id: "nueva", fechaFin: "2026-12-24", fechaVerificada: "2026-12-21" }),
  ];
  assert.deepEqual(ids(ordenar(lista)), ["nueva", "vieja", "lejos"]);
  assert.deepEqual(ids(ordenar(lista, "recientes")), ["lejos", "nueva", "vieja"]);
});

test("nunca salen más de 3 destacadas", () => {
  const lista = [1, 2, 3, 4].map((n) => crear({ id: `d${n}`, destacada: true }));
  assert.equal(destacadasDeHoy(lista, HOY).length, 3);
});

test("el buscador ignora tildes y se combina con los filtros", () => {
  const lista = [
    crear({ id: "cafe", titulo: "Café de altura", categoria: "supermercado", zona: "Ahuachapán" }),
    crear({ id: "taza", titulo: "Taza de café", categoria: "otros", zona: "Santa Ana" }),
  ];
  assert.deepEqual(ids(filtrar(lista, { texto: " CAFE " })), ["cafe", "taza"]);
  assert.deepEqual(ids(filtrar(lista, { texto: "altura cafe" })), ["cafe"]);
  assert.deepEqual(ids(filtrar(lista, { texto: "cafe", categoria: "otros" })), ["taza"]);
  assert.deepEqual(ids(filtrar(lista, { texto: "cafe", categoria: "otros", zona: "Ahuachapán" })), []);
});

test("descuento: usa el campo escrito o lo calcula con los precios", () => {
  assert.equal(textoDescuento({ descuento: "2x1", precioAntes: 10, precioOferta: 5 }), "2x1");
  assert.equal(textoDescuento({ precioAntes: 6, precioOferta: 4 }), "33%");
  assert.equal(textoDescuento({ descuento: "100%" }), "Gratis");
  assert.equal(textoDescuento({ precioOferta: 3 }), "$3");
  assert.equal(textoDescuento({ precioOferta: 1249.5 }), "$1,249.50");
  assert.equal(textoDescuento({}), "Oferta");
});

test("el rango de fechas dice los dos años cuando son distintos", () => {
  assert.equal(textoDeRango("2026-12-01", "2026-12-22"), "del 1 de diciembre al 22 de diciembre de 2026");
  assert.equal(textoDeRango("2026-12-16", "2027-01-31"), "del 16 de diciembre de 2026 al 31 de enero de 2027");
});

test("texto de los días", () => {
  assert.equal(textoDeDias(crear({})), "Todos los días");
  assert.equal(textoDeDias(crear({ tipo: "diaria", dias: ["martes"] })), "Solo los martes");
  assert.equal(textoDeDias(crear({ tipo: "diaria", dias: ["sabado", "viernes"] })), "Solo los viernes y sábados");
  assert.equal(textoDeDias(crear({ tipo: "diaria", dias: ["lunes", "martes", "miércoles"] })), "De lunes a miércoles");
});
