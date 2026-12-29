// El panel: entrar con la clave, revisar, agregar, editar y quitar ofertas, y ver las visitas.

import { CONTADOR, ESPACIO } from "./config.js";
import { DIAS, estadoDeOferta, etiquetaVigencia, fechaCorta, hoyEnElSalvador, sinTildes, sumarDias, textoDeDias, textoDeRango } from "./fechas.js";
import { ErrorDeGitHub, guardarArchivo, leerArchivo, revisarClave } from "./github.js";
import { crearCifra } from "./cifra.js";
import {
  bancoDe, camposDistintos, CATEGORIAS, DATOS_DE_LA_PROMO, MAXIMO_DESTACADAS, SIN_BANCO, TARJETAS, textoDePago, textoDescuento, textoPrecio,
} from "./ofertas.js";
import { revisarCola, revisarLista, revisarOferta } from "./revisar.js";
import { claves, horaEnElSalvador } from "./visitas.js";

// La clave solo se puede escribir en una conexión segura (o en tu computadora)
if (!window.isSecureContext) {
  location.replace(location.href.replace("http:", "https:"));
  throw new Error("El panel solo funciona con https");
}

const $ = (id) => document.getElementById(id);
const ARCHIVO = "data/ofertas.json";
const COLA = "data/pendientes.json"; // lo que propone el agente y todavía no se publica
const ESTADOS = { todas: "Todas", vigente: "Vigentes", futura: "Por empezar", vencida: "Vencidas" };

const estado = {
  clave: "",
  ofertas: [],
  cola: { pendientes: [], descartadas: [] },
  filtro: "todas",
  abierta: null, // la oferta abierta en el editor, o null si es nueva
  esPendiente: false, // true si la abierta viene de "Por revisar"
  enPrevia: false, // true cuando se ve la vista previa y no el formulario
  fotoNueva: null, // foto subida, ya reducida, que falta guardar
  ocupado: false,
};

// ---------- Entrar y salir ----------

$("crear-clave").href = "https://github.com/settings/personal-access-tokens/new";

async function entrar(clave, recordar) {
  await revisarClave(clave);
  estado.clave = clave;
  sessionStorage.setItem("hoyhay-clave", clave);
  if (recordar) localStorage.setItem("hoyhay-clave", clave);
  localStorage.setItem("hoyhay-no-contar", "si"); // tus propias visitas no se cuentan
  await cargarOfertas();
  $("entrada").hidden = true;
  $("panel").hidden = false;
  mostrarVista(porRevisar().length > 0 ? "revisar" : "ofertas");
}

function olvidarClave() {
  estado.clave = "";
  sessionStorage.removeItem("hoyhay-clave");
  localStorage.removeItem("hoyhay-clave");
}

function mostrarErrorDeEntrada(error) {
  $("error-entrar").textContent = error instanceof ErrorDeGitHub ? error.message : `No se pudo abrir el panel: ${error.message}`;
  $("error-entrar").hidden = false;
}

$("form-entrar").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const boton = evento.submitter ?? $("form-entrar").querySelector("button");
  $("error-entrar").hidden = true;
  boton.disabled = true;
  boton.textContent = "Entrando…";
  try {
    await entrar($("clave").value.trim(), $("recordar").checked);
    $("clave").value = "";
  } catch (error) {
    olvidarClave();
    mostrarErrorDeEntrada(error);
  }
  boton.disabled = false;
  boton.textContent = "Entrar";
});

$("salir").addEventListener("click", () => {
  olvidarClave();
  location.reload();
});

// ---------- Ofertas ----------

async function cargarOfertas() {
  const [ofertas, cola] = await Promise.all([leerArchivo(estado.clave, ARCHIVO), leerArchivo(estado.clave, COLA)]);
  estado.ofertas = JSON.parse(ofertas.texto);
  estado.cola = JSON.parse(cola.texto);
  pintarListas();
}

// Todos los cambios pasan por aquí. Primero lee lo último que hay en GitHub y le aplica
// solo este cambio: así no se borra algo que hayás guardado desde otro dispositivo.
async function guardarEn(archivo, revisar, cambiar, mensaje) {
  for (let intento = 1; ; intento++) {
    const { texto, version } = await leerArchivo(estado.clave, archivo);
    const nuevo = cambiar(JSON.parse(texto));
    const errores = revisar(nuevo);
    if (errores.length > 0) throw new Error(errores.join("\n"));
    try {
      await guardarArchivo(estado.clave, archivo, new TextEncoder().encode(`${JSON.stringify(nuevo, null, 2)}\n`), mensaje, version);
      return nuevo;
    } catch (error) {
      if (error.estado !== 409 || intento === 3) throw error;
    }
  }
}

