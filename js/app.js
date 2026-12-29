// Une todo: carga las ofertas, las pone en la página y responde a los toques.

import {
  DIAS, diaDeLaSemana, diasEntre, estadoDeOferta, etiquetaVigencia, fechaCorta,
  fechaLarga, fechasDeEstaSemana, hoyEnElSalvador, semanaDe, sinTildes, textoDeDias, textoDeRango, unirConY,
} from "./fechas.js";
import {
  bancoDe, CATEGORIAS, destacadasDeHoy, filtrar, ofertasDeHoy, ofertasDeLaSemana, ordenar, porcentaje, SIN_BANCO,
  TARJETAS, textoDePago, textoDescuento, textoPrecio,
} from "./ofertas.js";
import { revisarOferta } from "./revisar.js";
import { crearHoja } from "./hoja.js";
import { contarOferta, contarVisita } from "./visitas.js";

const $ = (id) => document.getElementById(id);
const menosMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
const esCelular = matchMedia("(max-width: 759px)");

const SIN_FILTROS = { texto: "", categoria: "todas", zona: "todas", banco: "todos", tarjeta: "todas", descuento: 0 };

// Lo que la página recuerda mientras está abierta
const estado = {
  ofertas: [],
  hoy: hoyEnElSalvador(),
  filtros: { ...SIN_FILTROS },
  orden: "vence",
};

// ---------- Cargar los datos ----------

