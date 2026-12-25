const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const loadTs = require('./helpers/load-ts.cjs');

function row(id, name, code, region, population, aliases = '', zone = 'America/Chicago', lat = '33.66', lon = '-95.55') {
  return [id, name, name, aliases, lat, lon, 'P', 'PPL', code, '', region, '', '', '', population, '', '', zone, '2026-01-01'].join('\t');
}

function fixture(t, rows) {
  const data = rows.join('\r\n');
  const regions = 'FR.11\tÎle-de-France\tIle-de-France\t1\nUS.TX\tTexas\tTexas\t2\nUS.TN\tTennessee\tTennessee\t3\n';
  const reads = t.mock.method(require('node:fs'), 'createReadStream', () =>
    Readable.from([data.slice(0, 23), data.slice(23)]));
  t.mock.method(require('node:fs/promises'), 'readFile', async () => regions);
  return { ...loadTs('src/utils/weatherCities.ts'), reads };
}

test('city aliases match without diacritics or repeated results, and searches share one index', async t => {
  const { searchCities, findCity, reads } = fixture(t, [
    row(1, 'São Paulo', 'BR', '27', 100, 'Sao Paulo,São Paulo', 'America/Sao_Paulo'),
    row(2, 'Kyiv', 'UA', '12', 200, 'Київ,Kiev', 'Europe/Kyiv'),
    row(3, 'Tokyo', 'JP', '40', 300, '東京', 'Asia/Tokyo'),
    row(3, 'Tokyo', 'JP', '40', 300, '東京', 'Asia/Tokyo'),
  ]);
  const [sao, kyiv, tokyo] = await Promise.all(['sao paulo', 'Київ', '東京'].map(searchCities));
  assert.equal(reads.mock.callCount(), 1);
  assert.deepEqual(Array.from(sao, city => city.name), ['São Paulo']);
  assert.deepEqual(Array.from(kyiv, city => city.id), ['2']);
  assert.deepEqual(Array.from(tokyo, city => city.id), ['3']);
  assert.deepEqual(await findCity('1'), sao[0]);
  assert.deepEqual(await searchCities(' kyIV '), kyiv);
  assert.deepEqual(await searchCities('tokyo'), tokyo);
});

test('exact matches come first, then population. Region and country qualifiers disambiguate names', async t => {
  const { searchCities, findCity } = fixture(t, [
    row(1, 'Paris', 'US', 'TN', 1000),
    row(2, 'Paris', 'US', 'TX', 25000),
    row(3, 'Paris', 'FR', '11', 2000000, '', 'Europe/Paris'),
    row(4, 'Parisville', 'US', 'TN', 6000000),
  ]);
  assert.deepEqual(Array.from(await searchCities('Paris'), city => city.id), ['3', '2', '1', '4']);
  const [tx] = await searchCities('Paris, TX');
  assert.deepEqual({ ...tx }, {
    id: '2', name: 'Paris', region: 'Texas', country: 'United States', code: 'US',
    timezone: 'America/Chicago', lat: 33.66, lon: -95.55,
  });
  assert.deepEqual(Array.from(await searchCities('Paris, Texas, U.S.A.')), [tx]);
  assert.equal((await searchCities('Paris, France'))[0].region, 'Île-de-France');
  assert.equal((await searchCities('Paris, Ile de France'))[0].code, 'FR');
  assert.equal((await searchCities('Paris, US, France')).length, 0);
  assert.deepEqual(await findCity(tx.id), tx);
});

test('true names beat comparable aliases, and a large city still surfaces by its local name', async t => {
  const { searchCities } = fixture(t, [
    row(1, 'Cancún', 'MX', '23', 880000, 'Cancun', 'America/Cancun'),
    row(2, 'Changchun', 'CN', '05', 4200000, 'Cancun', 'Asia/Shanghai'),
    row(3, 'Rome', 'IT', '07', 2300000, 'Roma', 'Europe/Rome'),
    row(4, 'Roma', 'US', 'TX', 10000),
    row(5, 'Montréal', 'CA', '10', 1700000, 'Montreal', 'America/Toronto'),
  ]);
  assert.equal((await searchCities('Cancun'))[0].id, '1');
  assert.equal((await searchCities('Roma'))[0].id, '3');
  assert.equal((await searchCities('Montreal, QC'))[0].id, '5');
});

test('single letters match whole names only and prefixes return at most eight results', async t => {
  const { searchCities } = fixture(t, [
    row(1, 'Y', 'FR', '22', 100),
    ...Array.from({ length: 10 }, (_, i) => row(i + 2, 'York ' + i, 'US', 'TX', 1000 + i)),
  ]);
  assert.deepEqual(Array.from(await searchCities('Y'), city => city.id), ['1']);
  const matches = await searchCities('Yo');
  assert.equal(matches.length, 8);
  assert.equal(matches[0].name, 'York 9');
  assert.equal((await searchCities(' , TX')).length, 0);
});

test('bad coordinates, time zones and malformed or missing IDs never produce a forecast target', async t => {
  const { searchCities, findCity } = fixture(t, [
    row(1, 'Bad north', 'US', 'TX', 1, '', 'UTC', '91'),
    row(2, 'Bad east', 'US', 'TX', 1, '', 'UTC', '0', '181'),
    row(3, 'Bad lat', 'US', 'TX', 1, '', 'UTC', ''),
    row(4, 'Bad lon', 'US', 'TX', 1, '', 'UTC', '0', 'NaN'),
    row(5, 'Bad zone', 'US', 'TX', 1, '', 'Fake/Zone'),
    row(6, 'Bad missing zone', 'US', 'TX', 1, '', ''),
    row('x', 'Bad ID', 'US', 'TX', 1),
    row(7, 'Origin', 'US', 'TX', 1, '', 'UTC', '0', '0'),
  ]);
  assert.equal((await searchCities('Bad')).length, 0);
  for (const id of ['1', '2', '3', '4', '5', '6', '07', '7.0', 'x', '12345']) {
    assert.equal(await findCity(id), null);
  }
  assert.equal((await findCity('7')).lon, 0);
});