async function guardarCambio(cambiar, mensaje) {
  estado.ofertas = await guardarEn(ARCHIVO, revisarLista, cambiar, mensaje);
  pintarListas();
}

async function guardarCola(cambiar, mensaje) {
  estado.cola = await guardarEn(COLA, revisarCola, cambiar, mensaje);
  pintarListas();
}

// Saca ofertas de "Por revisar". Si se descartan, se anotan para que el agente no las vuelva a proponer
function sacarDeLaCola(ofertas, { descartar }) {
  const ids = ofertas.map((oferta) => oferta.id);
  const hoy = hoyEnElSalvador();
  return guardarCola(({ pendientes, descartadas }) => ({
    pendientes: pendientes.filter((oferta) => !ids.includes(oferta.id)),
    descartadas: descartar ? [...descartadas.filter((una) => una.fechaFin >= hoy), ...ofertas.map(resumirDescartada)] : descartadas,
  }), descartar ? `Descarta ${ids.join(", ")}` : "Quita de por revisar lo ya publicado");
}
const resumirDescartada = (oferta) => Object.fromEntries(
  ["id", "negocio", "titulo", "enlaceFuente", ...DATOS_DE_LA_PROMO].map((nombre) => [nombre, oferta[nombre]]));

function avisar(texto) {
  $("aviso").textContent = texto;
  $("aviso").hidden = false;
  scrollTo({ top: 0 });
}
const SE_VE_PRONTO = "En la página se ve en uno o dos minutos; si no aparece, esperá hasta 10 y recargala.";

// Las fotos del repositorio están una carpeta arriba del panel
const rutaDeFoto = (imagen) => (imagen.startsWith("img/") ? `../${imagen}` : imagen);

function crear(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function pintarListas() {
  pintarLista();
  pintarPorRevisar();
}

const publicada = (id) => estado.ofertas.find((oferta) => oferta.id === id);

// Las que esperan el visto bueno. No salen las vencidas ni las que ya quedaron publicadas igual
function porRevisar() {
  const hoy = hoyEnElSalvador();
  return estado.cola.pendientes
    .map((oferta) => ({ ...oferta, destacada: publicada(oferta.id)?.destacada ?? false })) // destacar lo decidís vos
    .filter((oferta) => estadoDeOferta(oferta, hoy) !== "vencida")
    .filter((oferta) => !publicada(oferta.id) || camposDistintos(publicada(oferta.id), oferta).length > 0)
    .sort((a, b) => a.fechaFin.localeCompare(b.fechaFin));
}

function pintarPorRevisar() {
  const lista = porRevisar();
  $("pestana-revisar").textContent = lista.length > 0 ? `Revisar (${lista.length})` : "Revisar";
  $("publicar-todas").hidden = lista.length < 2;
  $("nota-revisar").textContent = lista.length > 0
    ? "Todavía no se ven en la página. Tocá una para revisarla, editarla y publicarla."
    : "No hay nada pendiente. Aquí van a llegar las ofertas que encuentre el agente.";
  $("lista-revisar").replaceChildren(...lista.map((oferta) => crearRenglon(oferta, publicada(oferta.id) ? "Cambio" : "Nueva")));
}

// Un renglón de cualquiera de las dos listas
function crearRenglon(oferta, etiqueta) {
  const hoy = hoyEnElSalvador();
  const boton = crear("button", "renglon");
  boton.type = "button";
  boton.dataset.id = oferta.id;
  boton.dataset.cat = oferta.categoria;

  const foto = crear("span", "mini");
  if (oferta.imagen) {
    const imagen = crear("img");
    imagen.alt = "";
    imagen.loading = "lazy";
    imagen.src = rutaDeFoto(oferta.imagen).replace("w=1200&h=800", "w=160&h=160");
    foto.append(imagen);
  }
  const textos = crear("span", "textos");
  const cuando = estadoDeOferta(oferta, hoy) === "futura" ? `Empieza el ${fechaCorta(oferta.fechaInicio)}` : etiquetaVigencia(oferta, hoy);
  textos.append(
    crear("strong", "", oferta.negocio),
    crear("small", "", oferta.titulo),
    crear("small", "", [etiqueta, cuando, textoDeDias(oferta), oferta.destacada && "Destacada"].filter(Boolean).join(" · ")),
  );
  boton.append(foto, textos, crear("span", "monto", textoDescuento(oferta)));
  const fila = crear("li");
  fila.append(boton);
  return fila;
}

function pintarLista() {
  const hoy = hoyEnElSalvador();
  const situacion = (oferta) => estadoDeOferta(oferta, hoy);
  const cuantas = (clave) => estado.ofertas.filter((oferta) => clave === "todas" || situacion(oferta) === clave).length;

  $("estados").replaceChildren(...Object.entries(ESTADOS).map(([clave, nombre]) => {
    const boton = crear("button", "", `${nombre} (${cuantas(clave)})`);
    boton.type = "button";
    boton.dataset.estado = clave;
    boton.setAttribute("aria-pressed", clave === estado.filtro);
    return boton;
  }));

  const vencidas = cuantas("vencida");
  $("quitar-vencidas").hidden = vencidas === 0;
  $("quitar-vencidas").textContent = vencidas === 1 ? "Quitar la vencida" : `Quitar las ${vencidas} vencidas`;

  const palabras = sinTildes($("buscar").value).split(/\s+/).filter(Boolean);
  const visibles = estado.ofertas
    .filter((oferta) => estado.filtro === "todas" || situacion(oferta) === estado.filtro)
    .filter((oferta) => {
      const texto = sinTildes(`${oferta.negocio} ${oferta.titulo} ${bancoDe(oferta)}`);
      return palabras.every((palabra) => texto.includes(palabra));
    })
    .sort((a, b) => a.fechaFin.localeCompare(b.fechaFin));

  $("lista-vacia").hidden = visibles.length > 0;
  $("lista").replaceChildren(...visibles.map((oferta) => crearRenglon(oferta)));
}

$("buscar").addEventListener("input", pintarLista);
$("estados").addEventListener("click", (evento) => {
  const boton = evento.target.closest("button");
  if (!boton) return;
  estado.filtro = boton.dataset.estado;
  pintarLista();
  $("estados").querySelector(`[data-estado="${estado.filtro}"]`).focus(); // al repintar se perdía el foco
});
$("lista").addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-id]");
  if (boton) abrirEditor(publicada(boton.dataset.id));
});
$("lista-revisar").addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-id]");
  if (boton) abrirEditor(porRevisar().find((oferta) => oferta.id === boton.dataset.id), { esPendiente: true });
});

