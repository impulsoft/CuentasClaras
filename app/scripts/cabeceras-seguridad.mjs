// Arma las protecciones del navegador para la página web (las usa docker/nginx.conf).
//   VITE_API_URL=https://api.su-dominio.co/api node scripts/cabeceras-seguridad.mjs dist salida.conf
//
// La más importante es la "política de contenido" (Content-Security-Policy): el navegador solo
// corre el código de la propia página y solo habla con la API. Si algún día se colara un código
// ajeno, no podría mandar la sesión a otro sitio.
// La página trae unos pedacitos de código escritos dentro de index.html (los pone
// @vitejs/plugin-legacy para Android 7): se permite exactamente ese código, por su huella (sha256),
// que se calcula aquí después de cada build (y las que publica el mismo plugin).
// Además el plugin revisa si el navegador es moderno cargando un módulo "data:"; sin permitirlo,
// todos los navegadores usarían la versión lenta para celulares viejos. Se permite "data:" solo
// para eso: lo demás sigue cerrado (solo habla con la API, no se muestra dentro de otra página).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cspHashes } from '@vitejs/plugin-legacy'

const [carpeta = 'dist', salida = 'docker/seguridad.conf'] = process.argv.slice(2)
const api = process.env.VITE_API_URL
if (!api) {
  console.error('Falta VITE_API_URL (la dirección de la API).')
  process.exit(1)
}
const origenApi = new URL(api).origin

// Scripts sin "src" (ojo: el de arranque de Android 7 lleva data-src, que no es lo mismo)
const html = readFileSync(join(carpeta, 'index.html'), 'utf8')
const deLaPagina = [...html.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
  .map(([, codigo]) => codigo)
  .filter((codigo) => codigo.trim() !== '')
  .map((codigo) => createHash('sha256').update(codigo, 'utf8').digest('base64'))
const huellas = [...new Set([...deLaPagina, ...cspHashes])].map((huella) => `'sha256-${huella}'`)

const politica = [
  "default-src 'self'",
  `script-src 'self' data: ${huellas.join(' ')}`,
  "style-src 'self' 'unsafe-inline'", // estilos que Vue pone en cada elemento (barras, colores)
  "img-src 'self' data: blob:", // fotos de comprobantes y de la cámara
  "font-src 'self' data:",
  `connect-src 'self' ${origenApi}`,
  "worker-src 'self'", // la app sin internet (service worker)
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'", // nadie puede mostrar la app dentro de otra página
].join('; ')

const cabeceras = [
  `add_header Content-Security-Policy "${politica}" always;`,
  // Solo por https durante un año (el navegador ya ni intenta por http)
  'add_header Strict-Transport-Security "max-age=31536000" always;',
  'add_header X-Frame-Options "DENY" always;',
  'add_header X-Content-Type-Options "nosniff" always;',
  'add_header Referrer-Policy "same-origin" always;',
  // La cámara se usa para las fotos de los comprobantes; micrófono y ubicación, nunca
  'add_header Permissions-Policy "camera=(self), microphone=(), geolocation=()" always;',
]

writeFileSync(salida, `# Generado por scripts/cabeceras-seguridad.mjs al armar la página. No editar a mano.\n${cabeceras.join('\n')}\n`)
console.log(`Protecciones de la página: ${deLaPagina.length} código(s) en index.html, ${huellas.length} huella(s) permitida(s); API ${origenApi}`)