async function cargar() {
  $("mensaje").hidden = true;
  $("contenido").hidden = false;
  try {
    const respuesta = await fetch("data/ofertas.json", { cache: "no-cache", signal: AbortSignal.timeout(15000) });
    if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}`);
    const datos = await respuesta.json();
    if (!Array.isArray(datos)) throw new Error("ofertas.json no es una lista");
    estado.ofertas = datos.filter(estaBienEscrita).filter(esLaPrimeraConEseId);
  } catch (error) {
    console.error("No se cargaron las ofertas:", error);
    mostrarMensaje("Hoy Ahorras", "No pudimos cargar las ofertas.", "Revisá tu conexión y volvé a intentar.", true);
    return;
  }
  pintarTodo();
  abrirDesdeEnlace();
}

// Una oferta mal escrita se esconde, pero no bota toda la página
function estaBienEscrita(oferta) {
  const errores = revisarOferta(oferta);
  if (errores.length > 0) console.warn(`Oferta escondida (${oferta?.id ?? "sin id"}):`, errores.join("; "));
  return errores.length === 0;
}

const esLaPrimeraConEseId = (oferta, i, todas) => todas.findIndex((otra) => otra.id === oferta.id) === i;

function mostrarMensaje(titular, titulo, texto, sePuedeReintentar) {
  $("titular").textContent = titular;
  $("titular-extra").textContent = "";
  $("contenido").hidden = true;
  $("mensaje-titulo").textContent = titulo;
  $("mensaje-texto").textContent = texto;
  $("reintentar").hidden = !sePuedeReintentar;
  $("mensaje").hidden = false;
}

// ---------- Piezas que se repiten ----------

const copiarMolde = (id) => $(id).content.firstElementChild.cloneNode(true);

// El descuento en grande. Los porcentajes llevan "% menos" al lado del número.
function crearCifra(oferta) {
  const texto = textoDescuento(oferta);
  const esPorcentaje = /^\d+%$/.test(texto);
  const cifra = document.createElement("span");
  cifra.className = "cifra";
  cifra.append(esPorcentaje ? texto.slice(0, -1) : texto);

  if (esPorcentaje) {
    const lado = document.createElement("span");
    lado.className = "lado";
    const signo = document.createElement("b");
    signo.textContent = "%";
    const menos = document.createElement("i");
    menos.textContent = " menos";
    lado.append(signo, menos);
    cifra.append(lado);
  }
  // Los textos largos, como "Gratis", se achican para caber
  const letras = esPorcentaje ? texto.length + 0.2 : texto.length;
  cifra.style.setProperty("--escala", Math.min(1, 3.2 / letras).toFixed(2));
  return cifra;
}

// En la agenda va más corto: "−25%"
function crearCifraCorta(oferta) {
  const texto = textoDescuento(oferta);
  const cifra = document.createElement("span");
  cifra.className = texto.length > 4 ? "cifra larga" : "cifra";
  cifra.textContent = /^\d+%$/.test(texto) ? `−${texto}` : texto;
  return cifra;
}

function ponerVigencia(etiqueta, oferta) {
  etiqueta.textContent = etiquetaVigencia(oferta, estado.hoy);
  etiqueta.classList.toggle("urgente", diasEntre(estado.hoy, oferta.fechaFin) <= 1);
}

// Si la foto falla, se quita y queda el diseño con el descuento gigante
function ponerFoto(contenedor, oferta, { grande = false } = {}) {
  if (!oferta.imagen) return;
  const foto = document.createElement("img");
  foto.className = "foto";
  foto.alt = ""; // el nombre del producto ya está escrito al lado
  foto.decoding = "async"; // la página no se detiene mientras la prepara
  if (!grande) foto.loading = "lazy"; // las de abajo se bajan hasta que hacen falta
  foto.addEventListener("error", () => {
    foto.remove();
    contenedor.classList.remove("con-foto");
  });
  // En las tarjetas y en el celular basta una versión más liviana de la foto
  foto.src = grande && !esCelular.matches ? oferta.imagen : oferta.imagen.replace("w=1200&h=800", "w=800&h=533");
  contenedor.classList.add("con-foto");
  contenedor.prepend(foto);
}

// Llena un molde con los datos de una oferta
function crearOferta(molde, oferta, cifra) {
  const elemento = copiarMolde(molde);
  const boton = elemento.querySelector("button");
  boton.dataset.id = oferta.id;
  boton.dataset.cat = oferta.categoria;
  boton.querySelector(".lugar-cifra").replaceWith(cifra);
  boton.querySelector(".titulo").textContent = oferta.titulo;
  boton.querySelector(".negocio").textContent = `${oferta.negocio}, ${oferta.zona}`;
  if (!oferta.ejemplo) boton.querySelector(".ejemplo")?.remove();
  ponerVigencia(boton.querySelector(".cuando"), oferta);
  return elemento;
}

function crearGrande(oferta) {
  const elemento = crearOferta("molde-grande", oferta, crearCifra(oferta));
  ponerFoto(elemento.querySelector("button"), oferta);
  return elemento;
}

function crearTarjeta(oferta) {
  const elemento = crearOferta("molde-tarjeta", oferta, crearCifra(oferta));
  elemento.querySelector(".cuales-dias").textContent = textoDeDias(oferta);
  ponerFoto(elemento.querySelector("button"), oferta);
  // Este nombre deja que el navegador mueva la tarjeta a su nuevo lugar al filtrar
  elemento.style.viewTransitionName = `oferta-${oferta.id}`;
  return elemento;
}

function crearFila(oferta) {
  const elemento = crearOferta("molde-fila", oferta, crearCifraCorta(oferta));
  elemento.querySelector(".negocio").textContent = oferta.ejemplo ? `${oferta.negocio} (ejemplo)` : oferta.negocio;

  const dias = fechasDeEstaSemana(oferta, estado.hoy).map(diaDeLaSemana);
  elemento.querySelector(".aplica").textContent = `Esta semana aplica: ${unirConY(dias.map((dia) => DIAS[dia]))}`;

  // Una barra por cada grupo de días seguidos: martes y jueves son dos barras
  const tramos = elemento.querySelector(".tramos");
  dias.forEach((dia, i) => {
    if (dias[i - 1] === dia - 1) return; // ya está dentro de la barra anterior
    let ultimo = dia;
    while (dias.includes(ultimo + 1)) ultimo++;
    const tramo = document.createElement("span");
    tramo.className = "tramo";
    tramo.style.gridColumn = `${dia + 1} / ${ultimo + 2}`;
    tramos.append(tramo);
  });
  return elemento;
}

// Cada tarjeta se crea una sola vez y se reutiliza al filtrar: así no parpadean las fotos
const yaCreadas = new Map();
function reutilizar(crear, oferta) {
  const clave = `${crear.name} ${oferta.id}`;
  if (!yaCreadas.has(clave)) yaCreadas.set(clave, crear(oferta));
  return yaCreadas.get(clave);
}

// ---------- Pintar la página ----------

function pintarTodo() {
  const { ofertas, hoy } = estado;
  yaCreadas.clear(); // cambiaron los datos o el día
  const deHoy = ofertasDeHoy(ofertas, hoy);
  const deLaSemana = ofertasDeLaSemana(ofertas, hoy);

  $("nota-ejemplo").hidden = !ofertas.some((oferta) => oferta.ejemplo);
  if (deLaSemana.length === 0) {
    mostrarMensaje("Hoy no hay ofertas.", "Tampoco hay para el resto de la semana.", "Volvé el lunes, cuando empieza la otra semana.", false);
    return;
  }

  pintarTitular(deHoy);
  const destacadas = destacadasDeHoy(ofertas, hoy);
  $("seccion-destacadas").hidden = destacadas.length === 0;
  $("destacadas").replaceChildren(...destacadas.map(crearGrande));

  $("fecha-hoy").textContent = `Hoy, ${DIAS[diaDeLaSemana(hoy)]} ${Number(hoy.slice(8))}.`;
  $("dias-semana").replaceChildren(...semanaDe(hoy).map(crearDiaDelEncabezado));
  pintarFiltros(deLaSemana);
  pintarListas();
}

function pintarTitular(deHoy) {
  const cantidad = deHoy.length;
  $("titular").textContent = cantidad === 0 ? "Hoy no hay ofertas."
    : cantidad === 1 ? "Hoy hay una oferta."
    : `Hoy hay ${cantidad} ofertas.`;

  const vencenEn = (dias) => deHoy.filter((oferta) => diasEntre(estado.hoy, oferta.fechaFin) === dias).length;
  const frase = (n, cuando) => {
    if (cantidad === 1) return `Vence ${cuando}.`;
    return n === 1 ? `Una vence ${cuando}.` : `${n} vencen ${cuando}.`;
  };
  $("titular-extra").textContent = cantidad === 0 ? "Mirá las de esta semana."
    : vencenEn(0) > 0 ? frase(vencenEn(0), "hoy")
    : vencenEn(1) > 0 ? frase(vencenEn(1), "mañana")
    : "Usalas antes de que venzan.";
}

function crearDiaDelEncabezado(fecha) {
  const dia = document.createElement("div");
  if (fecha === estado.hoy) dia.className = "es-hoy";
  if (fecha < estado.hoy) dia.className = "paso";
  const numero = document.createElement("b");
  numero.textContent = Number(fecha.slice(8));
  dia.append(DIAS[diaDeLaSemana(fecha)][0].toUpperCase(), numero);
  return dia;
}

// Solo se ofrecen las categorías y zonas que tienen algo vigente
function pintarFiltros(ofertas) {
  const conOfertas = Object.keys(CATEGORIAS).filter((clave) => ofertas.some((oferta) => oferta.categoria === clave));
  if (!conOfertas.includes(estado.filtros.categoria)) estado.filtros.categoria = "todas";
  $("categorias").replaceChildren(...["todas", ...conOfertas].map((clave) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.dataset.categoria = clave;
    boton.textContent = CATEGORIAS[clave] ?? "Todo";
    return boton;
  }));

  const sinRepetir = (lista) => [...new Set(lista)].sort((a, b) => a.localeCompare(b, "es"));
  const bancos = sinRepetir(ofertas.map(bancoDe).filter((banco) => banco !== SIN_BANCO));
  if (ofertas.some((oferta) => !oferta.banco)) bancos.unshift(SIN_BANCO);
  const tarjetas = Object.keys(TARJETAS).filter((clave) => ofertas.some((oferta) => oferta.tarjeta?.includes(clave)));
  const descuentos = [20, 30, 40, 50].filter((minimo) => ofertas.some((oferta) => porcentaje(oferta) >= minimo));

  llenarSelector("banco", "Todos los bancos", bancos.map((banco) => [banco, banco]));
  llenarSelector("tarjeta", "Forma de pago", tarjetas.map((clave) => [TARJETAS[clave], clave]));
  llenarSelector("descuento", "Descuento", descuentos.map((minimo) => [`${minimo}% o más`, minimo]));
  llenarSelector("zona", "Todas las zonas", sinRepetir(ofertas.map((oferta) => oferta.zona)).map((zona) => [zona, zona]));
}

function llenarSelector(campo, nombreDeTodos, opciones) {
  // Si lo que estaba elegido ya no existe, vuelve a "todos"
  if (!opciones.some(([, valor]) => valor === estado.filtros[campo])) estado.filtros[campo] = SIN_FILTROS[campo];
  $(campo).replaceChildren(new Option(nombreDeTodos, SIN_FILTROS[campo]), ...opciones.map(([nombre, valor]) => new Option(nombre, valor)));
}

function pintarListas() {
  const { ofertas, hoy, filtros, orden } = estado;
  const encontradas = ordenar(filtrar(ofertas, filtros), orden);
  const deHoy = ofertasDeHoy(encontradas, hoy);
  const deLaSemana = ofertasDeLaSemana(encontradas, hoy);
  const hayFiltros = Object.keys(SIN_FILTROS).some((campo) => String(filtros[campo]).trim() !== String(SIN_FILTROS[campo]));

  // Los controles muestran siempre lo que está elegido
  for (const boton of $("categorias").children) {
    boton.setAttribute("aria-pressed", boton.dataset.categoria === filtros.categoria);
  }
  for (const campo of ["banco", "tarjeta", "descuento", "zona"]) {
    $(campo).value = filtros[campo];
    $(campo).classList.toggle("elegida", filtros[campo] !== SIN_FILTROS[campo]);
  }
  $("limpiar").hidden = !hayFiltros;

  // Hoy
  $("lista-hoy").replaceChildren(...deHoy.map((oferta) => reutilizar(crearTarjeta, oferta)));
  $("cuenta").textContent = deHoy.length === 1 ? "1 oferta" : `${deHoy.length} ofertas`;
  $("sin-hoy").hidden = deHoy.length > 0;
  if (deHoy.length === 0) {
    $("sin-hoy-titulo").textContent = hayFiltros ? "Hoy no hay nada así." : "Hoy no aplica ninguna.";
    $("sin-hoy-texto").textContent = deLaSemana.length > 0
      ? `Esta semana sí: mirá ${deLaSemana.length === 1 ? "la que aparece" : `las ${deLaSemana.length} que aparecen`} abajo.`
      : "Probá con otro banco, otra categoría u otra palabra.";
    $("sin-hoy").querySelector(".quitar-filtros").hidden = !hayFiltros;
  }

  // Esta semana
  $("lista-semana").replaceChildren(...deLaSemana.map((oferta) => reutilizar(crearFila, oferta)));
  $("agenda").hidden = deLaSemana.length === 0;
  $("sin-semana").hidden = deLaSemana.length > 0;
  $("sin-semana-texto").textContent = "De aquí al domingo no hay ofertas con esos filtros.";
}

// Vuelve a pintar las listas sin que la persona pierda el lugar por donde iba
function actualizarListas({ suave = true } = {}) {
  const semanaArriba = $("semana").getBoundingClientRect().top < innerHeight / 2;
  const seccion = semanaArriba ? $("semana") : $("hoy");
  const pintar = () => {
    pintarListas();
    const yaSePaso = seccion.getBoundingClientRect().top < 0;
    if (yaSePaso || semanaArriba) seccion.scrollIntoView({ behavior: "instant" });
  };
  // En el celular el cambio es inmediato: mover tantas tarjetas a la vez lo traba
  if (suave && !esCelular.matches && document.startViewTransition && !menosMovimiento.matches) {
    // Si tocás otro filtro muy rápido, el movimiento anterior se cancela: no es un error
    document.startViewTransition(pintar).ready.catch(() => {});
  } else {
    pintar();
  }
}

// ---------- Buscar, filtrar y ordenar ----------

$("buscar").addEventListener("input", (evento) => {
  estado.filtros.texto = evento.target.value;
  pintarListas(); // al escribir tiene que ser inmediato
  subirBuscador();
});
// Deja el buscador arriba y los resultados debajo, siempre en el mismo lugar.
// Así el teclado no los tapa y la página no se mueve mientras escribís.
function subirBuscador() {
  $("hoy").scrollIntoView({ behavior: "instant" });
}
$("buscar").addEventListener("focus", () => { if (esCelular.matches) subirBuscador(); });
$("buscar").addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && esCelular.matches) evento.target.blur(); // baja el teclado
});
for (const campo of ["banco", "tarjeta", "descuento", "zona"]) {
  $(campo).addEventListener("change", (evento) => {
    estado.filtros[campo] = campo === "descuento" ? Number(evento.target.value) : evento.target.value;
    actualizarListas();
  });
}
$("orden").addEventListener("change", (evento) => {
  estado.orden = evento.target.value;
  actualizarListas();
});
$("categorias").addEventListener("click", (evento) => {
  const boton = evento.target.closest("button");
  if (!boton) return;
  estado.filtros.categoria = boton.dataset.categoria;
  actualizarListas();
});
for (const boton of document.querySelectorAll(".quitar-filtros")) {
  boton.addEventListener("click", () => {
    estado.filtros = { ...SIN_FILTROS };
    $("buscar").value = "";
    actualizarListas();
    $("categorias").firstElementChild.focus({ preventScroll: true }); // el botón que tenía el foco ya no está
  });
}
$("ir-a-buscar").addEventListener("click", () => {
  if ($("contenido").hidden) return;
  subirBuscador();
  $("buscar").focus({ preventScroll: true });
});
$("reintentar").addEventListener("click", cargar);

// ---------- Detalle de una oferta ----------

const hoja = crearHoja({
  dialogo: $("detalle"), hoja: $("hoja"), velo: $("velo"), tapa: $("tapa"),
  alCerrar: quitarEnlace,
});
$("cerrar").addEventListener("click", hoja.cerrar);

// Tocar cualquier oferta, en cualquier sección, abre su detalle
$("contenido").addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-id]");
  if (!boton) return;
  // Queda en el historial: así el botón "atrás" del celular cierra el detalle
  history.pushState({ desdeLaPagina: true }, "", `#oferta=${boton.dataset.id}`);
  const conTeclado = evento.detail === 0;
  mostrarDetalle(estado.ofertas.find((oferta) => oferta.id === boton.dataset.id), { sinAnimar: conTeclado });
});