// Pone cada oferta en su lugar: reemplaza a la que tenga el mismo id o se agrega al final
const ponerEn = (lista, nuevas) => [
  ...lista.map((oferta) => nuevas.find((una) => una.id === oferta.id) ?? oferta),
  ...nuevas.filter((una) => !lista.some((oferta) => oferta.id === una.id)),
];

$("publicar-todas").addEventListener("click", async () => {
  const lista = porRevisar();
  if (!confirm(`¿Publicar las ${lista.length} ofertas sin abrirlas una por una?`)) return;
  const boton = $("publicar-todas");
  boton.disabled = true;
  try {
    await guardarCambio((ofertas) => ponerEn(ofertas, lista), `Publica ${lista.length} ofertas revisadas`);
    avisar(`Listo, publicamos ${lista.length} ofertas. ${SE_VE_PRONTO}`);
    await sacarDeLaCola(lista, { descartar: false }).catch(() => {}); // ya no salen en la lista: quedaron iguales a las publicadas
  } catch (error) {
    avisar(`No se publicaron. ${error.message}`);
  }
  boton.disabled = false;
});
$("agregar").addEventListener("click", () => abrirEditor(null));

$("quitar-vencidas").addEventListener("click", async () => {
  if (!confirm("¿Quitar todas las ofertas vencidas? En la página ya no se ven.")) return;
  const boton = $("quitar-vencidas");
  boton.disabled = true;
  try {
    const hoy = hoyEnElSalvador();
    await guardarCambio((lista) => lista.filter((oferta) => estadoDeOferta(oferta, hoy) !== "vencida"), "Quita ofertas vencidas");
    avisar("Listo, quitamos las vencidas.");
  } catch (error) {
    avisar(`No se quitaron. ${error.message}`);
  }
  boton.disabled = false;
});

// ---------- Formulario ----------

const formulario = $("form-oferta");
const campo = (nombre) => formulario.elements[nombre];

function crearCasillas(contenedor, nombre, opciones) {
  $(contenedor).replaceChildren(...opciones.map(([valor, texto]) => {
    const etiqueta = crear("label", "ficha");
    const casilla = crear("input");
    casilla.type = "checkbox";
    casilla.name = nombre;
    casilla.value = valor;
    etiqueta.append(casilla, texto);
    return etiqueta;
  }));
}
crearCasillas("dias", "dias", DIAS.map((dia) => [sinTildes(dia), dia]));
crearCasillas("tarjetas", "tarjeta", Object.entries(TARJETAS).map(([valor, nombre]) => [valor, nombre.replace(/^Tarjeta de c/, "C").replace(/^Tarjeta de d/, "D")]));
campo("categoria").replaceChildren(...Object.entries(CATEGORIAS).map(([valor, nombre]) => new Option(nombre, valor)));

