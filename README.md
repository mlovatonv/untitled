# untitled

Aplicación web **privada y local** para organizar tu vida: finanzas multidivisa, metas por área, lista global de prioridades, proyectos Kanban, rutinas y revisión semanal. Moneda PEN, zona horaria America/Lima, tema Solarized Light.

## Requisitos
Node 22+, pnpm, PostgreSQL local (o Docker).

## Inicio rápido
```bash
cp .env.example .env            # completa DATABASE_URL (base `untitled`)
psql "postgresql://USER:PASS@localhost:5432/postgres" -c "CREATE DATABASE untitled"
pnpm install
pnpm db:deploy                  # aplica migraciones
pnpm db:seed                    # metas, ingresos proyectados y presupuesto iniciales (idempotente)
pnpm dev                        # web http://localhost:5173 · api http://127.0.0.1:3001
```
Producción local: `pnpm build && pnpm start` → todo en http://127.0.0.1:3001.

Docker: añade `DOCKER_DATABASE_URL` en `.env` (host `host.docker.internal`) y ejecuta `docker compose up --build`. Con `--profile db` levanta además un Postgres propio en el puerto 5433.

## Funcionalidades
- **Resumen**: patrimonio (ocultable) en PEN/USD, meses de autonomía (simple y considerando rendimientos), ingresos y gastos del mes, presupuesto disponible, metas por categoría, prioridades (drag & drop), próximas tareas, proyectos y rutinas esenciales.
- **Áreas y metas**: categorías editables; metas con estado, progreso, fecha límite, presupuesto estimado y tareas.
- **Prioridades**: lista global reordenable, persistente, independiente de categoría/proyecto; cada tarea aparece una sola vez (bandera en cualquier tarea).
- **Finanzas**: cuentas (PEN, MXN, USD, USDC, USDT) con tipo, rendimiento APR/APY y archivo; tipos de cambio manuales con fecha; movimientos (ingreso, gasto, comisión, impuesto, rendimiento, transferencia, conversión, ajuste); presupuesto mensual; fuentes de ingreso (proyectado vs recibido, bruto vs neto, con deducción mensual proyectada); flujo de caja, capacidad de ahorro, patrimonio histórico, presupuesto vs real.
- **Proyectos**: tablero Kanban por proyecto con columnas editables, drag & drop, subtareas, fechas, costos, notas, metas y categorías.
- **Rutinas**: diarias/semanales/mensuales con checklists (sin rachas) y revisión semanal.
- **Inventario**: pertenencias con mantenimiento, inventario de cuentas digitales (sin secretos), medicamentos y suplementos.
- **Exportación**: `GET /api/export` descarga todo en JSON. **Backup**: `pnpm backup` (pg_dump comprimido en `backups/`).

## Cómo registrar el dinero
- Crea tus cuentas con su **saldo real** (la app no inventa saldos). Corrige diferencias con "Ajuste de saldo".
- Efectivo cotidiano: registra el **retiro mensual por partida** como gasto contra la partida del presupuesto, no cada compra.
- Ingreso freelance: registra el *Ingreso* bruto en la cuenta (p. ej. Binance) con la fuente; comisiones y conversión como *Comisión* ligada a esa fuente; la conversión USDT→PEN como *Conversión*.
- Configura los tipos de cambio en Finanzas → Tipos de cambio; sin tipo de cambio una cuenta no suma al patrimonio y se avisa.

## Seguridad
Solo escucha en 127.0.0.1, rechaza Host externos y limita CORS. Opcionalmente define `APP_PASSWORD` para pedir autenticación básica. No expongas el puerto a Internet. `.env` y `backups/` están fuera de Git. No guardes contraseñas ni códigos de recuperación en la app.

## Scripts
`pnpm dev | build | start | test | typecheck | db:migrate | db:deploy | db:seed | backup`

## Pruebas
`pnpm test` (lógica financiera: decimales, conversiones, rendimientos, autonomía, transferencias, fechas de Lima).
