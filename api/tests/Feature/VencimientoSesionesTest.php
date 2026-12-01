<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

// Las sesiones vencen: admin a los 30 minutos sin uso (y máximo 12 horas), dueño a los 30 días sin uso
class VencimientoSesionesTest extends TestCase
{
    use RefreshDatabase;

    /** Abre una sesión y la deja como creada y usada hace los minutos indicados */
    private function sesion(User $usuario, int $creadaHace, ?int $usadaHace = null): string
    {
        $nuevo = $usuario->createToken('Celular');
        PersonalAccessToken::whereKey($nuevo->accessToken->id)->update([
            'created_at' => now()->subMinutes($creadaHace),
            'last_used_at' => $usadaHace === null ? null : now()->subMinutes($usadaHace),
        ]);

        return $nuevo->plainTextToken;
    }

    private function yo(string $token)
    {
        return $this->withToken($token)->getJson('/api/yo');
    }

    public function test_admin_sigue_dentro_si_uso_el_panel_hace_menos_de_30_minutos(): void
    {
        $admin = User::factory()->admin()->create();

        $this->yo($this->sesion($admin, creadaHace: 120, usadaHace: 29))->assertOk();
    }

    public function test_admin_sale_tras_30_minutos_sin_usar_el_panel(): void
    {
        $admin = User::factory()->admin()->create();

        $this->yo($this->sesion($admin, creadaHace: 120, usadaHace: 31))->assertUnauthorized();
    }

    public function test_la_sesion_del_admin_dura_maximo_12_horas_aunque_la_este_usando(): void
    {
        $admin = User::factory()->admin()->create();

        $this->yo($this->sesion($admin, creadaHace: 12 * 60 + 1, usadaHace: 1))->assertUnauthorized();
    }

    public function test_al_usar_el_panel_se_renueva_el_tiempo_del_admin(): void
    {
        $admin = User::factory()->admin()->create();
        $token = $this->sesion($admin, creadaHace: 60, usadaHace: 20);

        $this->yo($token)->assertOk();
        $this->assertTrue(PersonalAccessToken::first()->last_used_at->greaterThan(now()->subMinute()));
    }

    public function test_dueno_sigue_dentro_con_29_dias_sin_usar_la_app(): void
    {
        $dueno = User::factory()->create();

        $this->yo($this->sesion($dueno, creadaHace: 60 * 24 * 90, usadaHace: 60 * 24 * 29))->assertOk();
    }

    public function test_dueno_sale_tras_30_dias_sin_usar_la_app(): void
    {
        $dueno = User::factory()->create();

        $this->yo($this->sesion($dueno, creadaHace: 60 * 24 * 40, usadaHace: 60 * 24 * 31))->assertUnauthorized();
    }

    public function test_una_sesion_que_nunca_se_uso_cuenta_desde_que_se_abrio(): void
    {
        $admin = User::factory()->admin()->create();

        $this->yo($this->sesion($admin, creadaHace: 45))->assertUnauthorized();
    }

    public function test_la_limpieza_diaria_borra_solo_las_sesiones_vencidas(): void
    {
        $admin = User::factory()->admin()->create();
        $dueno = User::factory()->create();
        $this->sesion($admin, creadaHace: 60, usadaHace: 40); // vencida
        $this->sesion($admin, creadaHace: 60, usadaHace: 5);
        $this->sesion($dueno, creadaHace: 60 * 24 * 60, usadaHace: 60 * 24 * 31); // vencida
        $this->sesion($dueno, creadaHace: 60 * 24 * 60, usadaHace: 60);

        $this->artisan('sesiones:limpiar')->expectsOutput('Sesiones vencidas borradas: 2')->assertSuccessful();
        $this->assertSame(2, PersonalAccessToken::count());
    }
}
