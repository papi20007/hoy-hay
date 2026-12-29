// El descuento en grande. Lo usan la página y la vista previa del panel.

import { textoDescuento } from "./ofertas.js";

// Los porcentajes llevan "% menos" al lado del número
export function crearCifra(oferta) {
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
