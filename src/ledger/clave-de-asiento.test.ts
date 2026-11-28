/**
 * Todo `ON CONFLICT (entry_key)` tiene que repetir el predicado del índice.
 *
 * `uq_ledger_entry_key` es un índice único PARCIAL (`WHERE entry_key IS NOT NULL`,
 * 002_reparto.sql). Postgres sólo lo usa como árbitro de un ON CONFLICT si éste
 * repite el predicado; sin él falla con «there is no unique or exclusion
 * constraint matching the ON CONFLICT specification».
 *
 * Esto ya pasó: el pago manual escribía `ON CONFLICT (entry_key) DO NOTHING` y
 * cada pago moría con un 500. Las pruebas del repositorio no lo cazaron porque
 * simulan el pool y nunca ejecutan el SQL contra Postgres, así que esta lee el
 * código fuente y falla si alguien vuelve a escribirlo sin el WHERE.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(__dirname, '..');

function ficheros(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return nombre === 'node_modules' ? [] : ficheros(ruta);
    return /\.ts$/.test(nombre) && !/\.test\./.test(nombre) ? [ruta] : [];
  });
}

describe('ON CONFLICT (entry_key)', () => {
  it('SIEMPRE lleva WHERE entry_key IS NOT NULL', () => {
    const sinPredicado = ficheros(RAIZ)
      .filter((f) => /ON CONFLICT \(entry_key\)(?!\s+WHERE\s+entry_key\s+IS\s+NOT\s+NULL)/i.test(readFileSync(f, 'utf8')))
      .map((f) => f.replace(RAIZ, 'src'));

    expect(sinPredicado).toEqual([]);
  });
});
