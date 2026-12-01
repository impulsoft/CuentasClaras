<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

// Tras 10 intentos fallidos con una misma cuenta, queda bloqueada 15 minutos
class BloqueoPorIntentosTest extends TestCase
{
    use RefreshDatabase;

    private function intentar(string $usuario, string $contrasena, string $ip = '10.0.0.1')
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/sesion', ['usuario' => $usuario, 'contrasena' => $contrasena]);
    }

    public function test_tras_10_intentos_fallidos_la_cuenta_queda_bloqueada_aunque_cambie_de_conexion(): void
    {
        User::factory()->create(['usuario' => 'tienda.jose']);

        // Desde 10 conexiones distintas (así se salta el límite por conexión)
        for ($i = 1; $i <= 10; $i++) {
            $this->intentar('tienda.jose', 'mala', "10.0.0.{$i}")->assertUnprocessable();
        }

        // Ni con la contraseña correcta entra mientras esté bloqueada
        $this->intentar('tienda.jose', 'password', '10.0.1.1')
            ->assertStatus(429)
            ->assertJsonPath('codigo', 'cuenta_bloqueada');
    }

    public function test_el_bloqueo_no_distingue_mayusculas_en_el_usuario(): void
    {
        User::factory()->create(['usuario' => 'tienda.jose']);
        for ($i = 1; $i <= 10; $i++) {
            $this->intentar($i % 2 ? 'TIENDA.JOSE' : 'tienda.jose', 'mala', "10.0.0.{$i}");
        }

        $this->intentar('tienda.jose', 'password', '10.0.1.1')->assertStatus(429);
    }

    public function test_entrar_bien_borra_los_intentos_fallidos(): void
    {
        User::factory()->create(['usuario' => 'tienda.jose']);
        for ($i = 1; $i <= 9; $i++) {
            $this->intentar('tienda.jose', 'mala', "10.0.0.{$i}");
        }
        $this->intentar('tienda.jose', 'password', '10.0.1.1')->assertOk();

        $this->intentar('tienda.jose', 'mala', '10.0.1.2')->assertUnprocessable();
        $this->intentar('tienda.jose', 'password', '10.0.1.3')->assertOk();
    }

    public function test_bloquear_una_cuenta_no_afecta_a_las_demas(): void
    {
        User::factory()->create(['usuario' => 'tienda.jose']);
        User::factory()->create(['usuario' => 'tienda.rosa']);
        for ($i = 1; $i <= 10; $i++) {
            $this->intentar('tienda.jose', 'mala', "10.0.0.{$i}");
        }

        $this->intentar('tienda.rosa', 'password', '10.0.1.1')->assertOk();
    }

    public function test_la_contrasena_temporal_del_admin_desbloquea_la_cuenta(): void
    {
        $admin = User::factory()->admin()->create();
        $dueno = User::factory()->create(['usuario' => 'tienda.jose']);
        for ($i = 1; $i <= 10; $i++) {
            $this->intentar('tienda.jose', 'mala', "10.0.0.{$i}");
        }

        $token = $admin->createToken('Panel')->plainTextToken;
        $fila = collect($this->withToken($token)->getJson('/api/admin/usuarios')->json('cuentas'))->firstWhere('id', $dueno->id);
        $this->assertSame(15, $fila['bloqueada_minutos']);

        $temporal = $this->withToken($token)->postJson("/api/admin/usuarios/{$dueno->id}/contrasena")->json('contrasena_temporal');
        $this->intentar('tienda.jose', $temporal, '10.0.1.1')->assertOk();
    }

    public function test_un_usuario_que_no_existe_responde_igual_que_una_contrasena_mala(): void
    {
        User::factory()->create(['usuario' => 'tienda.jose']);

        $noExiste = $this->intentar('nadie', 'mala', '10.0.0.1');
        $existe = $this->intentar('tienda.jose', 'mala', '10.0.0.2');

        $noExiste->assertUnprocessable();
        $this->assertSame($existe->json(), $noExiste->json());
        $this->assertSame(1, RateLimiter::attempts('entrar:nadie'));
    }
}
