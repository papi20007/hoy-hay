// La hoja del detalle: sube, se arrastra con el dedo y se cierra.
// Se mueve con un "resorte". El recorrido se calcula completo antes de empezar y lo
// anima el navegador por su cuenta: así no se traba aunque el teléfono esté ocupado.
// Se puede agarrar a medio camino: sigue desde donde está y con la velocidad que lleva.

const menosMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
const esCelular = matchMedia("(max-width: 759px)");
const CUADRO = 1000 / 60; // milisegundos entre un punto del recorrido y el siguiente

export function crearHoja({ dialogo, hoja, velo, tapa, alCerrar }) {
  let apertura = 0;  // 0 = cerrada, 1 = abierta
  let velocidad = 0; // cuánto cambia la apertura por segundo
  let meta = 0;      // hacia dónde va
  let viaje = null;  // el movimiento en curso: su recorrido y sus animaciones
  let agarre = null; // datos del arrastre, mientras hay un dedo encima

  const limitar = (valor) => Math.min(1, Math.max(0, valor));

  function estiloDeHoja(valor) {
    if (menosMovimiento.matches) return { transform: "none", opacity: limitar(valor) };
    if (esCelular.matches) return { transform: `translateY(${(1 - valor) * 100}%)`, opacity: 1 };
    return { transform: `translateY(${(1 - valor) * 36}px) scale(${0.94 + 0.06 * valor})`, opacity: limitar(valor) };
  }

  function dibujar() {
    Object.assign(hoja.style, estiloDeHoja(apertura));
    velo.style.opacity = limitar(apertura);
  }

  // Detiene el movimiento justo donde va
  function detener() {
    if (!viaje) return;
    const { recorrido, animaciones } = viaje;
    const punto = recorrido[Math.min(recorrido.length - 1, Math.round((animaciones[0].currentTime ?? 0) / CUADRO))];
    viaje = null;
    apertura = punto.apertura;
    velocidad = punto.velocidad;
    dibujar();
    for (const animacion of animaciones) animacion.cancel();
  }

  function terminar() {
    detener();
    apertura = meta;
    velocidad = 0;
    dibujar();
    if (meta === 0 && dialogo.open) dialogo.close();
  }

  // "respuesta" es qué tan rápido reacciona el resorte, en segundos
  function calcularRecorrido(respuesta) {
    const rigidez = (2 * Math.PI) / respuesta;
    const dt = CUADRO / 1000 / 4;
    const recorrido = [{ apertura, velocidad }];
    let a = apertura;
    let v = velocidad;
    while (recorrido.length < 120 && (Math.abs(a - meta) > 0.001 || Math.abs(v) > 0.02)) {
      for (let i = 0; i < 4; i++) {
        v += (-rigidez * rigidez * (a - meta) - 2 * rigidez * v) * dt;
        a += v * dt;
      }
      recorrido.push({ apertura: a, velocidad: v });
    }
    recorrido.push({ apertura: meta, velocidad: 0 });
    return recorrido;
  }

  function moverA(nuevaMeta, respuesta) {
    detener();
    meta = nuevaMeta;
    const recorrido = calcularRecorrido(respuesta);
    const tiempo = { duration: (recorrido.length - 1) * CUADRO, fill: "forwards" };
    const animaciones = [
      hoja.animate(recorrido.map((punto) => estiloDeHoja(punto.apertura)), tiempo),
      velo.animate(recorrido.map((punto) => ({ opacity: limitar(punto.apertura) })), tiempo),
    ];
    viaje = { recorrido, animaciones };
    animaciones[0].onfinish = () => { if (viaje?.animaciones === animaciones) terminar(); };
  }

  function abrir({ sinAnimar = false } = {}) {
    if (!dialogo.open) {
      // Al quitar la barra de scroll queda un hueco del mismo ancho, para que la página no brinque
      document.documentElement.style.setProperty("--hueco", `${innerWidth - document.body.offsetWidth}px`);
      document.activeElement?.blur(); // baja el teclado, y no vuelve a salir al cerrar
      dialogo.showModal();
      // Con el dedo, el foco va a la ventana y no a la X, para que no aparezca su aro azul
      if (!sinAnimar) dialogo.focus({ preventScroll: true });
      document.documentElement.classList.add("detalle-abierto"); // la página de atrás no se mueve
    }
    if (sinAnimar) {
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
    detener();
    apertura = velocidad = meta = 0;
    agarre = null;
    document.documentElement.classList.remove("detalle-abierto");
    alCerrar();
  });
  velo.addEventListener("click", cerrar);

  // ---------- Arrastrar (solo en celular) ----------

  tapa.addEventListener("pointerdown", (evento) => {
    if (!esCelular.matches || agarre) return;
    detener(); // se puede agarrar aunque venga en movimiento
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
  addEventListener("resize", () => { if (dialogo.open && !viaje) dibujar(); });

  return { abrir, cerrar };
}