const marcadas = (nombre) => [...formulario.querySelectorAll(`[name="${nombre}"]:checked`)].map((casilla) => casilla.value);
function marcar(nombre, valores = []) {
  const elegidos = valores.map(sinTildes);
  for (const casilla of formulario.querySelectorAll(`[name="${nombre}"]`)) casilla.checked = elegidos.includes(casilla.value);
}
const sugerir = (id, valores) => $(id).replaceChildren(...[...new Set(valores)].sort().map((valor) => new Option(valor)));

function abrirEditor(oferta, { esPendiente = false } = {}) {
  formulario.reset();
  estado.abierta = oferta ?? null;
  estado.esPendiente = esPendiente;
  estado.fotoNueva = null;
  $("eliminar").hidden = !oferta;
  $("eliminar").textContent = esPendiente ? "Descartar" : "Eliminar";
  $("error-oferta").hidden = true;
  $("galeria").hidden = true;
  $("ver-galeria").setAttribute("aria-expanded", "false");
  sugerir("bancos", estado.ofertas.map(bancoDe).filter((banco) => banco !== SIN_BANCO));
  sugerir("zonas", ["Todo el país", "Varias sucursales", ...estado.ofertas.map((una) => una.zona)]);

  const hoy = hoyEnElSalvador();
  const datos = oferta ?? { fechaInicio: hoy, fechaFin: hoy, categoria: "comida" };
  for (const nombre of ["negocio", "titulo", "descripcion", "descuento", "categoria", "precioAntes", "precioOferta",
    "banco", "fechaInicio", "fechaFin", "zona", "enlaceFuente", "condiciones", "imagen"]) {
    campo(nombre).value = datos[nombre] ?? "";
  }
  marcar("dias", datos.tipo === "diaria" ? datos.dias : []);
  marcar("tarjeta", datos.tarjeta);
  campo("destacada").checked = datos.destacada === true;
  verFoto(datos.imagen ? rutaDeFoto(datos.imagen) : "");
  if (esPendiente) verPrevia();
  else verFormulario();
  $("editor").showModal();
  $("campos").scrollTop = 0;
}

// ---------- Vista previa ----------

function verFormulario() {
  estado.enPrevia = false;
  $("titulo-editor").textContent = estado.abierta ? "Editar oferta" : "Agregar oferta";
  $("previa").hidden = true;
  $("campos").hidden = false;
  $("editar").hidden = true;
  $("guardar").textContent = "Ver cómo queda";
}

function verPrevia() {
  const oferta = { ...leerFormulario(), id: idAbierta() };
  estado.enPrevia = true;
  $("titulo-editor").textContent = "Así se va a ver";
  $("campos").hidden = true;
  $("previa").hidden = false;
  $("editar").hidden = false;
  $("guardar").textContent = publicada(oferta.id) ? "Publicar cambios" : "Publicar";
  $("previa").replaceChildren(crearTarjetaDePrueba(oferta), crearDetalleDePrueba(oferta));
  $("previa").scrollTop = 0;
}
$("editar").addEventListener("click", () => {
  verFormulario();
  $("campos").scrollTop = 0;
  campo("negocio").focus({ preventScroll: true });
});

// La misma tarjeta de la página, con la foto elegida
function crearTarjetaDePrueba(oferta) {
  const tarjeta = crear("div", "tarjeta");
  tarjeta.dataset.cat = oferta.categoria;
  const direccion = $("vista-foto").getAttribute("src");
  const cambiar = crear("button", "boton claro cambiar-foto", direccion ? "Cambiar foto" : "Poner foto");
  cambiar.type = "button";
  cambiar.addEventListener("click", () => {
    verFormulario();
    if ($("galeria").hidden) $("ver-galeria").click();
    $("ver-galeria").closest("fieldset").scrollIntoView({ block: "start" });
    $("ver-galeria").focus({ preventScroll: true });
  });
  if (direccion) {
    const foto = crear("img", "foto");
    foto.alt = "";
    foto.src = direccion;
    tarjeta.append(foto);
  }
  tarjeta.append(
    crearCifra(oferta),
    crear("span", "cuando", etiquetaVigencia(oferta, hoyEnElSalvador())),
    crear("span", "titulo", oferta.titulo),
    crear("small", "negocio", `${oferta.negocio}, ${oferta.zona}`),
    crear("small", "cuales-dias", textoDeDias(oferta)),
  );
  const marco = crear("div", "marco");
  marco.append(tarjeta, cambiar);
  return marco;
}

