import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKETS, filterMarketOffers, formatOfferPrice, selectKztOffer } from '../dist/market.js';

const base = {
  id: 'kz-work', country: 'KZ', currency: 'KZT', store: 'Store A', city: 'Астана',
  brand: 'Lenovo', name: 'ThinkPad E14', sku: '21JK001', cpu: 'Intel Core i5',
  ram: 16, storage: 512, gpuType: 'integrated', gpu: 'Intel Iris Xe',
  price: 350000, availability: 'in_stock', purposes: ['office', 'developer'],
};
const offers = [
  base,
  { ...base, id: 'kz-gaming', brand: 'ASUS', name: 'TUF A15', sku: 'FA507', cpu: 'AMD Ryzen 7', ram: 32, storage: 1024, gpuType: 'discrete', gpu: 'RTX 4060', price: 650000, city: 'Алматы', purposes: ['gaming', 'creative'] },
  { ...base, id: 'ru-work', country: 'RU', currency: 'RUB', price: 55000, city: 'Москва' },
  { ...base, id: 'by-work', country: 'BY', currency: 'BYN', price: 2500, city: null },
  { ...base, id: 'uz-work', country: 'UZ', currency: 'UZS', price: 7000000, city: null },
  { ...base, id: 'kg-work', country: 'KG', currency: 'KGS', price: 60000, city: null },
  { ...base, id: 'kz-unknown', price: null, ram: null, storage: null, city: null, availability: 'unknown', purposes: ['office'] },
];
const ids = values => values.map(value => value.id);

test('country and currency must agree, without inferred conversions', () => {
  assert.equal(MARKETS.KZ.currency, 'KZT');
  const invalid = [
    { ...base, id: 'wrong-currency', currency: 'RUB' },
    { ...base, id: 'wrong-country', country: 'RU' },
    { ...base, id: 'unsupported', country: 'US', currency: 'USD' },
    null,
  ];
  assert.deepEqual(filterMarketOffers(invalid, { country: 'all' }), []);
  assert.deepEqual(filterMarketOffers(offers, { country: 'US' }), []);
  assert.deepEqual(ids(filterMarketOffers(offers)), ['kz-work', 'kz-gaming', 'kz-unknown']);
  assert.deepEqual(ids(filterMarketOffers(offers, { country: 'BY' })), ['by-work']);
});

test('store, brand, search, purpose and hardware filters combine with AND', () => {
  const options = { store: 'store a', brand: 'LENOVO', query: 'i5 21JK001 ThinkPad', purpose: 'developer', minRam: 16, minStorage: 512, gpuType: 'integrated', maxPrice: 350000 };
  assert.deepEqual(ids(filterMarketOffers(offers, options)), ['kz-work']);
  assert.deepEqual(filterMarketOffers(offers, { ...options, query: 'ThinkPad Ryzen' }), []);
  assert.deepEqual(filterMarketOffers(offers, { ...options, gpuType: 'discrete' }), []);
  assert.deepEqual(filterMarketOffers(offers, { query: '.* [a-z] <script>' }), []);
  assert.deepEqual(filterMarketOffers(offers, { store: 'Store B' }), []);
});

test('Astana means an explicitly observed city; unknown locations are excluded', () => {
  const rows = [base, ...['Astana', 'Нұр-Сұлтан', 'Nur-Sultan', 'г. Астана, Казахстан', null, 'Алматы'].map((city, i) => ({ ...base, id: `city-${i}`, city }))];
  assert.deepEqual(ids(filterMarketOffers(rows, { city: 'Astana' })).sort(), ['kz-work', 'city-0', 'city-1', 'city-2', 'city-3'].sort());
  assert.deepEqual(ids(filterMarketOffers(rows, { astanaOnly: true })).sort(), ['kz-work', 'city-0', 'city-1', 'city-2', 'city-3'].sort());
  assert.deepEqual(ids(filterMarketOffers(offers, { city: 'Алматы' })), ['kz-gaming']);
});

