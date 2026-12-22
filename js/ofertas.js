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
  const destacadas = ofertasDeHoy(ofertas, hoy).filter((oferta) => oferta.destacada);
  return ordenar(destacadas).slice(0, MAXIMO_DESTACADAS);
}

// ---------- Buscador y filtros (se pueden combinar) ----------

export function filtrar(ofertas, { texto = "", categoria = "todas", zona = "todas" } = {}) {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);

  return ofertas.filter((oferta) => {
    if (categoria !== "todas" && oferta.categoria !== categoria) return false;
    // Las de "Todo el país" sirven en cualquier zona que elijan
    if (zona !== "todas" && ![zona, "Todo el país"].includes(oferta.zona)) return false;
    const dondeBuscar = sinTildes(`${oferta.negocio} ${oferta.titulo} ${oferta.descripcion}`);
    return palabras.every((palabra) => dondeBuscar.includes(palabra));
  });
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

// 1249.9 -> "$1,249.90"
export function textoPrecio(cantidad) {
  return `$${cantidad.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