function crearDetalleDePrueba(oferta) {
  const precios = [oferta.precioOferta !== undefined && textoPrecio(oferta.precioOferta),
    oferta.precioAntes !== undefined && `antes ${textoPrecio(oferta.precioAntes)}`].filter(Boolean).join(", ");
  const anterior = publicada(oferta.id);
  const cambios = anterior ? camposDistintos(anterior, oferta) : [];
  const lista = crear("dl", "datos-previa");
  const poner = (nombre, texto) => { if (texto) lista.append(crear("dt", "", nombre), crear("dd", "", texto)); };

  if (cambios.length > 0) {
    poner("Qué cambia", cambios.map((nombre) => {
      if (nombre === "imagen") return "La foto";
      return `${NOMBRES[nombre] ?? nombre}: ${escribirValor(anterior[nombre], nombre)} → ${escribirValor(oferta[nombre], nombre)}`;
    }).join("\n"));
  }
  poner("Descripción", oferta.descripcion);
  poner("Precio", precios);
  poner("Cuándo vale", `${textoDeDias(oferta)}, ${textoDeRango(oferta.fechaInicio, oferta.fechaFin)}`);
  poner("Con qué se paga", textoDePago(oferta));
  poner("Condiciones", oferta.condiciones);
  poner("Categoría", CATEGORIAS[oferta.categoria]);
  if (oferta.destacada) poner("Destacada", "Sale arriba");

  const fuente = crear("dd");
  const enlace = crear("a", "", "Abrir la página de donde salió");
  enlace.href = oferta.enlaceFuente;
  enlace.target = "_blank";
  enlace.rel = "noopener noreferrer";
  fuente.append(enlace);
  lista.append(crear("dt", "", "Fuente"), fuente);
  return lista;
}

function escribirValor(valor, nombre) {
  if (valor === undefined) return "nada";
  if (nombre.startsWith("precio")) return textoPrecio(valor);
  if (typeof valor === "boolean") return valor ? "sí" : "no";
  return Array.isArray(valor) ? valor.join(", ") : String(valor);
}

function verFoto(direccion) {
  $("vista-foto").hidden = !direccion;
  $("sin-foto").hidden = Boolean(direccion);
  $("quitar-foto").hidden = !direccion;
  if (direccion) $("vista-foto").src = direccion;
  else $("vista-foto").removeAttribute("src");
}

// "Café & Té" -> "cafe-te", y si ya existe le agrega un número
function crearId(negocio, banco, ofertas) {
  const base = sinTildes(`${negocio} ${banco}`).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "oferta";
  let id = base;
  for (let n = 2; ofertas.some((oferta) => oferta.id === id); n++) id = `${base}-${n}`;
  return id;
}

// Lee el formulario. Los campos opcionales vacíos no se guardan
function leerFormulario() {
  const texto = (nombre) => campo(nombre).value.trim();
  const numero = (nombre) => {
    const limpio = texto(nombre).replace("$", "").replace(",", ".");
    return limpio === "" ? undefined : Number(limpio);
  };
  const dias = marcadas("dias");
  const tarjeta = marcadas("tarjeta");
  const todosLosDias = dias.length === 0 || dias.length === 7;
  const datos = {
    negocio: texto("negocio"),
    titulo: texto("titulo"),
    descripcion: texto("descripcion"),
    descuento: texto("descuento") || undefined,
    precioAntes: numero("precioAntes"),
    precioOferta: numero("precioOferta"),
    categoria: texto("categoria"),
    tipo: todosLosDias ? "semanal" : "diaria",
    dias: todosLosDias ? undefined : dias,
    fechaInicio: texto("fechaInicio"),
    fechaFin: texto("fechaFin"),
    zona: texto("zona"),
    condiciones: texto("condiciones"),
    enlaceFuente: texto("enlaceFuente"),
    fechaVerificada: hoyEnElSalvador(),
    banco: texto("banco") || undefined,
    tarjeta: tarjeta.length > 0 ? tarjeta : undefined,
    imagen: texto("imagen") || undefined,
    destacada: campo("destacada").checked,
  };
  // Cambiar la foto o la redacción no es volver a verificar la promoción
  if (estado.abierta) {
    const distintos = camposDistintos(estado.abierta, datos);
    if (!DATOS_DE_LA_PROMO.some((nombre) => distintos.includes(nombre))) datos.fechaVerificada = estado.abierta.fechaVerificada;
  }
  return datos;
}

