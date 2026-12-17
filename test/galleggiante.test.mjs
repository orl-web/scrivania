import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PREDEFINITE, decidiRilascio, latoDelPannello, pulisci } from '../src/ui/galleggiante.js';

test('preferenze rovinate o assenti tornano valide', () => {
  assert.deepEqual(pulisci(null), PREDEFINITE);
  assert.deepEqual(pulisci('x'), PREDEFINITE);
  const p = pulisci({ modo: 'boh', icona: { x: 5, y: -3 }, barra: { lato: 'su', y: NaN } });
  assert.equal(p.modo, 'icona');
  assert.deepEqual(p.icona, { x: 1, y: 0 });
  assert.deepEqual(p.barra, { lato: 'dx', y: 0.5 });
  assert.equal(pulisci({ modo: 'barra', barra: { lato: 'sx', y: 0.2 } }).barra.lato, 'sx');
});

test('barra: tocco, swipe verso l\'interno, spostamento, cambio lato', () => {
  const L = 400;
  assert.equal(decidiRilascio({ lato: 'dx', dx: 2, dy: 3, xFinale: 378, larghezza: L }), 'tocca');
  assert.equal(decidiRilascio({ lato: 'dx', dx: -70, dy: 5, xFinale: 308, larghezza: L }), 'apri');
  assert.equal(decidiRilascio({ lato: 'sx', dx: 70, dy: 5, xFinale: 70, larghezza: L }), 'apri');
  assert.equal(decidiRilascio({ lato: 'dx', dx: -5, dy: 120, xFinale: 373, larghezza: L }), 'riposiziona');
  assert.equal(decidiRilascio({ lato: 'dx', dx: 70, dy: 5, xFinale: 440, larghezza: L }), 'riposiziona', 'verso il bordo non apre');
  assert.equal(decidiRilascio({ lato: 'dx', dx: -250, dy: 0, xFinale: 130, larghezza: L }), 'cambia-lato');
  assert.equal(decidiRilascio({ lato: 'sx', dx: 250, dy: 0, xFinale: 270, larghezza: L }), 'cambia-lato');
});

test('il pannello si apre dal lato dove si trova il pulsante', () => {
  assert.equal(latoDelPannello(pulisci({ modo: 'icona', icona: { x: 0.1, y: 0.5 } })), 'sx');
  assert.equal(latoDelPannello(pulisci({ modo: 'icona', icona: { x: 0.9, y: 0.5 } })), 'dx');
  assert.equal(latoDelPannello(pulisci({ modo: 'barra', barra: { lato: 'sx', y: 0.5 } })), 'sx');
});
