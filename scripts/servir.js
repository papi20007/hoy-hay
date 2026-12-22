// Servidor pequeño para ver la página en tu computadora.
// Uso: npm start   (y abrís http://localhost:5173)

import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const PUERTO = Number(process.env.PORT) || 5173;
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const servidor = http.createServer((pedido, respuesta) => {
  let ruta;
  try {
    ruta = decodeURIComponent(pedido.url.split("?")[0]);
  } catch {
    respuesta.writeHead(400).end("Dirección inválida");
    return;
  }
  if (ruta.endsWith("/")) ruta += "index.html";

  // No dejar que se pidan archivos fuera de la carpeta del proyecto
  const archivo = path.join(RAIZ, ruta);
  if (!archivo.startsWith(RAIZ + path.sep)) {
    respuesta.writeHead(403).end("No permitido");
    return;
  }

  fs.readFile(archivo, (error, contenido) => {
    if (error) {
      respuesta.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado");
      return;
    }
    const tipo = TIPOS[path.extname(archivo)] || "application/octet-stream";
    respuesta.writeHead(200, { "Content-Type": tipo, "Cache-Control": "no-store" }).end(contenido);
  });
});

servidor.on("error", (error) => {
  if (error.code === "EADDRINUSE") console.error(`El puerto ${PUERTO} ya está en uso. Tal vez la página ya está abierta en http://localhost:${PUERTO}`);
  else console.error(error.message);
  process.exit(1);
});

// Solo escucha en tu computadora, no en la red
servidor.listen(PUERTO, "127.0.0.1", () => {
  console.log(`Listo: abrí http://localhost:${PUERTO}`);
});