const NOMBRES = { negocio: "Negocio", titulo: "Título", descripcion: "Descripción", zona: "Zona", condiciones: "Condiciones",
  enlaceFuente: "Enlace donde la viste", fechaInicio: "Empieza", fechaFin: "Termina", descuento: "Descuento", categoria: "Categoría",
  precioAntes: "Precio antes", precioOferta: "Precio en oferta", banco: "Banco", tarjeta: "Con qué se paga", dias: "Días",
  tipo: "Tipo", destacada: "Destacada" };

function mostrarErrores(errores) {
  const lista = errores.map((error) => {
    const faltante = error.match(/^falta el campo "(\w+)"$/)?.[1];
    return faltante ? `Falta: ${NOMBRES[faltante] ?? faltante}` : error.replace(/"(\w+)"/g, (todo, nombre) => NOMBRES[nombre] ?? todo);
  });
  $("error-oferta").textContent = lista.join("\n");
  $("error-oferta").hidden = false;
}

// Mientras guarda no se puede cerrar ni tocar otra vez
function ocupar(si, boton, texto) {
  estado.ocupado = si;
  for (const uno of formulario.querySelectorAll("button")) uno.disabled = si;
  boton.textContent = texto;
}

const idAbierta = () => {
  if (estado.abierta) return estado.abierta.id;
  return crearId(campo("negocio").value, campo("banco").value, [...estado.ofertas, ...estado.cola.pendientes]);
};

function erroresDe(datos, id) {
  const errores = revisarOferta({ ...datos, id });
  if (!datos.descuento && datos.precioOferta === undefined) errores.push("Falta: Descuento o Precio en oferta");
  const otrasDestacadas = estado.ofertas.filter((oferta) => oferta.destacada && oferta.id !== id);
  if (datos.destacada && otrasDestacadas.length >= MAXIMO_DESTACADAS) {
    errores.push(`Ya hay ${MAXIMO_DESTACADAS} destacadas: ${otrasDestacadas.map((oferta) => oferta.negocio).join(", ")}. Quitá una primero.`);
  }
  return errores;
}

// El primer toque muestra la vista previa. El segundo, ya revisada, la publica
formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (estado.ocupado) return;
  $("error-oferta").hidden = true;
  const datos = leerFormulario();
  const id = idAbierta();
  const errores = erroresDe(datos, id);
  if (errores.length > 0) return mostrarErrores(errores);
  if (!estado.enPrevia) return verPrevia();

  const { abierta, esPendiente } = estado;
  const esCambio = Boolean(publicada(id));
  const textoAnterior = $("guardar").textContent;
  ocupar(true, $("guardar"), "Publicando…");
  try {
    if (estado.fotoNueva) {
      const ruta = `img/ofertas/${id}-${Date.now()}.jpg`;
      await guardarArchivo(estado.clave, ruta, estado.fotoNueva, `Agrega foto de ${datos.negocio}`);
      datos.imagen = ruta;
      campo("imagen").value = ruta; // si falla lo que sigue, no se sube dos veces
      estado.fotoNueva = null;
    }
    await guardarCambio((lista) => {
      if (!abierta) return [...lista, { id: crearId(datos.negocio, datos.banco ?? "", [...lista, ...estado.cola.pendientes]), ...datos }];
      if (!esPendiente && !lista.some((oferta) => oferta.id === id)) throw new Error("Esa oferta ya no existe: la quitaron desde otro lado.");
      return ponerEn(lista, [{ id, ...datos }]);
    }, `${esCambio ? "Actualiza" : "Agrega"} oferta de ${datos.negocio}`);
    $("editor").close();
    avisar(`Listo, ${esCambio ? "publicamos los cambios" : "publicamos la oferta"} de ${datos.negocio}. ${SE_VE_PRONTO}`);
  } catch (error) {
    mostrarErrores([`No se publicó. ${error.message}`]);
    ocupar(false, $("guardar"), textoAnterior);
    return;
  }
  if (esPendiente) {
    try {
      await sacarDeLaCola([abierta], { descartar: false });
    } catch (error) {
      avisar(`La oferta de ${datos.negocio} sí se publicó, pero puede seguir en “Revisar”. ${error.message}`);
    }
  }
  ocupar(false, $("guardar"), textoAnterior);
});

