<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/32502046-f3c7-487b-9519-002781df8fba

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## MySQL local

1. Importa [database/agendaweb.sql](database/agendaweb.sql) en MySQL para crear la base `agendaweb` y la tabla `eventos`.
2. Define `DB_USER` y `DB_PASSWORD` en el entorno donde se ejecuta PHP. Opcionalmente, define también `DB_HOST` y `DB_NAME` (por defecto `127.0.0.1` y `agendaweb`).
3. Usa `conexion.php` desde el código PHP para obtener la conexión PDO en `$pdo`. Este archivo es local y está excluido de Git.

La interfaz actual todavía guarda los eventos en `localStorage`; no usa esta conexión MySQL.