const enlaceDe = (oferta) => `${location.origin}${location.pathname}#oferta=${oferta.id}`;

// El mensaje lleva la fecha completa: "vence hoy" sería mentira si lo leen mañana
function mensajeDeWhatsApp(oferta) {
  const descuento = textoDescuento(oferta);
  const lineas = [
    `${oferta.ejemplo ? "[Ejemplo] " : ""}${descuento.endsWith("%") ? `${descuento} menos` : descuento}: ${oferta.titulo}`,
    `${oferta.negocio}, ${oferta.zona}. ${textoDeDias(oferta)}, hasta el ${fechaLarga(oferta.fechaFin)}.`,
    enlaceDe(oferta),
  ];
  return `https://wa.me/?text=${encodeURIComponent(lineas.join("\n"))}`;
}

function mostrarDetalle(oferta, opciones) {
  $("hoja").dataset.cat = oferta.categoria;
  ponerVigencia($("d-vigencia"), oferta);
  $("d-cifra").replaceChildren(crearCifra(oferta));
  $("d-titulo").textContent = oferta.titulo;
  $("d-lugar").textContent = `${oferta.negocio}, ${oferta.zona}`;

  // Los precios son opcionales
  const { precioAntes, precioOferta } = oferta;
  $("d-precio").hidden = precioOferta == null;
  if (precioOferta != null) $("d-ahora").textContent = textoPrecio(precioOferta);
  $("d-precio").querySelector("s").hidden = precioAntes == null;
  if (precioAntes != null) $("d-antes").textContent = textoPrecio(precioAntes);

  $("d-descripcion").textContent = oferta.descripcion;
  const elegidos = oferta.tipo === "diaria" ? oferta.dias.map(sinTildes) : DIAS.map(sinTildes);
  $("d-dias").replaceChildren(...DIAS.map((nombre) => {
    const dia = document.createElement("span");
    dia.textContent = nombre[0].toUpperCase();
    dia.classList.toggle("si", elegidos.includes(sinTildes(nombre)));
    return dia;
  }));
  $("d-cuando").textContent = `${textoDeDias(oferta)}, ${textoDeRango(oferta.fechaInicio, oferta.fechaFin)}.`;
  $("d-pago").textContent = `${textoDePago(oferta)}.`;
  $("d-condiciones").textContent = oferta.condiciones;
  $("d-verificada").textContent = `El ${fechaLarga(oferta.fechaVerificada)}.`;
  $("d-ejemplo").hidden = !oferta.ejemplo;
  $("d-whatsapp").href = mensajeDeWhatsApp(oferta);
  $("d-fuente").href = oferta.enlaceFuente;

  $("tapa").querySelector(".foto")?.remove();
  $("tapa").classList.remove("con-foto");
  ponerFoto($("tapa"), oferta, { grande: true });
  hoja.abrir(opciones);
  $("cuerpo").scrollTop = 0; // después de abrir: cerrada no se puede mover
  contarOferta(oferta.id);
}

