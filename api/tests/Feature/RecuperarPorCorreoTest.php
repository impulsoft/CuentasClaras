<?php

namespace Tests\Feature;

use App\Mail\RecuperarContrasena;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

// "¿Olvidó su contraseña?": enlace por correo para el admin y los dueños con correo registrado
class RecuperarPorCorreoTest extends TestCase
{
    use RefreshDatabase;

    private User $dueno;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cierre.web_url' => 'https://app.prueba.co']);
        Mail::fake();
        $this->dueno = User::factory()->create(['usuario' => 'tienda.rosa', 'nombre' => 'Rosa Martínez', 'email' => 'rosa@gmail.com']);
    }

    private function pedirEnlace(string $usuario)
    {
        return $this->postJson('/api/recuperar/enlace', ['usuario' => $usuario]);
    }

    // El enlace sale del correo enviado
    private function enlaceEnviado(): array
    {
        $enlace = null;
        Mail::assertSent(RecuperarContrasena::class, function (RecuperarContrasena $correo) use (&$enlace) {
            $enlace = $correo->enlace;

            return $correo->hasTo('rosa@gmail.com');
        });
        parse_str(parse_url(str_replace('/#/', '/', $enlace), PHP_URL_QUERY), $datos);

        return [$enlace, $datos];
    }

    public function test_el_enlace_llega_al_correo_y_sirve_una_sola_vez(): void
    {
        $this->dueno->createToken('celular');
        $this->pedirEnlace('tienda.rosa')->assertOk()->assertJsonPath('mensaje', fn ($m) => str_starts_with($m, 'Si su usuario tiene un correo'));
        [$enlace, $datos] = $this->enlaceEnviado();
        $this->assertStringStartsWith('https://app.prueba.co/#/restablecer?usuario=tienda.rosa&token=', $enlace);

        $this->postJson('/api/recuperar/correo', ['usuario' => 'tienda.rosa', 'token' => $datos['token'], 'nueva' => 'clave-nueva-123'])->assertOk();
        $this->assertSame(0, $this->dueno->tokens()->count()); // se cierran sus sesiones

        $this->postJson('/api/sesion', ['usuario' => 'tienda.rosa', 'contrasena' => 'clave-nueva-123'])->assertOk();
        $this->postJson('/api/recuperar/correo', ['usuario' => 'tienda.rosa', 'token' => $datos['token'], 'nueva' => 'otra-clave-456'])
            ->assertUnprocessable()->assertJsonValidationErrors('token');
    }

    public function test_el_enlace_vence_a_los_30_minutos(): void
    {
        $this->pedirEnlace('tienda.rosa');
        [, $datos] = $this->enlaceEnviado();
        $this->travel(31)->minutes();

        $this->postJson('/api/recuperar/correo', ['usuario' => 'tienda.rosa', 'token' => $datos['token'], 'nueva' => 'clave-nueva-123'])
            ->assertUnprocessable()->assertJsonPath('errors.token.0', 'Este enlace ya no sirve o venció. Pida uno nuevo en la pantalla de entrar.');
    }

    public function test_la_misma_respuesta_si_no_existe_o_no_tiene_correo_y_no_se_envia_nada(): void
    {
        User::factory()->create(['usuario' => 'sin.correo']);
        $esperado = $this->pedirEnlace('tienda.rosa')->json('mensaje');
        Mail::fake(); // se empieza a contar de nuevo

        $this->pedirEnlace('no.existe')->assertOk()->assertJsonPath('mensaje', $esperado);
        $this->pedirEnlace('sin.correo')->assertOk()->assertJsonPath('mensaje', $esperado);
        $this->pedirEnlace('tienda.rosa')->assertOk(); // otra vez antes de un minuto: no se vuelve a enviar
        Mail::assertNothingSent();
    }

    public function test_un_token_inventado_no_sirve(): void
    {
        $this->pedirEnlace('tienda.rosa');
        $this->postJson('/api/recuperar/correo', ['usuario' => 'tienda.rosa', 'token' => str_repeat('a', 48), 'nueva' => 'clave-nueva-123'])
            ->assertUnprocessable();
        $this->postJson('/api/sesion', ['usuario' => 'tienda.rosa', 'contrasena' => 'password'])->assertOk(); // la de antes sigue
    }

    public function test_el_admin_guarda_el_correo_de_una_cuenta(): void
    {
        Sanctum::actingAs(User::factory()->admin()->create());
        $this->putJson("/api/admin/usuarios/{$this->dueno->id}", ['nombre' => 'Rosa', 'usuario' => 'tienda.rosa', 'email' => 'no-es-correo'])
            ->assertJsonValidationErrors('email');
        $this->putJson("/api/admin/usuarios/{$this->dueno->id}", ['nombre' => 'Rosa', 'usuario' => 'tienda.rosa', 'email' => 'rosa.nueva@gmail.com'])
            ->assertOk()->assertJsonPath('email', 'rosa.nueva@gmail.com');
    }
}
