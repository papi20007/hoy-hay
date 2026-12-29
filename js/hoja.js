// La hoja del detalle: sube, se arrastra con el dedo y se cierra.
// Se mueve con un "resorte" en vez de una animación de tiempo fijo. Por eso se puede
// agarrar a medio camino: siempre sigue desde donde está y con la velocidad que lleva.

const menosMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
const esCelular = matchMedia("(max-width: 759px)");

export function crearHoja({ dialogo, hoja, velo, tapa, alCerrar }) {
  let apertura = 0;  // 0 = cerrada, 1 = abierta
  let velocidad = 0; // cuánto cambia la apertura por segundo
  let meta = 0;      // hacia dónde va
  let cuadro = 0;    // el próximo cuadro de animación pedido
  let agarre = null; // datos del arrastre, mientras hay un dedo encima

  function dibujar() {
    const visible = Math.min(1, Math.max(0, apertura));
    velo.style.opacity = visible;

    if (menosMovimiento.matches) {
      hoja.style.transform = "none";
      hoja.style.opacity = visible;
    } else if (esCelular.matches) {
      hoja.style.transform = `translateY(${(1 - apertura) * hoja.offsetHeight}px)`;
      hoja.style.opacity = 1;
    } else {
      hoja.style.transform = `translateY(${(1 - apertura) * 36}px) scale(${0.94 + 0.06 * apertura})`;
      hoja.style.opacity = visible;
    }
  }

  function terminar() {
    apertura = meta;
    velocidad = 0;
    dibujar();
    if (meta === 0 && dialogo.open) dialogo.close();
  }

  // "respuesta" es qué tan rápido reacciona el resorte, en segundos
  function moverA(nuevaMeta, respuesta) {
    cancelAnimationFrame(cuadro);
    meta = nuevaMeta;
    const rigidez = (2 * Math.PI) / respuesta;
    let antes = performance.now();

    function paso(ahora) {
      let tiempo = Math.min(0.064, (ahora - antes) / 1000);
      antes = ahora;
      // Se calcula en pasitos de 4 ms para que se mueva igual en cualquier pantalla
      for (; tiempo > 0; tiempo -= 0.004) {
        const dt = Math.min(tiempo, 0.004);
        const fuerza = -rigidez * rigidez * (apertura - meta) - 2 * rigidez * velocidad;
        velocidad += fuerza * dt;
        apertura += velocidad * dt;
      }
      if (Math.abs(apertura - meta) < 0.001 && Math.abs(velocidad) < 0.02) return terminar();
      dibujar();
      cuadro = requestAnimationFrame(paso);
    }
    cuadro = requestAnimationFrame(paso);
  }

  function abrir({ sinAnimar = false } = {}) {
    if (!dialogo.open) {
      // Al quitar la barra de scroll queda un hueco del mismo ancho, para que la página no brinque
      document.documentElement.style.setProperty("--hueco", `${innerWidth - document.body.offsetWidth}px`);
      dialogo.showModal();
      document.documentElement.classList.add("detalle-abierto"); // la página de atrás no se mueve
    }
    if (sinAnimar) {
      cancelAnimationFrame(cuadro);
      meta = 1;
      terminar();
    } else {
      dibujar();
      moverA(1, 0.38);
    }
  }

  function cerrar({ sinAnimar = false } = {}) {
    if (!dialogo.open || (meta === 0 && !sinAnimar)) return; // ya se está cerrando
    if (sinAnimar) {
      cancelAnimationFrame(cuadro);
      meta = 0;
      terminar();
    } else {
      moverA(0, 0.3);
    }
  }

  dialogo.addEventListener("cancel", (evento) => { // tecla Escape
    evento.preventDefault();
    cerrar({ sinAnimar: true }); // con el teclado todo es inmediato
  });
  dialogo.addEventListener("close", () => {
    cancelAnimationFrame(cuadro);
    apertura = velocidad = meta = 0;
    agarre = null;
    document.documentElement.classList.remove("detalle-abierto");
    alCerrar();
  });
  velo.addEventListener("click", cerrar);

  // ---------- Arrastrar (solo en celular) ----------

  tapa.addEventListener("pointerdown", (evento) => {
    if (!esCelular.matches || agarre) return;
    cancelAnimationFrame(cuadro); // se puede agarrar aunque venga en movimiento
    tapa.setPointerCapture(evento.pointerId);
    agarre = {
      dedo: evento.pointerId,
      inicio: evento.clientY,
      aperturaInicial: apertura,
      historial: [{ y: evento.clientY, t: evento.timeStamp }],
    };
  });

  tapa.addEventListener("pointermove", (evento) => {
    if (evento.pointerId !== agarre?.dedo) return;
    apertura = agarre.aperturaInicial - (evento.clientY - agarre.inicio) / hoja.offsetHeight;
    if (apertura > 1) apertura = 1 + (apertura - 1) * 0.18; // hacia arriba pone resistencia
    agarre.historial = [...agarre.historial, { y: evento.clientY, t: evento.timeStamp }].slice(-5);
    dibujar();
  });

  function soltar(evento) {
    if (evento.pointerId !== agarre?.dedo) return;
    const primero = agarre.historial[0];
    const ultimo = agarre.historial.at(-1);
    agarre = null;

    // Con qué velocidad iba el dedo, en alturas de hoja por segundo
    const dedoQuieto = evento.timeStamp - ultimo.t > 80;
    const pixelesPorSegundo = dedoQuieto ? 0 : ((ultimo.y - primero.y) / Math.max(1, ultimo.t - primero.t)) * 1000;
    velocidad = -pixelesPorSegundo / hoja.offsetHeight;

    // Se cierra según dónde caería con ese impulso, no solo por dónde la soltaste
    const dondeCaeria = apertura + velocidad * 0.2;
    moverA(dondeCaeria < 0.6 ? 0 : 1, 0.36);
  }
  tapa.addEventListener("pointerup", soltar);
  tapa.addEventListener("pointercancel", soltar);

  // Si gira el celular o cambia el tamaño de la ventana, se vuelve a acomodar
  addEventListener("resize", () => { if (dialogo.open) dibujar(); });

  return { abrir, cerrar };
}