// ---------- Enlace directo: #oferta=id ----------

const idDelEnlace = () => location.hash.match(/^#oferta=(.+)$/)?.[1];

function quitarEnlace() {
  if (!idDelEnlace()) return;
  if (history.state?.desdeLaPagina) history.back();
  else history.replaceState(null, "", location.pathname + location.search);
}

function abrirDesdeEnlace() {
  const id = idDelEnlace();
  $("aviso-enlace").hidden = true;
  if (!id) return hoja.cerrar();
  if (estado.ofertas.length === 0) return; // todavía no cargan

  const oferta = estado.ofertas.find((una) => una.id === id);
  const situacion = oferta ? estadoDeOferta(oferta, estado.hoy) : "no existe";
  if (situacion === "vigente") return mostrarDetalle(oferta, { sinAnimar: true });

  // La oferta del enlace ya no sirve: lo decimos y quedan las demás a la vista
  $("aviso-enlace").textContent = {
    vencida: () => `La oferta que te compartieron venció el ${fechaCorta(oferta.fechaFin)}. Mirá las que siguen vigentes.`,
    futura: () => `La oferta que te compartieron empieza el ${fechaCorta(oferta.fechaInicio)}. Mientras tanto, mirá las de hoy.`,
    "no existe": () => "No encontramos la oferta que te compartieron. Mirá las que están vigentes.",
  }[situacion]();
  $("aviso-enlace").hidden = false;
  history.replaceState(null, "", location.pathname + location.search);
}
addEventListener("popstate", abrirDesdeEnlace); // botón "atrás" o un enlace nuevo con la página ya abierta

// Si la página quedó abierta desde ayer, se actualiza al volver a verla
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || estado.ofertas.length === 0) return;
  const hoy = hoyEnElSalvador();
  if (hoy === estado.hoy) return;
  estado.hoy = hoy;
  $("mensaje").hidden = true;
  $("contenido").hidden = false;
  pintarTodo();
});

if (location.protocol !== "file:") {
  cargar();
  contarVisita();
}
