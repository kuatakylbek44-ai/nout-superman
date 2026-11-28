import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { selectKztOffer, MARKETS } from '../dist/market.js';

const data = JSON.parse(await readFile(new URL('../dist/data.json', import.meta.url), 'utf8'));
const laptops = data.laptops;
const archived = laptops.filter(laptop => laptop.sourceKind === 'archive');
const manufacturer = laptops.filter(laptop => laptop.sourceKind === 'manufacturer');
const retail = laptops.filter(laptop => laptop.sourceKind === 'retailer');
const retailSnapshot = JSON.parse(await readFile(new URL('../dist/store-offers.json', import.meta.url), 'utf8'));
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const normalized = value => typeof value === 'string'
  ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  : value;

test('catalog has a broad archive, manufacturer entries, and unique usable IDs', () => {
  assert.ok(laptops.length >= 1000);
  assert.ok(manufacturer.length >= 24);
  assert.ok(new Set(laptops.map(laptop => laptop.brand)).size >= 20);
  assert.equal(new Set(laptops.map(laptop => laptop.id)).size, laptops.length);
  for (const laptop of laptops) {
    assert.match(laptop.id, /^[a-z0-9-]+$/, laptop.id);
    for (const field of ['brand', 'name', 'family', 'modelPart', 'sourceUrl']) {
      assert.ok(typeof laptop[field] === 'string' && laptop[field].trim(), `${laptop.id}: ${field}`);
    }
    assert.ok(laptop.sourceKind === 'retailer' && laptop.cpu === null || typeof laptop.cpu === 'string' && laptop.cpu.trim(), `${laptop.id}: cpu`);
    assert.equal(new URL(laptop.sourceUrl).protocol, 'https:');
  }
});

test('archive provenance preserves the original source, date, license, and row counts', () => {
  const source = data.archive;
  assert.equal(source.author, 'Juan Merino');
  assert.equal(source.license, 'Apache-2.0');
  assert.equal(source.sourceDate, '2023-06-25');
  assert.equal(source.publishedAt, '2023-07-12');
  assert.equal(source.originalRows, 2160);
  assert.equal(source.uniqueConfigurations, archived.length);
  assert.equal(archived.reduce((sum, laptop) => sum + laptop.sourceListingCount, 0), source.originalRows);
  assert.match(source.csvUrl, /juanmerino89\/laptops-data-cleaning\/[a-f0-9]{40}\/laptops\.csv$/);
  assert.match(source.licenseUrl, /kaggle\.com\/datasets\/juanmerinobermejo\/laptops-price-dataset/);
  assert.match(source.licenseText, /Apache License\s+Version 2\.0/);
  assert.match(source.licenseText, /END OF TERMS AND CONDITIONS/);
  assert.match(source.modificationNotice, /Modified for Nout/);
  assert.match(source.modificationNotice, /historical, not current offers/);
  for (const laptop of archived) {
    assert.equal(laptop.sourceUrl, source.sourceUrl, laptop.id);
    assert.equal(laptop.sourceDate, source.sourceDate, laptop.id);
    assert.equal(laptop.datasetLicense, source.license, laptop.id);
    assert.ok(typeof laptop.sourceName === 'string' && laptop.sourceName.length > 10, laptop.id);
    assert.ok(Number.isInteger(laptop.sourceListingCount) && laptop.sourceListingCount >= 1, laptop.id);
    assert.ok(['New', 'Refurbished'].includes(laptop.sourceCondition), laptop.id);
  }
});

test('archival unknowns remain unknown rather than becoming current facts', () => {
  for (const laptop of archived) {
    for (const field of ['year', 'weight', 'os', 'price', 'verifiedAt']) {
      assert.equal(laptop[field], null, `${laptop.id}: unknown ${field}`);
    }
    assert.equal(laptop.priceKind, 'unknown', laptop.id);
    assert.ok(laptop.gpuType === 'unknown' || laptop.gpuType === 'discrete', laptop.id);
    if (laptop.gpu === null) assert.equal(laptop.gpuType, 'unknown', laptop.id);
    assert.match(laptop.importedAt, isoDate, laptop.id);
    assert.ok(laptop.importedAt >= laptop.sourceDate, laptop.id);
    // Import time and listing condition are not a new manufacturer verification.
    assert.notEqual(laptop.verifiedAt, laptop.importedAt, laptop.id);
  }
  assert.ok(archived.some(laptop => laptop.gpu === null));
  assert.ok(archived.some(laptop => laptop.storage === null));
  assert.ok(archived.some(laptop => laptop.screen === null));
});

