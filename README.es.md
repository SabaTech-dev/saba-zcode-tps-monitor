# saba-zcode-tps-monitor

[English](README.md) · [Español](README.es.md)

Un plugin de [ZCode Desktop](https://zcode.z.ai) que muestra **tokens por segundo, TTFT y estadísticas de uso** desde la base de datos local que escribe el propio ZCode — en solo lectura y sin llamadas extra al modelo.

```text
⚡ 105.7 tok/s · TTFT 51.1 s · 6,508 out tok · cache 97.3% · session avg 98.3 tok/s · 12 reqs
```

> Este plugin se construyó tras revisar los plugins de comunidad existentes
> ([zcode-tps-monitor](https://github.com/shy3130/zcode-tps-monitor),
> [stats-composer](https://github.com/ViX3L/vix3l-zcode-tools),
> [zcode-tps](https://github.com/KDB-Wind/zcode-tps)) y el
> [tutorial oficial de desarrollo de plugins](https://github.com/zai-org/zcode-plugins/blob/main/docs/PLUGIN_DEVELOPMENT.md).
> Si prefieres una barra nativa bajo el composer con estimación en streaming,
> prueba `zcode-tps-monitor`; este plugin lo complementa con una línea de
> estadísticas por hook y un comando de informe bajo demanda.

## Qué hace (v0.1.0)

| Componente | Tipo | Qué aporta |
|---|---|---|
| `turn-stats.mjs` | Hook (`UserPromptSubmit`) | Inyecta el `tok/s`, TTFT, tokens de salida y tasa de caché de la última petición completada, junto a la media de sesión, como contexto adicional; el modelo añade la línea tal cual al final de su respuesta. |
| `/stats` | Comando | Informe bajo demanda en markdown: tabla por petición (hora, modelo, TTFT, duración, tok/s, tokens) + medias y totales. Flags: `--limit N`, `--today`, `--all`, `--session <id>`, `--turns`. |

## Requisitos

- ZCode Desktop con soporte de plugins (desarrollado contra 4.2.0).
- `node` en el `PATH`, **22.13+ (22.x) o 24+** — el hook usa el `node:sqlite` integrado.

## Instalación

Añade el repositorio como marketplace de plugins y después instala el plugin (scope de usuario):

```text
/plugin marketplace add SabaTech-dev/saba-zcode-tps-monitor
/plugin install saba-zcode-tps-monitor@saba-zcode-tps-marketplace
```

O bien: **Ajustes → Gestión de plugins → Descubrir/Nuevo**, añade este repositorio, instala y activa. Reinicia ZCode después y abre una sesión nueva.

Desde un checkout local, añade el directorio en lugar del repositorio:

```text
/plugin marketplace add <ruta-a-este-repo>
```

## Fuente de datos y cálculo

Todo lee `~/.zcode/cli/db/db.sqlite` **en solo lectura** (sustituible con la variable de entorno `SABA_TPS_DB`). Solo hay filas de peticiones ya **completadas** (`model_usage.status = completed/cancelled/error`), por lo que:

- **tok/s** = tokens de salida ÷ segundos de generación neta (primer token de salida → fin). Las peticiones con llamadas a herramientas entre segmentos engordan el tiempo de pared del turno; las medias usan la generación neta por petición, no el tiempo de pared.
- **TTFT** = tiempo hasta el primer token de salida de la petición.
- **cache %** = `cache_read_input_tokens ÷ input_tokens` sobre la ventana (el input incluye los tokens cacheados).
- El primer turno de una sesión aún no muestra línea — no hay nada completado que reportar. Desde el segundo mensaje, la línea cubre el turno anterior.

## Limitaciones / hoja de ruta

- La línea se inyecta como contexto; el modelo puede omitirla ocasionalmente (mismo compromiso que los demás plugins basados en hooks).
- Sin barra bajo el composer por ahora — requiere la API no documentada `slots.composer.status` + `extension` (ver [zcode-tps-monitor](https://github.com/shy3130/zcode-tps-monitor) como referencia funcional).
- Sin estimaciones en streaming: la base de datos solo recibe la fila cuando la petición termina.

## Desarrollo

```sh
# Informe contra tu base local
node plugins/saba-zcode-tps-monitor/scripts/zcode-stats.mjs --limit 5

# Simular el hook (lo que ZCode pasa por stdin en cada prompt)
echo '{"hook_event_name":"UserPromptSubmit","session_id":"<id>"}' \
  | node plugins/saba-zcode-tps-monitor/hooks/turn-stats.mjs
```

Valida los manifests con el CLI de ZCode (`plugins validate <ruta>`).

## Licencia

[Apache-2.0](LICENSE)