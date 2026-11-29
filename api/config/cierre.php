<?php

// Cuentas iniciales que crea el seeder (database/seeders/DatabaseSeeder.php)
return [

    // Dirección de la página web de la app: el correo para recuperar la contraseña lleva un enlace a ella
    'web_url' => rtrim(env('APP_WEB_URL', 'http://localhost:5173'), '/'),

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