test('2023 EUR prices cannot be mistaken for current KZT offers', () => {
  assert.equal(data.archive.currency, 'EUR');
  assert.equal(data.archive.currentPricesAvailable, false);
  for (const laptop of archived) {
    assert.equal(laptop.originalCurrency, 'EUR', laptop.id);
    assert.equal(laptop.originalPriceDate, data.archive.sourceDate, laptop.id);
    assert.ok(laptop.originalPrice === null || positive(laptop.originalPrice), laptop.id);
    assert.equal(laptop.price, null, `${laptop.id}: no invented currency conversion`);
    assert.equal(laptop.priceKind, 'unknown', laptop.id);
  }
  for (const laptop of manufacturer) {
    if (positive(laptop.price)) assert.equal(laptop.priceKind, 'estimate', laptop.id);
  }
});

test('duplicate archival configurations are merged despite punctuation and GPU spacing', () => {
  const seen = new Map();
  const duplicates = [];
  for (const laptop of archived) {
    const identity = JSON.stringify([
      laptop.brand, laptop.name, laptop.cpu, laptop.ram, laptop.storage,
      laptop.gpu, laptop.screen, laptop.display,
    ].map(normalized));
    if (seen.has(identity)) duplicates.push(`${seen.get(identity)} / ${laptop.id}`);
    seen.set(identity, laptop.id);
  }
  assert.deepEqual(duplicates, [], `Duplicate configurations: ${duplicates.join(', ')}`);
});

test('specification domains preserve nulls and reject impossible filter values', () => {
  const cpuFamilies = new Set(['apple', 'intel', 'amd', 'qualcomm', 'unknown']);
  const gpuTypes = new Set(['integrated', 'discrete', 'unknown']);
  const purposes = new Set(['student', 'developer', 'office', 'creative', 'gaming', 'budget']);
  const latestYear = Number(data.updatedAt.slice(0, 4));
  assert.match(data.updatedAt, isoDate);
  for (const laptop of laptops) {
    assert.ok(['manufacturer', 'archive', 'retailer'].includes(laptop.sourceKind), laptop.id);
    assert.ok(cpuFamilies.has(laptop.cpuFamily), laptop.id);
    assert.ok(gpuTypes.has(laptop.gpuType), laptop.id);
    assert.ok(laptop.gpu === null || typeof laptop.gpu === 'string', laptop.id);
    assert.ok(Array.isArray(laptop.purposes) && laptop.purposes.length > 0, laptop.id);
    assert.equal(new Set(laptop.purposes).size, laptop.purposes.length, laptop.id);
    assert.ok(laptop.purposes.every(purpose => purposes.has(purpose)), laptop.id);
    for (const field of ['ram', 'storage', 'screen', 'weight', 'price']) {
      assert.ok(laptop[field] === null || positive(laptop[field]), `${laptop.id}: ${field}`);
    }
    if (laptop.ram !== null) assert.ok(Number.isInteger(laptop.ram) && laptop.ram <= 256, laptop.id);
    if (laptop.screen !== null) assert.ok(laptop.screen >= 8 && laptop.screen <= 20, laptop.id);
    if (laptop.weight !== null) assert.ok(laptop.weight <= 8, laptop.id);
    if (laptop.year !== null) assert.ok(Number.isInteger(laptop.year) && laptop.year >= 2000 && laptop.year <= latestYear, laptop.id);
    if (laptop.sourceKind === 'manufacturer') {
      assert.match(laptop.verifiedAt, isoDate, laptop.id);
      assert.ok(laptop.verifiedAt <= data.updatedAt, laptop.id);
    }
  }
});

