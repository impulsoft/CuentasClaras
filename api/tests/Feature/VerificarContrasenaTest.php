<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

// Pantalla del PIN: "Olvidé mi PIN" pide la contraseña de la cuenta
class VerificarContrasenaTest extends TestCase
{
    use RefreshDatabase;

    public function test_con_la_contrasena_correcta_sigue_en_su_sesion(): void
    {
        $dueno = User::factory()->create();
        $token = $dueno->createToken('Celular')->plainTextToken;

        $this->withToken($token)->postJson('/api/contrasena/verificar', ['contrasena' => 'password'])->assertNoContent();
        $this->assertSame(1, PersonalAccessToken::count());
    }

    public function test_con_la_contrasena_mala_dice_cuantos_intentos_quedan(): void
    {
        $dueno = User::factory()->create();
        $token = $dueno->createToken('Celular')->plainTextToken;

        $this->withToken($token)->postJson('/api/contrasena/verificar', ['contrasena' => 'otra'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.contrasena.0', 'La contraseña no es correcta. Le quedan 4 intentos.');
    }

    public function test_tras_5_contrasenas_malas_se_cierra_esa_sesion(): void
    {
        $dueno = User::factory()->create();
        $token = $dueno->createToken('Celular')->plainTextToken;
        $otro = $dueno->createToken('Otro celular');

        for ($i = 1; $i <= 4; $i++) {
            $this->withToken($token)->postJson('/api/contrasena/verificar', ['contrasena' => 'otra'])->assertUnprocessable();
        }
        $this->withToken($token)->postJson('/api/contrasena/verificar', ['contrasena' => 'otra'])
            ->assertUnauthorized()
            ->assertJsonPath('codigo', 'sesion_cerrada');

        // Solo se cierra la sesión de ese celular
        $this->assertSame([$otro->accessToken->id], PersonalAccessToken::pluck('id')->all());
    }
}
