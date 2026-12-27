![BugGPS · Record the bug. Verify the fix. · 录下问题，按原预期复核修复。](../media/buggps-hero.webp)

[![GitHub release](https://img.shields.io/github/v/release/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=24bfa5)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/latest) [![npm version](https://img.shields.io/npm/v/dsh-bug-gps?logo=npm&color=24bfa5)](https://www.npmjs.com/package/dsh-bug-gps) [![CI](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml) [![CLI Node 20 or newer](https://img.shields.io/badge/CLI_Node-%E2%89%A520-43853d?logo=node.js)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/installation.md) [![DSH host matrix](https://img.shields.io/badge/DSH-2_tested_hosts-0d9488)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/host-compatibility.md) [![MIT license](https://img.shields.io/github/license/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=3b82f6)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/LICENSE)

[安装 / Install](../installation.md) · [演示 / Demo](../media/buggps-demo.gif) · [Informe de ejemplo](../media/verification.en.html)

# BugGPS · dsh-bug-gps

[简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md)

**Registra el problema. Verifica la corrección con la expectativa original.**

BugGPS funciona en la línea de comandos y en DeepSeek Harness. Graba el problema en el navegador, indica el resultado esperado y comprueba la corrección con una copia independiente del código original.

## Probar el ejemplo incluido

Empieza en una carpeta vacía con Node.js 20 o posterior, Git y Edge o Chrome instalados. La CLI funciona sin DSH.

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps demo cart --run --lang en
npx --no-install buggps status --repo cart --id coupon --require-verified
```

El carrito muestra 17 dólares en vez de 18. El script aplica una corrección predefinida en un repositorio Git nuevo y vuelve a ejecutar el código original. Abre `cart/.buggps/reports/coupon.html` sin conexión. Si `cart` ya existe, elige otro nombre.

[Informe de ejemplo (HTML)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/raw/refs/heads/main/docs/media/verification.en.html) · [PNG](../media/verification.en.png) · [MP4](../media/buggps-demo.mp4) · [JSON](../media/demo-run.json)

![BugGPS](../media/buggps-demo.gif)

La demostración controla mediante un script el ejemplo incluido con un fallo intencional y aplica cambios preparados. Las páginas y las salidas son reales, pero los fotogramas se han editado: la duración del vídeo no es el tiempo de ejecución. Las tarjetas de resultado, el cursor y los subtítulos son elementos de presentación.

`inspect` revisa los datos sin iniciar la aplicación. `report` muestra ejecuciones guardadas. `status --require-verified` también comprueba el código actual y devuelve un código de error si faltan pruebas.

```sh
npx --no-install buggps doctor --standalone --repo cart
npx --no-install buggps inspect --repo cart --case cart/coupon.json
npx --no-install buggps report --repo cart --id coupon --out report.html --lang en
```

**2.1** · Selecciona el elemento con Intro o Espacio y deshaz hasta diez ediciones de expectativas. Filtra los casos pendientes en la terminal o el informe. Se mantiene el evaluador de la versión 2.0.

`npx --no-install buggps status --repo cart --attention --lang en`

**1.x → 2.1.0** · `buggps.oracle/v12`

Conserva los casos anteriores. Reproduce el fallo en el código original y guarda el caso con otro identificador. Tras actualizar, vuelve a grabar los registros antiguos. El bloqueo comprueba el texto, los valores y la visibilidad capturados. Las acciones en marcos u otras pestañas dejan la grabación incompleta.

## Cargar el plugin en DSH

Las pruebas en Windows usaron dos entornos DSH reales sin interfaz gráfica y respuestas de modelo predefinidas. [DSH 0.2.1-rc.5 / 0.3.0-rc.4](../host-compatibility.md) · [2.1.0](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) · [CLI / DSH](../installation.md)

Para cargar con `dsh plugin`, también necesitas **pnpm ≥10** en PATH.

```sh
dsh plugin --profile PROFILE add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile PROFILE --dump-config
```

Sustituye `PROFILE` por el perfil que realmente utiliza tu instancia y la ruta por la ubicación absoluta del archivo descargado. Reinicia esa instancia y llama a `buggps_status` en el proyecto. Una entrada de configuración no demuestra que las herramientas se hayan cargado.

La aplicación de escritorio y la CLI pueden usar perfiles distintos. Instalar en `web` no confirma la instalación en el escritorio. Comprueba la versión DSH incluida y el perfil real antes de usar su gestor de plugins. El flujo de la CLI oficial rc.5 se ha ejecutado; la ruta de instalación de escritorio aún no ha completado su aceptación independiente.

![BugGPS 流程示意 / Workflow illustration: Record → Lock → Fix → Replay → Original-code control.](../media/buggps-workflow.webp)

## Flujo de trabajo

1. **Registrar:** guardar las acciones, la configuración del navegador y las expectativas explícitas. Los puntos de control conservan estados intermedios; los pasos clave se mantienen al acortar.
2. **Bloquear:** iniciar la aplicación con el comando `serve` guardado y reproducir el mismo fallo tres veces por defecto.
3. **Corregir:** DSH modifica el código de la aplicación con tu configuración existente.
4. **Verificar:** repetir tres veces por defecto la grabación completa con las condiciones originales. Una versión base independiente también debe reproducir el fallo bloqueado para obtener `VERIFIED`.

## Interpretar el resultado

| Resultado | Significado |
|---|---|
| `VERIFIED` | Las comprobaciones pasan y una nueva ejecución de la versión base reproduce el fallo original. |
| `PASSED_UNBOUND` | Las comprobaciones pasan en un servidor externo cuyo código no puede vincularse al parche. |
| `NEEDS_REVIEW` | Requiere revisión: desencadenante desactivado, solo comprobaciones de ausencia, cambio de localizador o evaluador, o fallo del control base. |
| `STILL_FAILING / DIFFERENT_FAILURE` | Persiste el fallo original o falla otro síntoma o punto de control. |
| `TEST_INVALID / ENV_BLOCKED` | Definición de prueba inutilizable o entorno bloqueado; no es una reproducción válida. |
| `FLAKY / STALE / CASE_TAMPERED` | Resultados inconsistentes, código cambiado durante la verificación o evidencias fijadas modificadas. |
| `NO_CODE_CHANGE` | Código sin cambios desde el bloqueo. Continuar la corrección solicitada; si solo se pidió verificar, informar que no hubo cambios. |
| `BUDGET_EXHAUSTED / ABORTED` | Presupuesto agotado o tarea cancelada; la evidencia está incompleta. |

`buggps_status` muestra la ejecución válida que terminó más recientemente. Un resultado histórico solo sigue siendo aplicable si coinciden el código, el caso, los datos bloqueados y el evaluador; `not_current_reasons` explica las diferencias. `NO_CODE_CHANGE` conserva el significado de código sin cambios y no confirma una corrección.

Las vistas previas se limitan a 12.000 caracteres y muestran primero el resultado, las referencias y la siguiente acción. Si aparece `output_preview: abbreviated`, lee el borrador, caso, registro o parche referenciado. Los resultados estructurados completos y las comprobaciones no cambian. No reconstruyas pruebas ni apliques parches a partir del texto abreviado.

## Alcance y límites

- El resultado cubre el escenario registrado; no demuestra que la aplicación esté libre de otros fallos.
- El estado del frontend debe poder reiniciarse. Una repetición de calentamiento precede a los intentos contados; las operaciones que modifican datos del servidor quedan fuera del alcance aceptado.
- Las condiciones finales se muestrean durante 1.000 ms por defecto, con un intervalo objetivo de 50 ms. No se cubren los huecos ni los cambios posteriores.
- El acortamiento devuelve una ruta más corta confirmada dentro de un presupuesto. La grabación completa sigue siendo la referencia; no se garantiza un mínimo global ni causalidad.
- Las instantáneas siguen Git y excluyen dependencias y configuración ignoradas. Las dependencias compartidas y entradas del entorno del control base se registran aparte. Un worktree no es un entorno aislado de seguridad.
- Los datos reconocidos como sensibles se guardan como referencias al entorno. La detección es imperfecta; revisa los artefactos antes de compartirlos.
- Se comprueba la coherencia de definiciones y registros. La protección del shell es limitada; los hashes no son una prueba imposible de falsificar.

[Configuración, todos los resultados y límites detallados](../../README.md)

## Evidencias y comentarios

Las pruebas, la instalación del paquete y los doce casos históricos fijos tienen registros separados. Los casos contribuyeron a mejorar la implementación: son una regresión ampliada, no una evaluación a ciegas. Los fallos permanecen en el denominador.

[Guía de casos](../../bench/RECORDING-GUIDE.md) · [Registros de ejecución](../../bench/results) · [Regresiones del navegador](../../test/counterexamples.test.js) · [Informar de un problema](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/new)

Incluye la versión DSH, el sistema operativo, el comportamiento esperado, el veredicto exacto y una reproducción segura. Elimina credenciales y datos privados.

Si BugGPS te ayudó a verificar una corrección, una Star ayuda a que otros lo descubran.

[Compatibilidad del entorno y comprobación del paquete](../host-compatibility.md)

MIT · [LICENSE](../../LICENSE)


[Reproducir la verificación de la corrección de ChartDB](../../bench/repairs/chartdb-dbml-index/README.md) · [DSH rc.5](../../bench/results/account-project-chartdb-dbml-index-2026-11-03.json) · [Caso ChartDB: AGPLv3](../../bench/repairs/chartdb-dbml-index/LICENSE)
