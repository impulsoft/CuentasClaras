<?php

namespace Tests\Feature;

use App\Models\Cierre;
use App\Models\Eliminacion;
use App\Models\Pago;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

// Eliminar un cierre de caja: el día vuelve a quedar "Sin cierre"
class EliminarCierreTest extends TestCase
{
    use RefreshDatabase;

    private User $dueno;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-11-18 20:00:00');
        $this->dueno = User::factory()->create();
        Sanctum::actingAs($this->dueno);
    }

    private function cierre(array $cambios = []): array
    {
        return array_merge([
            'id' => (string) Str::uuid(),
            'version' => null,
            'fecha' => '2026-11-18',
            'tipo' => 'normal',
            'no_abrio' => false,
            'base' => 100000,
            'efectivo' => 450000,
            'salida_caja' => 0,
            'total_historico' => null,
            'nequi_historico' => null,
            'modificado_en' => null,
        ], $cambios);
    }

    private function sincronizar(array $cuerpo)
    {
        return $this->postJson('/api/sincronizar', $cuerpo + ['desde' => null]);
    }

    private function eliminacion(string $id, string $motivo = 'Se registró en el día equivocado'): array
    {
        return ['tabla' => 'cierres', 'id' => $id, 'motivo' => $motivo];
    }

    public function test_eliminar_borra_el_cierre_y_deja_anotado_quien_y_por_que(): void
    {
        $cierre = $this->cierre();
        $this->sincronizar(['cierres' => [$cierre]])->assertOk();

        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'])]])
            ->assertOk()
            ->assertJsonFragment(['tabla' => 'cierres', 'id' => $cierre['id']]);

        $this->assertSame(0, Cierre::count());
        $eliminacion = Eliminacion::sole();
        $this->assertSame('2026-11-18', $eliminacion->fecha->toDateString());
        $this->assertSame('Se registró en el día equivocado', $eliminacion->motivo);
        $this->assertSame($this->dueno->id, $eliminacion->usuario_id);
        $this->assertSame($this->dueno->negocio_id, $eliminacion->negocio_id);
    }

    public function test_los_pagos_de_ese_dia_se_conservan(): void
    {
        $cierre = $this->cierre();
        $pago = ['id' => (string) Str::uuid(), 'fecha' => '2026-11-18', 'hora' => '10:30', 'medio' => 'nequi', 'origen' => 'manual', 'estado' => 'confirmado', 'valor' => 43000];
        $this->sincronizar(['cierres' => [$cierre], 'pagos' => [$pago]])->assertOk();

        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'])]])->assertOk();

        $this->assertSame(1, Pago::count());
    }

    public function test_se_puede_volver_a_cerrar_el_mismo_dia_en_la_misma_sincronizacion(): void
    {
        $viejo = $this->cierre();
        $this->sincronizar(['cierres' => [$viejo]])->assertOk();

        $nuevo = $this->cierre(['efectivo' => 500000]);
        $this->sincronizar(['eliminaciones' => [$this->eliminacion($viejo['id'])], 'cierres' => [$nuevo]])
            ->assertOk()
            ->assertJsonPath('conflictos', []);

        $this->assertSame($nuevo['id'], Cierre::sole()->id);
    }

    public function test_una_copia_vieja_del_cierre_eliminado_no_lo_revive(): void
    {
        $cierre = $this->cierre();
        $this->sincronizar(['cierres' => [$cierre]])->assertOk();
        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'])]])->assertOk();

        // Otro celular, que no se había enterado, manda una corrección de ese cierre
        $this->sincronizar(['cierres' => [$this->cierre(['id' => $cierre['id'], 'efectivo' => 999000])]])
            ->assertOk()
            ->assertJsonFragment(['tabla' => 'cierres', 'id' => $cierre['id']]);

        $this->assertSame(0, Cierre::count());
    }

    public function test_los_otros_celulares_se_enteran_al_sincronizar(): void
    {
        $cierre = $this->cierre();
        $hasta = $this->sincronizar(['cierres' => [$cierre]])->json('hasta');
        $this->travel(5)->minutes();
        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'])]])->assertOk();

        // Otro celular que sincronizó antes de la eliminación
        $this->sincronizar(['desde' => $hasta])
            ->assertOk()
            ->assertJsonPath('eliminados.0.id', $cierre['id']);
    }

    public function test_no_se_puede_eliminar_un_cierre_de_otro_negocio(): void
    {
        $otro = User::factory()->create();
        Sanctum::actingAs($otro);
        $cierre = $this->cierre();
        $this->sincronizar(['cierres' => [$cierre]])->assertOk();

        Sanctum::actingAs($this->dueno);
        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'])]])->assertOk();

        $this->assertSame(1, Cierre::withoutGlobalScopes()->count());
        $this->assertSame(0, Eliminacion::withoutGlobalScopes()->count());
    }

    public function test_el_admin_ve_los_cierres_eliminados_del_mes(): void
    {
        $cierre = $this->cierre();
        $this->sincronizar(['cierres' => [$cierre]])->assertOk();
        $this->sincronizar(['eliminaciones' => [$this->eliminacion($cierre['id'], 'Puse mal la base')]])->assertOk();

        Sanctum::actingAs(User::factory()->admin()->create());
        $this->getJson("/api/admin/negocios/{$this->dueno->negocio_id}/mes?anio=2026&mes=11")
            ->assertOk()
            ->assertJsonPath('eliminados.0.fecha', '2026-11-18')
            ->assertJsonPath('eliminados.0.motivo', 'Puse mal la base')
            ->assertJsonPath('eliminados.0.quien', $this->dueno->nombre);
    }

    public function test_el_motivo_es_obligatorio(): void
    {
        $this->sincronizar(['eliminaciones' => [['tabla' => 'cierres', 'id' => (string) Str::uuid(), 'motivo' => '']]])
            ->assertUnprocessable();
    }
}