test('budget constrains only a selected native market; missing price is never free', () => {
  assert.deepEqual(ids(filterMarketOffers(offers, { country: 'RU', maxPrice: 60000 })), ['ru-work']);
  assert.deepEqual(filterMarketOffers(offers, { country: 'KZ', maxPrice: 60000 }), []);
  assert.deepEqual(ids(filterMarketOffers(offers, { maxPrice: 350000 })), ['kz-work']);
  assert.equal(filterMarketOffers(offers, { country: 'all', maxPrice: 100 }).length, offers.length);
  assert.ok(ids(filterMarketOffers(offers, { maxPrice: null })).includes('kz-unknown'));
  assert.ok(!ids(filterMarketOffers(offers, { minRam: 8 })).includes('kz-unknown'));
});

test('price sorting keeps currencies grouped and unknown prices last both ways', () => {
  const rows = [...offers, { ...base, id: 'ru-high', country: 'RU', currency: 'RUB', price: 90000, city: 'Москва' }];
  assert.deepEqual(ids(filterMarketOffers(rows, { country: 'all', sort: 'price-asc' })), ['kz-work', 'kz-gaming', 'kz-unknown', 'ru-work', 'ru-high', 'by-work', 'uz-work', 'kg-work']);
  assert.deepEqual(ids(filterMarketOffers(rows, { sort: 'price-desc' })), ['kz-gaming', 'kz-work', 'kz-unknown']);
  assert.deepEqual(ids(filterMarketOffers(rows, { country: 'RU', sort: 'price-desc' })), ['ru-high', 'ru-work']);
});

test('KZT selection excludes stock and pricing restrictions, then prefers confirmed stock', () => {
  const rows = [
    { ...base, id: 'unknown-cheaper', price: 100000, availability: 'unknown' },
    { ...base, id: 'member', price: 1000, priceType: 'member' },
    { ...base, id: 'installment', price: 1000, priceType: 'installment' },
    { ...base, id: 'conditional', price: 1000, conditionalPrice: true },
    { ...base, id: 'sold-out', price: 1000, availability: 'out_of_stock' },
    { ...base, id: 'ruble', price: 1000, country: 'RU', currency: 'RUB' },
    { ...base, id: 'malformed', price: 1000, currency: 'RUB' },
    { ...base, id: 'zero', price: 0 },
    { ...base, id: 'no-price', price: null },
    base,
  ];
  assert.equal(selectKztOffer(rows), base);
  assert.equal(selectKztOffer(rows.filter(offer => offer !== base)).id, 'unknown-cheaper');
  assert.equal(selectKztOffer(rows.filter(offer => offer !== base && offer.id !== 'unknown-cheaper')), null);
  assert.equal(selectKztOffer([]), null);
});

test('formatted quotes retain currency identity and unknowns never display zero', () => {
  assert.match(formatOfferPrice(base, 'en-US'), /KZT/);
  assert.match(formatOfferPrice({ ...base, country: 'BY', currency: 'BYN', price: 2500.5 }, 'ru-RU'), /BYN/);
  for (const price of [null, undefined, 0, -1, NaN, Infinity, '350000']) assert.equal(formatOfferPrice({ ...base, price }), '—');
  assert.equal(formatOfferPrice({ ...base, currency: 'RUB' }), '—');
  assert.match(formatOfferPrice(base, 'invalid_locale'), /KZT/);
});

test('queries and quote selection leave all input records unchanged', () => {
  const original = structuredClone(offers);
  const options = { country: 'all', sort: 'price-desc', maxPrice: 50000 };
  const originalOptions = structuredClone(options);
  const result = filterMarketOffers(offers, options);
  assert.ok(result.every(offer => offers.includes(offer)));
  selectKztOffer(offers);
  assert.deepEqual(offers, original);
  assert.deepEqual(options, originalOptions);
  assert.deepEqual(filterMarketOffers(null), []);
  assert.equal(selectKztOffer(null), null);
});
