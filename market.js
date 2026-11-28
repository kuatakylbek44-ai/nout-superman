/** Retail snapshots retain their native currency; no exchange rates are inferred. */
export const MARKETS = Object.freeze(Object.fromEntries([
  ['KZ', 'KZT', 'kk-KZ'],
  ['RU', 'RUB', 'ru-RU'],
  ['BY', 'BYN', 'ru-BY'],
  ['UZ', 'UZS', 'uz-UZ'],
  ['KG', 'KGS', 'ky-KG'],
].map(([country, currency, locale]) => [country, Object.freeze({ country, currency, locale })])));

const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().trim();
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const limit = value => value !== null && value !== '' && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const marketOrder = Object.keys(MARKETS);
const marketFor = offer => offer && MARKETS[offer.country]?.currency === offer.currency ? MARKETS[offer.country] : null;

function cityKey(value) {
  const city = normalize(value);
  if (!city) return '';
  // These are names of the same city, not evidence that an unspecified offer is local.
  if (/(^|[^\p{L}])(?:astana|астана|нұр[\s-]*сұлтан|нур[\s-]*султан|nur[\s-]*sultan)(?=$|[^\p{L}])/u.test(city)) return 'astana';
  return city;
}

function searchText(offer) {
  return normalize([
    offer.name, offer.brand, offer.modelPart, offer.sku, offer.cpu, offer.gpu,
    offer.os, offer.store, offer.seller, offer.city,
    offer.ram == null ? '' : `${offer.ram}GB ${offer.ram} ГБ`,
    offer.storage == null ? '' : `${offer.storage}GB ${offer.storage} ГБ`,
  ].join(' '));
}

function comparePrice(a, b, descending) {
  const knownA = positive(a.price), knownB = positive(b.price);
  if (knownA !== knownB) return knownA ? -1 : 1;
  return knownA ? (descending ? b.price - a.price : a.price - b.price) : 0;
}

/**
 * Filters combine with AND. A budget applies only inside a selected country.
 * In all-country mode price sorting groups markets before sorting native prices.
 * Unknown stock remains visible; callers must render its actual availability label.
 */
export function filterMarketOffers(offers = [], options = {}) {
  const country = options.country ?? 'KZ';
  const allCountries = country === 'all';
  if (!allCountries && !MARKETS[country]) return [];
  const terms = normalize(options.query).split(/\s+/u).filter(Boolean);
  const selectedStore = normalize(options.store || 'all');
  const selectedBrand = normalize(options.brand || 'all');
  const selectedPurpose = options.purpose || 'all';
  const selectedCity = cityKey(options.astanaOnly ? 'Astana' : options.city || 'all');
  const minRam = limit(options.minRam), minStorage = limit(options.minStorage);
  const maxPrice = allCountries ? 0 : limit(options.maxPrice);
  const gpuType = options.gpuType || 'all';
  const result = (Array.isArray(offers) ? offers : []).filter(offer => {
    if (!marketFor(offer)) return false;
    if (!allCountries && offer.country !== country) return false;
    if (selectedStore !== 'all' && normalize(offer.store) !== selectedStore) return false;
    if (selectedBrand !== 'all' && normalize(offer.brand) !== selectedBrand) return false;
    if (selectedCity !== 'all' && cityKey(offer.city) !== selectedCity) return false;
    if (terms.length && !terms.every(term => searchText(offer).includes(term))) return false;
    if (selectedPurpose !== 'all' && (!Array.isArray(offer.purposes) || !offer.purposes.includes(selectedPurpose))) return false;
    if (minRam && (!positive(offer.ram) || offer.ram < minRam)) return false;
    if (minStorage && (!positive(offer.storage) || offer.storage < minStorage)) return false;
    if (gpuType !== 'all' && offer.gpuType !== gpuType) return false;
    if (maxPrice && (!positive(offer.price) || offer.price > maxPrice)) return false;
    return true;
  });
  const sort = options.sort || 'price-asc';
  const byPrice = ['price-asc', 'price-desc', 'priceasc', 'pricedesc'].includes(sort);
  const descending = sort === 'price-desc' || sort === 'pricedesc';
  return result.sort((a, b) => {
    if (byPrice && allCountries) {
      const group = marketOrder.indexOf(a.country) - marketOrder.indexOf(b.country);
      if (group) return group;
    }
    if (byPrice) {
      const price = comparePrice(a, b, descending);
      if (price) return price;
    }
    return normalize(a.name).localeCompare(normalize(b.name), 'en') || String(a.id || '').localeCompare(String(b.id || ''), 'en');
  });
}

/** Explicit currency codes avoid confusing Russian and Belarusian rubles. */
export function formatOfferPrice(offer, locale = 'kk-KZ') {
  if (!marketFor(offer) || !positive(offer.price)) return '—';
  const settings = { style: 'currency', currency: offer.currency, currencyDisplay: 'code', minimumFractionDigits: 0, maximumFractionDigits: 2 };
  try { return new Intl.NumberFormat(locale, settings).format(offer.price); }
  catch { return new Intl.NumberFormat('en-US', settings).format(offer.price); }
}

function ordinaryQuote(offer) {
  if (offer.conditionalPrice === true) return false;
  const kind = normalize(offer.priceType).replace(/[\s-]+/g, '_');
  return !['installment', 'installments', 'monthly', 'monthly_payment', 'member', 'member_price', 'membership', 'loyalty', 'credit_payment'].includes(kind);
}

/** Select a usable KZT quote without changing the input or implying local stock. */
export function selectKztOffer(offers = []) {
  const eligible = (Array.isArray(offers) ? offers : []).filter(offer =>
    marketFor(offer) && offer.country === 'KZ' && positive(offer.price)
    && offer.availability !== 'out_of_stock' && ordinaryQuote(offer));
  eligible.sort((a, b) => Number(b.availability === 'in_stock') - Number(a.availability === 'in_stock')
    || a.price - b.price || String(a.id || '').localeCompare(String(b.id || ''), 'en'));
  return eligible[0] || null;
}
