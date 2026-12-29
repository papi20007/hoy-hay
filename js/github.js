// Lee y guarda archivos del repositorio con la API de GitHub.
// GitHub revisa la clave en cada pedido: sin una clave válida no se puede cambiar nada.

import { RAMA, REPOSITORIO } from "./config.js";

const API = `https://api.github.com/repos/${REPOSITORIO}`;

export class ErrorDeGitHub extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

const EXPLICACIONES = {
  401: "GitHub no reconoce esa clave. Revisá que esté completa y que no haya vencido.",
  403: "Tu clave no tiene permiso para guardar. Tiene que llevar Contents en “Read and write”.",
  404: "Tu clave no puede abrir el repositorio hoy-hay. Revisá que lo hayás marcado al crearla.",
  409: "Alguien guardó otro cambio al mismo tiempo. Volvé a intentar.",
  422: "GitHub no aceptó el cambio. Volvé a intentar.",
};

async function pedir(clave, ruta, opciones = {}) {
  let respuesta;
  try {
    respuesta = await fetch(API + ruta, {
      ...opciones,
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${clave}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    throw new ErrorDeGitHub(0, "No se pudo hablar con GitHub. Revisá tu conexión.");
  }
  if (!respuesta.ok) {
    const sinCupo = respuesta.status === 403 && respuesta.headers.get("x-ratelimit-remaining") === "0";
    throw new ErrorDeGitHub(respuesta.status, sinCupo
      ? "GitHub pide esperar un rato antes de seguir."
      : EXPLICACIONES[respuesta.status] ?? `GitHub respondió con un error (${respuesta.status}). Volvé a intentar.`);
  }
  return respuesta.json();
}

// GitHub manda y recibe los archivos en base64
export function aBase64(bytes) {
  let texto = "";
  for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(texto);
}
export function deBase64(texto) {
  return Uint8Array.from(atob(texto.replace(/\s/g, "")), (letra) => letra.charCodeAt(0));
}

// Revisa que la clave abra el repositorio y que su dueño pueda guardar
export async function revisarClave(clave) {
  const repositorio = await pedir(clave, "");
  if (!repositorio.permissions?.push) throw new ErrorDeGitHub(403, EXPLICACIONES[403]);
}

export async function leerArchivo(clave, ruta) {
  const archivo = await pedir(clave, `/contents/${ruta}?ref=${RAMA}`);
  return { texto: new TextDecoder().decode(deBase64(archivo.content)), version: archivo.sha };
}

// "version" evita pisar un cambio que no viste: si el archivo cambió, GitHub responde 409
export function guardarArchivo(clave, ruta, bytes, mensaje, version) {
  return pedir(clave, `/contents/${ruta}`, {
    method: "PUT",
    body: JSON.stringify({ message: mensaje, content: aBase64(bytes), branch: RAMA, sha: version }),
  });
}
