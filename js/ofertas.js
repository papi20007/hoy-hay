// Decide qué ofertas van en cada sección, cómo se filtran y en qué orden.
// Aquí no se toca la página: solo entran listas y salen listas.

import { aplicaEnFecha, fechasDeEstaSemana, sinTildes } from "./fechas.js";

// Cómo se escribe cada categoría en la página
export const CATEGORIAS = {
  comida: "Comida",
  supermercado: "Súper",
  ropa: "Ropa",
  tecnologia: "Tecnología",
  belleza: "Belleza",
  entretenimiento: "Entretenimiento",
  otros: "Otros",
};

// Con qué se paga para que valga la oferta
export const TARJETAS = {
  credito: "Tarjeta de crédito",
  debito: "Tarjeta de débito",
  puntos: "Puntos del banco",
};
export const SIN_BANCO = "No pide banco"; // así se llaman en el filtro las que no piden banco

export const MAXIMO_DESTACADAS = 3;

// ---------- Orden ----------

// Compara dos textos. Sirve para fechas porque van como "AAAA-MM-DD"
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const porVencer = (a, b) => comparar(a.fechaFin, b.fechaFin);
const porReciente = (a, b) => comparar(b.fechaVerificada, a.fechaVerificada);

// "vence": primero la que vence antes; en empate, la verificada más recientemente.
// "recientes": primero la verificada más recientemente; en empate, la que vence antes.
export function ordenar(ofertas, orden = "vence") {
  const reglas = orden === "recientes" ? [porReciente, porVencer] : [porVencer, porReciente];
  return [...ofertas].sort((a, b) => reglas[0](a, b) || reglas[1](a, b));
}

// ---------- Secciones ----------

export function ofertasDeHoy(ofertas, hoy) {
  return ofertas.filter((oferta) => aplicaEnFecha(oferta, hoy));
}

export function ofertasDeLaSemana(ofertas, hoy) {
  return ofertas.filter((oferta) => fechasDeEstaSemana(oferta, hoy).length > 0);
}

export function destacadasDeHoy(ofertas, hoy) {
  const deHoy = ordenar(ofertasDeHoy(ofertas, hoy));
  const elegidas = deHoy.filter((oferta) => oferta.destacada).slice(0, MAXIMO_DESTACADAS);
  // Si hoy hay menos de 3, se completa con las de mayor descuento de otras categorías
  const candidatas = deHoy.filter((oferta) => !oferta.destacada).sort((a, b) => porcentaje(b) - porcentaje(a));
  for (const oferta of candidatas) {
    if (elegidas.length === MAXIMO_DESTACADAS) break;
    if (!elegidas.some((otra) => otra.categoria === oferta.categoria)) elegidas.push(oferta);
  }
  return elegidas;
}

// ---------- Buscador y filtros (se pueden combinar) ----------

export const bancoDe = (oferta) => oferta.banco ?? SIN_BANCO;

export function filtrar(ofertas, filtros = {}) {
  const { texto = "", categoria = "todas", zona = "todas", banco = "todos", tarjeta = "todas", descuento = 0 } = filtros;
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);

  return ofertas.filter((oferta) => {
    if (categoria !== "todas" && oferta.categoria !== categoria) return false;
    // Las de "Todo el país" sirven en cualquier zona que elijan
    if (zona !== "todas" && ![zona, "Todo el país"].includes(oferta.zona)) return false;
    if (banco !== "todos" && bancoDe(oferta) !== banco) return false;
    if (tarjeta !== "todas" && !oferta.tarjeta?.includes(tarjeta)) return false;
    if (porcentaje(oferta) < descuento) return false;
    const dondeBuscar = sinTildes(`${oferta.negocio} ${oferta.titulo} ${oferta.descripcion} ${oferta.banco ?? ""}`);
    return palabras.every((palabra) => dondeBuscar.includes(palabra));
  });
}

// ---------- Comparar dos versiones de una oferta ----------

// Los campos que cambian la promoción. Los demás son redacción o presentación
export const DATOS_DE_LA_PROMO = ["descuento", "precioAntes", "precioOferta", "tipo", "dias", "fechaInicio", "fechaFin",
  "zona", "condiciones", "banco", "tarjeta"];

// Nombres de los campos que no son iguales. La fecha de verificación no cuenta
export function camposDistintos(una, otra) {
  const valor = (oferta, campo) => JSON.stringify(campo === "dias" ? oferta.dias?.map(sinTildes) : oferta[campo]);
  const campos = new Set([...Object.keys(una), ...Object.keys(otra)]);
  campos.delete("fechaVerificada");
  return [...campos].filter((campo) => valor(una, campo) !== valor(otra, campo));
}

// ---------- Descuento ----------

// Usa el campo "descuento" si existe ("2x1", "Gratis").
// Si no, calcula el porcentaje con los dos precios. Con un solo precio, muestra ese: "$3".
export function textoDescuento(oferta) {
  const { descuento, precioAntes, precioOferta } = oferta;
  let texto = "Oferta";
  if (descuento) {
    texto = descuento.trim().replace(/^[-−]/, "");
  } else if (precioAntes > 0 && precioOferta >= 0) {
    texto = `${Math.round((1 - precioOferta / precioAntes) * 100)}%`;
  } else if (precioOferta >= 0) {
    texto = textoPrecio(precioOferta).replace(".00", "");
  }
  return texto === "100%" ? "Gratis" : texto;
}

// El descuento como número, para filtrar y comparar. "2x1" equivale a 50.
// "Hasta 80%" cuenta como 0: solo unos productos llegan a ese descuento.
export function porcentaje(oferta) {
  const texto = textoDescuento(oferta);
  if (texto === "Gratis") return 100;
  if (texto === "2x1") return 50;
  return Number(texto.match(/^(\d+(?:\.\d+)?)%/)?.[1] ?? 0);
}

// ["credito", "debito"] -> "Tarjeta de crédito o débito BAC"
export function textoDePago({ banco, tarjeta = [] }) {
  if (!banco) return "Con cualquier forma de pago";
  if (tarjeta.includes("credito") && tarjeta.includes("debito")) return `Tarjeta de crédito o débito ${banco}`;
  if (tarjeta.includes("credito")) return `Tarjeta de crédito ${banco}`;
  if (tarjeta.includes("debito")) return `Tarjeta de débito ${banco}`;
  if (tarjeta.includes("puntos")) return `Puntos ${banco}`;
  return `Tarjeta ${banco}`;
}

// 1249.9 -> "$1,249.90"
export function textoPrecio(cantidad) {
  return `$${cantidad.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
