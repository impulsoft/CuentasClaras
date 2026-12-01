<?php

namespace App\Providers;

use App\Support\Sesiones;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Las respuestas de la API van sin la envoltura "data"
        JsonResource::withoutWrapping();

        // Las sesiones vencidas (ver App\Support\Sesiones) ya no sirven: la app recibe 401 y pide entrar.
        // Con una sesión que sirve se anota que la cuenta usó la app ("Usó la app" del admin).
        Sanctum::authenticateAccessTokensUsing(function (PersonalAccessToken $token, bool $esValido) {
            if (! $esValido || Sesiones::vencida($token)) {
                return false;
            }
            Sesiones::registrarUso($token->tokenable);

            return true;
        });
    }
}