// En una pendiente dice "Descartar"; en una publicada, "Eliminar"
$("eliminar").addEventListener("click", async () => {
  const { abierta, esPendiente } = estado;
  if (!abierta) return;
  const pregunta = esPendiente ? `¿Descartar esta propuesta de ${abierta.negocio}? No se publica.` : `¿Eliminar la oferta de ${abierta.negocio}?`;
  if (!confirm(pregunta)) return;
  ocupar(true, $("eliminar"), esPendiente ? "Descartando…" : "Eliminando…");
  try {
    if (!esPendiente) await guardarCambio((lista) => lista.filter((una) => una.id !== abierta.id), `Quita oferta de ${abierta.negocio}`);
    // Se anota para que el agente no la vuelva a proponer. Si ya venció, no hace falta
    if (esPendiente || estadoDeOferta(abierta, hoyEnElSalvador()) !== "vencida") await sacarDeLaCola([abierta], { descartar: true });
    $("editor").close();
    avisar(esPendiente ? `Listo, descartamos la propuesta de ${abierta.negocio}.` : `Listo, eliminamos la oferta de ${abierta.negocio}. ${SE_VE_PRONTO}`);
  } catch (error) {
    mostrarErrores([`No se terminó. ${error.message}`]);
  }
  ocupar(false, $("eliminar"), esPendiente ? "Descartar" : "Eliminar");
});

$("cancelar").addEventListener("click", () => $("editor").close());
$("editor").addEventListener("cancel", (evento) => { if (estado.ocupado) evento.preventDefault(); });

// ---------- Foto ----------

$("archivo").addEventListener("change", async (evento) => {
  const archivo = evento.target.files[0];
  evento.target.value = "";
  if (!archivo) return;
  try {
    estado.fotoNueva = await reducirFoto(archivo);
    campo("imagen").value = "";
    verFoto(URL.createObjectURL(new Blob([estado.fotoNueva], { type: "image/jpeg" })));
    $("error-oferta").hidden = true;
  } catch {
    mostrarErrores(["No se pudo abrir esa foto. Probá con una JPG o PNG."]);
  }
});

// La recorta a 1200x800. Al volverla a dibujar también se borra la ubicación que guardan los celulares
async function reducirFoto(archivo) {
  const imagen = await createImageBitmap(archivo);
  const lienzo = document.createElement("canvas");
  lienzo.width = 1200;
  lienzo.height = 800;
  const escala = Math.max(1200 / imagen.width, 800 / imagen.height);
  const [ancho, alto] = [imagen.width * escala, imagen.height * escala];
  const dibujo = lienzo.getContext("2d");
  dibujo.fillStyle = "#fff"; // por si la foto tiene fondo transparente
  dibujo.fillRect(0, 0, 1200, 800);
  dibujo.drawImage(imagen, (1200 - ancho) / 2, (800 - alto) / 2, ancho, alto);
  const blob = await new Promise((listo) => lienzo.toBlob(listo, "image/jpeg", 0.82));
  return new Uint8Array(await blob.arrayBuffer());
}

campo("imagen").addEventListener("input", () => {
  estado.fotoNueva = null;
  const direccion = campo("imagen").value.trim();
  verFoto(/^(https:\/\/|img\/)/.test(direccion) ? rutaDeFoto(direccion) : "");
});
$("quitar-foto").addEventListener("click", () => {
  estado.fotoNueva = null;
  campo("imagen").value = "";
  verFoto("");
});

$("ver-galeria").addEventListener("click", async () => {
  const abrir = $("galeria").hidden;
  $("galeria").hidden = !abrir;
  $("ver-galeria").setAttribute("aria-expanded", abrir);
  if (!abrir) return;
  try {
    const fotos = await (await fetch("../data/fotos.json")).json();
    // Primero las de la categoría que elegiste
    const categoria = campo("categoria").value;
    fotos.sort((a, b) => (b.categoria === categoria) - (a.categoria === categoria));
    $("galeria").replaceChildren(...fotos.map((foto) => {
      const boton = crear("button");
      boton.type = "button";
      boton.setAttribute("aria-label", `Foto de ${CATEGORIAS[foto.categoria]}`);
      const imagen = crear("img");
      imagen.alt = "";
      imagen.loading = "lazy";
      imagen.src = foto.url.replace("w=1200&h=800", "w=240&h=160");
      boton.append(imagen);
      boton.addEventListener("click", () => {
        estado.fotoNueva = null;
        campo("imagen").value = foto.url;
        verFoto(foto.url);
        $("galeria").hidden = true;
        $("ver-galeria").setAttribute("aria-expanded", "false");
        $("ver-galeria").focus();
      });
      return boton;
    }));
  } catch {
    $("galeria").textContent = "No se pudo abrir la galería. Volvé a intentar.";
  }
});