test('retailer snapshots map verified native-currency offers to exact catalogue records', () => {
  const offers=retailSnapshot.offers;
  assert.ok(retail.length > 0);
  assert.equal(retailSnapshot.preferredCity, 'Astana');
  assert.match(retailSnapshot.updatedAt, isoDate);
  assert.equal(new Set(offers.map(o=>o.id)).size, offers.length);
  assert.equal(data.retail.offers,offers.length);
  assert.equal(data.retail.configurations,retail.length);
  const byId=new Map(laptops.map(l=>[l.id,l]));
  for(const offer of offers){
    assert.ok(positive(offer.price),offer.id);
    assert.equal(MARKETS[offer.country]?.currency,offer.currency,offer.id);
    assert.equal(new URL(offer.sourceUrl).protocol,'https:',offer.id);
    assert.equal(new URL(offer.url).protocol,'https:',offer.id);
    assert.match(offer.observedAt,isoDate,offer.id);
    assert.ok(offer.observedAt<=retailSnapshot.updatedAt,offer.id);
    assert.ok(['in_stock','out_of_stock','unknown'].includes(offer.availability),offer.id);
    assert.ok(['page','search'].includes(offer.evidenceType),offer.id);
    assert.ok(offer.city===null || typeof offer.city==='string',offer.id);
    assert.equal(offer.catalogId,offer.laptopId,offer.id);
    const record=byId.get(offer.catalogId);
    assert.equal(record?.sourceKind,'retailer',offer.id);
    assert.ok(record.offerIds.includes(offer.id),offer.id);
    assert.equal(record.ram,offer.ram,offer.id);
    assert.equal(record.storage,offer.storage,offer.id);
    assert.equal(record.cpu,offer.cpu,offer.id);
  }
  for(const record of retail){
    const linked=offers.filter(o=>record.offerIds.includes(o.id));
    assert.ok(linked.length>0,record.id);
    const quote=selectKztOffer(linked);
    assert.equal(record.price,quote?.price??null,record.id);
    assert.equal(record.priceKind,quote?'retail_snapshot':'unknown',record.id);
    assert.equal(record.priceOfferId,quote?.id??null,record.id);
    assert.equal(record.priceObservedAt,quote?.observedAt??null,record.id);
    assert.equal(record.priceStore,quote?.store??null,record.id);
    assert.equal(record.priceCity,quote?.city??null,record.id);
    if(linked.every(o=>o.country!=='KZ'))assert.equal(record.price,null,`${record.id}: foreign prices must not become KZT`);
    assert.equal(record.year,null,`${record.id}: retail listing does not establish model year`);
    assert.equal(record.verificationScope,'retailer_page_snapshot',record.id);
  }
});

test('retailer photographs are existing image files, not downloaded HTML error pages', async () => {
  for(const record of retail.filter(l=>l.image)){
    assert.match(record.image,/^assets\/photos\/retail-[a-f0-9]+\.(jpg|png|webp)$/);
    const bytes=await readFile(new URL(`../dist/${record.image}`,import.meta.url));
    assert.ok(bytes.length>0 && bytes.length<=5*1024*1024,record.id);
    const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const webp=bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
    assert.ok(jpg||png||webp,record.id);
    assert.equal(record.imageMatch,'product',record.id);
    assert.equal(new URL(record.imageSourceUrl).protocol,'https:',record.id);
  }
});

test('popularity is explicitly editorial and archival explanations cover all three languages', () => {
  for (const language of ['kk', 'ru', 'en']) {
    assert.ok(data.popularityNote[language]?.length > 40, language);
    assert.ok(data.disclaimerI18n[language]?.length > 40, language);
  }
  assert.match(data.popularityNote.en, /editorial/);
  assert.match(data.popularityNote.en, /not sales/);
  for (const laptop of laptops) {
    assert.equal(laptop.popularityBasis, 'editorial', laptop.id);
    assert.ok(Number.isInteger(laptop.popularityStars) && laptop.popularityStars >= 1 && laptop.popularityStars <= 5, laptop.id);
  }
  for (const laptop of archived) {
    for (const language of ['kk', 'ru', 'en']) {
      assert.ok(laptop.descriptionI18n?.[language]?.includes('2023'), `${laptop.id}: ${language}`);
      assert.ok(laptop.badgeI18n?.[language]?.includes('2023'), `${laptop.id}: ${language}`);
    }
    assert.match(laptop.descriptionI18n.en, /Current price, availability and missing specifications need to be checked/);
  }
});
