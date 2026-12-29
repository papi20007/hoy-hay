# Hoy Ahorras

Página con las ofertas de restaurantes y tiendas en El Salvador que se pueden usar hoy y esta semana.
Está hecha con HTML, CSS y JavaScript, sin framework ni instalación de paquetes.

> Las 49 ofertas son reales y se comprobaron el 28 de diciembre de 2026 en las páginas de los bancos que las publican. Casi todas vencen a más tardar el 31 de diciembre: hay que agregar nuevas para que la página no quede vacía.
>
> Las 15 ofertas inventadas del principio están en `pruebas/ofertas-de-ejemplo.json`.

## Verla en tu computadora

Necesitás [Node.js](https://nodejs.org) 20.11 o más nuevo. En una terminal, dentro de esta carpeta:

```
npm start
```

Después entrá a <http://localhost:5173>. Para apagarla: `Ctrl + C`.

Si abrís `index.html` con doble clic no va a funcionar, porque el navegador no deja leer `ofertas.json` de esa forma.

## El panel de administrador

Está en <https://hoyahorras.com/admin/>. Ahí revisás lo que encuentra el agente, agregás, editás y quitás ofertas, cambiás sus fotos y ves las visitas.

Nada se publica sin que lo veás antes: primero sale la vista previa y ahí le das **Publicar**, **Editar** o **Descartar**. En tu computadora también podés abrirlo en <http://localhost:5173/admin/>, con `npm start`; guarda en la página real.

Se entra con una clave de GitHub que creás vos, no con usuario y contraseña. GitHub la revisa cada vez que guardás, así que nadie puede cambiar las ofertas sin ella.

1. Entrá a [crear una clave](https://github.com/settings/personal-access-tokens/new) con tu cuenta de GitHub.
2. En **Repository access** elegí **Only select repositories** y marcá solo `hoy-hay`.
3. En **Permissions** agregá **Contents** y ponelo en **Read and write**.
4. Tocá **Generate token**, copiá la clave y pegala en el panel.

La clave se queda en tu navegador: hasta cerrar la pestaña, o hasta que toqués **Salir** si marcaste “Recordarme”. No la guardés en los archivos del proyecto. Si se te pierde, borrala en GitHub y creá otra.

## El agente que actualiza las ofertas

Una tarea programada en la app de Claude revisa una vez al día las páginas oficiales de los bancos y de algunos negocios (Papa John's, China Wok, Siman y Omnisport), y quita las ofertas vencidas o terminadas. Las nuevas y las correcciones no las publica: las deja en `data/pendientes.json` y te salen en **Revisar**, en el panel. Las que descartás o eliminás quedan anotadas ahí mismo para que no las vuelva a proponer.

Guarda con `scripts/publicar-ofertas.js`, que rechaza fuentes no permitidas, fotos que no sean de `data/fotos.json` y cambios demasiado grandes. No toca las ofertas que agregaste de otras fuentes.

## Las visitas

La página suma visitas en [Abacus](https://abacus.jasoncameron.dev), un contador gratuito, sin cookies ni datos personales. Cuenta visitas, personas por día (un dispositivo es una persona) y cuántas veces abren cada oferta.

Son números aproximados: Abacus es público, así que alguien podría sumar visitas falsas, y no se cuenta a quien bloquea contadores. Tampoco se cuentan los dispositivos donde entraste al panel.

## Agregar una oferta a mano

1. Abrí `data/ofertas.json`, copiá una oferta completa y pegala en la lista. Entre una oferta y otra va una coma.
2. Cambiá los datos y borrá la línea `"ejemplo": true` si la oferta es real.
3. Revisá que todo esté bien:

```
npm run validar
```

| Campo | Qué lleva |
| --- | --- |
| `id` | Único, en minúsculas, con números y guiones: `"pupusas-2x1"` |
| `negocio`, `titulo`, `descripcion`, `zona`, `condiciones` | Texto |
| `categoria` | `comida`, `supermercado`, `ropa`, `tecnologia`, `belleza`, `entretenimiento` u `otros` |
| `tipo` | `"semanal"` (vale todos los días entre sus fechas) o `"diaria"` (solo ciertos días) |
| `dias` | Solo para las diarias: `["martes", "jueves"]` |
| `fechaInicio`, `fechaFin` | `AAAA-MM-DD`. Las dos fechas cuentan |
| `fechaVerificada` | Cuándo confirmaste la oferta |
| `enlaceFuente` | Dónde la viste, con `https://` |
| `destacada` | `true` o `false`. Máximo 3 en `true` |
| `precioAntes`, `precioOferta` | Opcionales. Números sin `$`: `4.5` |
| `descuento` | Opcional. Texto corto para lo que no es porcentaje: `"2x1"`, `"Gratis"` |
| `banco` | Opcional. El banco que da la oferta: `"Promerica"`. Sale solo en los filtros |
| `tarjeta` | Opcional, junto con `banco`: `["credito", "debito"]` o `["puntos"]` |
| `imagen` | Opcional. Guardala en `img/` y escribí `"img/pupusas.jpg"`, o usá un enlace `https://`. Las actuales son fotos ilustrativas de [Unsplash](https://unsplash.com/license). No usés logos ni fotos de los negocios sin permiso |
| `zona` especial | `"Todo el país"` aparece en cualquier zona que elijan |
| `ejemplo` | Opcional. `true` la marca como oferta de prueba |

Si no ponés `descuento`, la página calcula el porcentaje con los dos precios.

## Publicarla gratis

**GitHub Pages**

1. Creá un repositorio público en GitHub y subí todos los archivos de esta carpeta.
2. En el repositorio, entrá a **Settings → Pages**.
3. En **Source** elegí **Deploy from a branch**, después la rama `main` y la carpeta `/ (root)`. Guardá.
4. En unos minutos, ahí mismo aparece la dirección de tu página.

Para actualizar las ofertas, cambiá `data/ofertas.json` en el repositorio: la página se publica sola.

## Qué hay en cada archivo

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | La estructura de la página |
| `css/estilos.css` | Colores, tamaños y movimientos |
| `js/fechas.js` | Qué día es hoy en El Salvador y cuándo vale cada oferta |
| `js/ofertas.js` | Secciones, orden, filtros y descuentos |
| `js/revisar.js` | Las reglas para saber si una oferta está bien escrita |
| `js/hoja.js` | El detalle que sube y se arrastra |
| `js/app.js` | Une todo y responde a los toques |
| `js/visitas.js` | Suma las visitas |
| `js/config.js` | El repositorio y el contador que se usan |
| `data/pendientes.json` | Lo que espera tu visto bueno y lo que ya descartaste |
| `admin/index.html`, `js/admin.js`, `css/admin.css` | El panel de administrador |
| `js/github.js` | Lee y guarda las ofertas en GitHub |
| `data/fotos.json` | Las fotos de la galería del panel |
| `scripts/` | El servidor local y el validador |
| `pruebas/` | Pruebas de fechas, filtros y del validador. Se corren con `npm test` |