// ---------- Visitas ----------

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Devuelve el número, 0 si nadie lo ha sumado todavía o null si el contador falló
async function leerContador(clave) {
  for (let intento = 0; intento < 2; intento++) {
    try {
      const respuesta = await fetch(`${CONTADOR}/get/${ESPACIO}/${clave}`, { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (respuesta.status === 404) return 0;
      if (respuesta.ok) return (await respuesta.json()).value;
      if (respuesta.status !== 429) return null;
      await esperar(10500); // el contador acepta 30 consultas cada 10 segundos
    } catch {
      return null;
    }
  }
  return null;
}

const escribir = (n) => (n === null ? "Sin datos" : n.toLocaleString("en-US"));
let lecturaActual = 0;

async function cargarVisitas() {
  const lectura = ++lecturaActual; // si tocás "Actualizar" otra vez, la anterior se descarta
  const hoy = hoyEnElSalvador();
  const fechas = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -i));
  $("estado-ofertas").textContent = "Contando…";
  $("mas-abiertas").replaceChildren();

  const [total, hora, ...porDia] = await Promise.all([
    leerContador(claves.total),
    leerContador(claves.hora(hoy, horaEnElSalvador())),
    ...fechas.map((fecha) => Promise.all([leerContador(claves.personas(fecha)), leerContador(claves.visitas(fecha))])),
  ]);
  if (lectura !== lecturaActual) return;
  $("n-total").textContent = escribir(total);
  $("n-hora").textContent = escribir(hora);
  $("n-personas").textContent = escribir(porDia[0][0]);
  $("n-hoy").textContent = escribir(porDia[0][1]);

  const mayor = Math.max(1, ...porDia.map(([, visitas]) => visitas ?? 0));
  $("por-dia").replaceChildren(...fechas.map((fecha, i) => {
    const [personas, visitas] = porDia[i];
    const fila = crear("tr");
    const nombre = crear("th", "", i === 0 ? "Hoy" : i === 1 ? "Ayer" : fechaCorta(fecha));
    nombre.scope = "row";
    const celda = crear("td", "con-barra");
    const barra = crear("span", "barrita");
    barra.style.width = `${((visitas ?? 0) / mayor) * 100}%`;
    celda.append(crear("span", "", escribir(visitas)), barra);
    fila.append(nombre, crear("td", "", escribir(personas)), celda);
    return fila;
  }));

  // Las ofertas van por grupos, para no pasar del límite del contador
  const ofertas = estado.ofertas.filter((oferta) => estadoDeOferta(oferta, hoy) === "vigente");
  const contadas = [];
  for (let i = 0; i < ofertas.length; i += 12) {
    if (i > 0) await esperar(5500);
    if (lectura !== lecturaActual) return;
    contadas.push(...await Promise.all(ofertas.slice(i, i + 12).map(async (oferta) => [oferta, await leerContador(claves.oferta(oferta.id))])));
    if (lectura !== lecturaActual) return;
    const mejores = contadas.filter(([, veces]) => veces > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
    $("mas-abiertas").replaceChildren(...mejores.map(([oferta, veces]) => {
      const fila = crear("li");
      fila.append(crear("span", "", `${oferta.negocio}: ${oferta.titulo}`), crear("b", "", escribir(veces)));
      return fila;
    }));
    const termino = contadas.length === ofertas.length;
    $("estado-ofertas").textContent = !termino ? `Contando: ${contadas.length} de ${ofertas.length} ofertas…`
      : contadas.every(([, veces]) => veces === null) ? "El contador no responde. Volvé a intentar más tarde."
      : mejores.length === 0 ? "Todavía nadie ha abierto una oferta." : "Cuántas veces abrieron el detalle de cada una.";
  }
}
$("actualizar").addEventListener("click", cargarVisitas);

// ---------- Cambiar de vista ----------

function mostrarVista(nombre) {
  for (const boton of document.querySelectorAll("[data-vista]")) {
    const elegida = boton.dataset.vista === nombre;
    if (elegida) boton.setAttribute("aria-current", "page");
    else boton.removeAttribute("aria-current");
    $(`vista-${boton.dataset.vista}`).hidden = !elegida;
  }
  scrollTo({ top: 0, behavior: "instant" });
  if (nombre === "visitas") cargarVisitas();
}
for (const boton of document.querySelectorAll("[data-vista]")) boton.addEventListener("click", () => mostrarVista(boton.dataset.vista));

// Si ya habías entrado, abre directo
const guardada = sessionStorage.getItem("hoyhay-clave") ?? localStorage.getItem("hoyhay-clave");
if (guardada) {
  entrar(guardada, false).catch((error) => {
    if (error.estado === 401) olvidarClave(); // venció: hay que poner otra
    mostrarErrorDeEntrada(error);
  });
}
