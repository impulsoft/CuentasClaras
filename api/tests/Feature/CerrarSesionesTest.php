<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

// Ver y cerrar las sesiones abiertas: cada uno en Mi cuenta y el admin en Usuarios
class CerrarSesionesTest extends TestCase
{
    use RefreshDatabase;

    public function test_cada_uno_ve_sus_sesiones_y_cual_es_la_de_este_dispositivo(): void
    {
        $dueno = User::factory()->create();
        $aqui = $dueno->createToken('App en celular Android');
        $dueno->createToken('Chrome en Windows');
        User::factory()->create()->createToken('De otra persona');

        $respuesta = $this->withToken($aqui->plainTextToken)->getJson('/api/sesiones')->assertOk();

        $this->assertCount(2, $respuesta->json());
        $this->assertEqualsCanonicalizing(['App en celular Android', 'Chrome en Windows'], array_column($respuesta->json(), 'dispositivo'));
        $this->assertSame([$aqui->accessToken->id], collect($respuesta->json())->where('esta', true)->pluck('id')->all());
    }

    public function test_las_sesiones_vencidas_no_se_muestran(): void
    {
        $dueno = User::factory()->create();
        $aqui = $dueno->createToken('Este');
        $vieja = $dueno->createToken('Viejo');
        PersonalAccessToken::whereKey($vieja->accessToken->id)->update(['last_used_at' => now()->subDays(40)]);

        $this->withToken($aqui->plainTextToken)->getJson('/api/sesiones')->assertOk()->assertJsonCount(1);
    }

    public function test_cerrar_en_los_otros_dispositivos_deja_abierta_solo_esta(): void
    {
        $dueno = User::factory()->create();
        $aqui = $dueno->createToken('Este');
        $dueno->createToken('Otro 1');
        $dueno->createToken('Otro 2');
        $ajena = User::factory()->create()->createToken('De otra persona');

        $this->withToken($aqui->plainTextToken)->deleteJson('/api/sesiones/otras')->assertOk()->assertJsonPath('cerradas', 2);

        $this->assertEqualsCanonicalizing([$aqui->accessToken->id, $ajena->accessToken->id], PersonalAccessToken::pluck('id')->all());
    }

    public function test_el_admin_ve_y_cierra_todas_las_sesiones_de_un_dueno(): void
    {
        $admin = User::factory()->admin()->create();
        $token = $admin->createToken('Panel')->plainTextToken;
        $dueno = User::factory()->create();
        $dueno->createToken('Celular perdido');
        $dueno->createToken('Navegador');

        $this->withToken($token)->getJson('/api/admin/usuarios')->assertOk();
        $fila = collect($this->withToken($token)->getJson('/api/admin/usuarios')->json('cuentas'))->firstWhere('id', $dueno->id);
        $this->assertSame(2, $fila['sesiones_abiertas']);

        $this->withToken($token)->getJson("/api/admin/usuarios/{$dueno->id}/sesiones")->assertOk()->assertJsonCount(2);
        $this->withToken($token)->postJson("/api/admin/usuarios/{$dueno->id}/cerrar-sesiones")->assertOk()->assertJsonPath('cerradas', 2);
        $this->assertSame(0, $dueno->tokens()->count());
        $this->assertSame(1, $admin->tokens()->count());
    }

    public function test_uso_la_app_se_conserva_aunque_se_cierren_sus_sesiones(): void
    {
        $admin = User::factory()->admin()->create();
        $token = $admin->createToken('Panel')->plainTextToken;
        $dueno = User::factory()->create();
        $this->withToken($dueno->createToken('Celular')->plainTextToken)->getJson('/api/yo')->assertOk();
        $this->assertNotNull($dueno->fresh()->ultima_conexion_en);
        $this->app['auth']->forgetGuards(); // el siguiente pedido es de otra persona

        $this->withToken($token)->postJson("/api/admin/usuarios/{$dueno->id}/cerrar-sesiones")->assertOk();

        $fila = collect($this->withToken($token)->getJson('/api/admin/usuarios')->json('cuentas'))->firstWhere('id', $dueno->id);
        $this->assertNotNull($fila['ultima_conexion']);
        $this->assertSame(0, $fila['sesiones_abiertas']);
    }

    public function test_el_admin_no_cierra_sus_propias_sesiones_desde_usuarios(): void
    {
        $admin = User::factory()->admin()->create();
        $token = $admin->createToken('Panel')->plainTextToken;

        $this->withToken($token)->postJson("/api/admin/usuarios/{$admin->id}/cerrar-sesiones")->assertUnprocessable();
    }

    public function test_un_dueno_no_puede_cerrar_sesiones_de_otros(): void
    {
        $dueno = User::factory()->create();
        $otro = User::factory()->create();
        $otro->createToken('Celular');

        $this->withToken($dueno->createToken('Celular')->plainTextToken)
            ->postJson("/api/admin/usuarios/{$otro->id}/cerrar-sesiones")->assertForbidden();
        $this->assertSame(1, $otro->tokens()->count());
    }
}
