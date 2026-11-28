/**
 * `GET /internal/payouts/search`: lo que el controlador acepta y lo que pasa al servicio.
 *
 * La consulta llega de `urbont-api` ya filtrada, pero este servicio no se fía de nadie: un
 * límite sin tope o un id que no es UUID acabaría en el SQL. Lo que importa fijar es que el
 * controlador rechaza lo mal formado y traduce el resto sin inventar nada.
 */

import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PayoutsService } from '../payouts/payouts.service';
import { PayoutsController } from './payouts.controller';

const A = '33333333-3333-4333-8333-333333333333';
const B = '44444444-4444-4444-8444-444444444444';

function controlador() {
  const buscarPagos = vi.fn(async () => ({ pagos: [], total: 0, totalCents: 0 }));
  return { c: new PayoutsController({ buscarPagos } as unknown as PayoutsService), buscarPagos };
}

describe('GET search', () => {
  it('sin nada pide la primera página de 50, sin filtros', async () => {
    const { c, buscarPagos } = controlador();
    await c.buscar({});

    expect(buscarPagos).toHaveBeenCalledWith(
      { desde: undefined, hasta: undefined, payeeType: undefined, method: undefined, payeeIds: undefined },
      50,
      0,
    );
  });

  it('convierte las fechas ISO en instantes y pasa tipo, método y paginación', async () => {
    const { c, buscarPagos } = controlador();
    await c.buscar({
      desde: '2026-11-01T05:00:00.000Z',
      hasta: '2026-12-01T05:00:00.000Z',
      payeeType: 'driver',
      method: 'zelle',
      limite: '25',
      offset: '50',
    });

    const [filtro, limite, offset] = buscarPagos.mock.calls[0] as unknown as [Record<string, unknown>, number, number];
    expect(filtro.desde).toEqual(new Date('2026-11-01T05:00:00.000Z'));
    expect(filtro.hasta).toEqual(new Date('2026-12-01T05:00:00.000Z'));
    expect(filtro).toMatchObject({ payeeType: 'driver', method: 'zelle' });
    expect([limite, offset]).toEqual([25, 50]);
  });

  it('payeeIds llega como lista de UUID', async () => {
    const { c, buscarPagos } = controlador();
    await c.buscar({ payeeIds: `${A}, ${B}` });

    expect((buscarPagos.mock.calls[0] as unknown as [{ payeeIds: string[] }])[0].payeeIds).toEqual([A, B]);
  });

  it('payeeIds vacío es «nadie», no «todos»', async () => {
    const { c, buscarPagos } = controlador();
    await c.buscar({ payeeIds: '' });

    expect((buscarPagos.mock.calls[0] as unknown as [{ payeeIds: string[] }])[0].payeeIds).toEqual([]);
  });

  it('rechaza lo mal formado antes de tocar el servicio', async () => {
    const malas: Array<Record<string, unknown>> = [
      { desde: 'ayer' },
      { desde: '2026-11-01' }, // sólo fecha: el intervalo se pide en instantes
      { payeeType: 'platform' },
      { method: 'bitcoin' },
      { limite: '0' },
      { limite: '101' },
      { limite: 'mucho' },
      { offset: '-1' },
      { payeeIds: 'no-es-uuid' },
      { payeeIds: `${A},no-es-uuid` },
      { payeeIds: Array.from({ length: 101 }, () => A).join(',') },
    ];
    for (const consulta of malas) {
      const { c, buscarPagos } = controlador();
      await expect(c.buscar(consulta), JSON.stringify(consulta).slice(0, 60)).rejects.toThrow(BadRequestException);
      expect(buscarPagos).not.toHaveBeenCalled();
    }
  });
});
