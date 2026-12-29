// El panel: entrar con la clave, agregar, editar y quitar ofertas, y ver las visitas.

import { CONTADOR, ESPACIO } from "./config.js";
import { DIAS, estadoDeOferta, etiquetaVigencia, fechaCorta, hoyEnElSalvador, sinTildes, sumarDias, textoDeDias } from "./fechas.js";
import { ErrorDeGitHub, guardarArchivo, leerArchivo, revisarClave } from "./github.js";
import { bancoDe, CATEGORIAS, MAXIMO_DESTACADAS, SIN_BANCO, TARJETAS, textoDescuento } from "./ofertas.js";
import { revisarLista, revisarOferta } from "./revisar.js";
import { claves, horaEnElSalvador } from "./visitas.js";

// La clave solo se puede escribir en una conexión segura (o en tu computadora)
if (!window.isSecureContext) {
  location.replace(location.href.replace("http:", "https:"));
  throw new Error("El panel solo funciona con https");
}

const $ = (id) => document.getElementById(id);
const ARCHIVO = "data/ofertas.json";
const ESTADOS = { todas: "Todas", vigente: "Vigentes", futura: "Por empezar", vencida: "Vencidas" };

const estado = {
  clave: "",
  ofertas: [],
  filtro: "todas",
  editando: null, // id de la oferta abierta, o null si es nueva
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
  mostrarVista("ofertas");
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
  const { texto } = await leerArchivo(estado.clave, ARCHIVO);
  estado.ofertas = JSON.parse(texto);
  pintarLista();
}

// Todos los cambios pasan por aquí. Primero lee lo último que hay en GitHub y le aplica
// solo este cambio: así no se borra algo que hayás guardado desde otro dispositivo.
async function guardarCambio(cambiar, mensaje) {
  for (let intento = 1; ; intento++) {
    const { texto, version } = await leerArchivo(estado.clave, ARCHIVO);
    const nuevas = cambiar(JSON.parse(texto));
    const errores = revisarLista(nuevas);
    if (errores.length > 0) throw new Error(errores.join("\n"));
    try {
      await guardarArchivo(estado.clave, ARCHIVO, new TextEncoder().encode(`${JSON.stringify(nuevas, null, 2)}\n`), mensaje, version);
      estado.ofertas = nuevas;
      pintarLista();
      return;
    } catch (error) {
      if (error.estado !== 409 || intento === 3) throw error;
    }
  }
}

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
  $("lista").replaceChildren(...visibles.map((oferta) => {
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
    const cuando = situacion(oferta) === "futura" ? `Empieza el ${fechaCorta(oferta.fechaInicio)}` : etiquetaVigencia(oferta, hoy);
    textos.append(
      crear("strong", "", oferta.negocio),
      crear("small", "", oferta.titulo),
      crear("small", "", [cuando, textoDeDias(oferta), oferta.destacada && "Destacada"].filter(Boolean).join(" · ")),
    );
    boton.append(foto, textos, crear("span", "monto", textoDescuento(oferta)));
    const fila = crear("li");
    fila.append(boton);
    return fila;
  }));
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
  if (boton) abrirEditor(estado.ofertas.find((oferta) => oferta.id === boton.dataset.id));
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

function abrirEditor(oferta) {
  formulario.reset();
  estado.editando = oferta?.id ?? null;
  estado.fotoNueva = null;
  $("titulo-editor").textContent = oferta ? "Editar oferta" : "Agregar oferta";
  $("guardar").textContent = oferta ? "Guardar cambios" : "Publicar";
  $("eliminar").hidden = !oferta;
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
  $("editor").showModal();
  $("editor").querySelector(".campos").scrollTop = 0;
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
  return {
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
}

const NOMBRES = { negocio: "Negocio", titulo: "Título", descripcion: "Descripción", zona: "Zona", condiciones: "Condiciones",
  enlaceFuente: "Enlace donde la viste", fechaInicio: "Empieza", fechaFin: "Termina" };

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

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (estado.ocupado) return;
  $("error-oferta").hidden = true;
  const datos = leerFormulario();
  const esNueva = estado.editando === null;
  const id = estado.editando ?? crearId(datos.negocio, datos.banco ?? "", estado.ofertas);

  const errores = revisarOferta({ ...datos, id });
  if (!datos.descuento && datos.precioOferta === undefined) errores.push("Falta: Descuento o Precio en oferta");
  const otrasDestacadas = estado.ofertas.filter((oferta) => oferta.destacada && oferta.id !== id);
  if (datos.destacada && otrasDestacadas.length >= MAXIMO_DESTACADAS) {
    errores.push(`Ya hay ${MAXIMO_DESTACADAS} destacadas: ${otrasDestacadas.map((oferta) => oferta.negocio).join(", ")}. Quitá una primero.`);
  }
  if (errores.length > 0) return mostrarErrores(errores);

  const textoAnterior = $("guardar").textContent;
  ocupar(true, $("guardar"), "Guardando…");
  try {
    if (estado.fotoNueva) {
      const ruta = `img/ofertas/${id}-${Date.now()}.jpg`;
      await guardarArchivo(estado.clave, ruta, estado.fotoNueva, `Agrega foto de ${datos.negocio}`);
      datos.imagen = ruta;
      campo("imagen").value = ruta; // si falla lo que sigue, no se sube dos veces
      estado.fotoNueva = null;
    }
    await guardarCambio((lista) => {
      if (esNueva) return [...lista, { id: crearId(datos.negocio, datos.banco ?? "", lista), ...datos }];
      if (!lista.some((oferta) => oferta.id === id)) throw new Error("Esa oferta ya no existe: la quitaron desde otro lado.");
      return lista.map((oferta) => (oferta.id === id ? { id, ...datos } : oferta));
    }, `${esNueva ? "Agrega" : "Actualiza"} oferta de ${datos.negocio}`);
    $("editor").close();
    avisar(`${esNueva ? "Listo, quedó guardada la oferta" : "Listo, guardamos los cambios"} de ${datos.negocio}. ${SE_VE_PRONTO}`);
  } catch (error) {
    mostrarErrores([`No se guardó. ${error.message}`]);
  }
  ocupar(false, $("guardar"), textoAnterior);
});

$("eliminar").addEventListener("click", async () => {
  const oferta = estado.ofertas.find((una) => una.id === estado.editando);
  if (!oferta || !confirm(`¿Eliminar la oferta de ${oferta.negocio}?`)) return;
  ocupar(true, $("eliminar"), "Eliminando…");
  try {
    await guardarCambio((lista) => lista.filter((una) => una.id !== oferta.id), `Quita oferta de ${oferta.negocio}`);
    $("editor").close();
    avisar(`Listo, eliminamos la oferta de ${oferta.negocio}. ${SE_VE_PRONTO}`);
  } catch (error) {
    mostrarErrores([`No se eliminó. ${error.message}`]);
  }
  ocupar(false, $("eliminar"), "Eliminar");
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
