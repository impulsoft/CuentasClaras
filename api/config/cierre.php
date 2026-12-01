<?php

// Cuentas iniciales que crea el seeder (database/seeders/DatabaseSeeder.php)
return [

    // Dirección de la página web de la app: el correo para recuperar la contraseña lleva un enlace a ella
    'web_url' => rtrim(env('APP_WEB_URL', 'http://localhost:5173'), '/'),

    // Cuánto dura una sesión, en minutos (ver app/Support/Sesiones.php)
    'sesiones' => [
        'admin_sin_uso' => (int) env('SESION_ADMIN_SIN_USO', 30), // sin usar el panel
        'admin_maximo' => (int) env('SESION_ADMIN_MAXIMO', 12 * 60), // aunque lo esté usando
        'dueno_sin_uso' => (int) env('SESION_DUENO_SIN_USO', 30 * 24 * 60), // 30 días sin hablar con el servidor
    ],

    'admin' => [
        'usuario' => env('ADMIN_USUARIO', 'admin'),
        'contrasena' => env('ADMIN_CONTRASENA'),
    ],

    // Negocio de prueba: solo se crea con APP_ENV=local
    'prueba' => [
        'usuario' => env('PRUEBA_USUARIO', 'tienda.prueba'),
        'contrasena' => env('PRUEBA_CONTRASENA'),
    ],

];
