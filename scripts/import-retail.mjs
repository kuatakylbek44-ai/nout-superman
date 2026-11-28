/**
 * Import explicitly researched retailer snapshots. This is not a live scraper.
 * Run: node scripts/import-retail.mjs [--skip-images]
 * Evidence inputs: research/kz-offers.json, research/cis-offers.json;
 * research/kaspi-offers.json is optional. Never infer exchange rates or stock.
 */
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { selectKztOffer, MARKETS } from '../dist/market.js';

const root = new URL('../', import.meta.url);
const date = '2026-11-28';
const clean = value => typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/gu,' ').trim() : '';
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const numeric = value => positive(value) ? value : null;
const digest = value => createHash('sha256').update(value).digest('hex').slice(0,16);
const normalizeBrand = value => ({Asus:'ASUS',Honor:'HONOR',Tecno:'TECNO',Digma:'DIGMA',Machcreator:'MACHCREATOR',Gigabyte:'GIGABYTE'}[clean(value)] || clean(value));
const https = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; } };
const exists = path => access(path).then(()=>true,()=>false);
const dataPath = new URL('dist/data.json',root);
const data = JSON.parse(await readFile(dataPath,'utf8'));
const originals = data.laptops.filter(l => l.sourceKind !== 'retailer');
const previous = new Map(data.laptops.filter(l => l.sourceKind === 'retailer').map(l => [l.id,l]));
const raw = [];
for (const filename of ['kz-offers.json','cis-offers.json','kaspi-offers.json']) {
  const path = new URL(`research/${filename}`,root);
  if (!(await exists(path))) {
    if (filename === 'kaspi-offers.json') continue;
    throw new Error(`Missing research input: ${filename}`);
  }
  const values = JSON.parse(await readFile(path,'utf8'));
  if (!Array.isArray(values)) throw new Error(`Expected offer array: ${filename}`);
  raw.push(...values);
}

function cpuFamily(cpu) {
  return /Apple|\bM[1-9]\b/i.test(cpu||'') ? 'apple' : /Intel|\b(?:Core|Celeron|Pentium|N\d{2,4})\b/i.test(cpu||'') ? 'intel' : /AMD|Ryzen|Athlon/i.test(cpu||'') ? 'amd' : /Qualcomm|Snapdragon/i.test(cpu||'') ? 'qualcomm' : 'unknown';
}
function gpuType(offer) {
  if (['integrated','discrete'].includes(offer.gpuType)) return offer.gpuType;
  const gpu=offer.gpu||'';
  if (/RTX|GTX|Quadro|\b(?:MX\s*\d|RX\s*\d)/i.test(gpu)) return 'discrete';
  if (/Integrated|Встроен|Iris|UHD Graphics|Apple M\d|Radeon (?:610M|680M|740M|760M|780M|Graphics|Vega)/i.test(gpu)) return 'integrated';
  return 'unknown';
}
function normalizeOs(value) {
  if (/windows|\bwin\s*(?:10|11)\b/i.test(value||'')) return 'Windows';
  if (/mac\s*os/i.test(value||'')) return 'macOS';
  if (/free\s*dos|^dos$/i.test(value||'')) return 'FreeDOS';
  return null;
}
function purposes(offer) {
  const p=['office'];
  if (offer.ram >= 8 && (offer.screen === null || offer.screen <= 16)) p.push('student');
  if (offer.ram >= 16 && offer.cpu && !/Celeron|Pentium|\bN\d{3,4}\b/i.test(offer.cpu)) p.push('developer');
  if (offer.gpuType === 'discrete' && /RTX|GTX|RX\s*\d/i.test(offer.gpu||'')) { p.push('gaming'); if(offer.ram >= 16) p.push('creative'); }
  if (offer.cpuFamily === 'apple' && offer.ram >= 16) p.push('creative');
  if (offer.country === 'KZ' && offer.currency === 'KZT' && positive(offer.price) && offer.price <= 350000) p.push('budget');
  return [...new Set(p)];
}
function stars(offer) {
  const name=`${offer.brand} ${offer.name}`;
  if (/MacBook|ThinkPad|Legion|ROG|TUF|\bXPS\b/i.test(name)) return 5;
  if (/IdeaPad|Yoga|VivoBook|ZenBook|Victus|Omen|Pavilion|Katana|Surface Laptop|Nitro|Galaxy Book|\bGram\b/i.test(name)) return 4;
  return ['ASUS','Acer','HP','Lenovo','Dell','Apple','MSI','Samsung','Microsoft','GIGABYTE'].includes(offer.brand) ? 3 : 2;
}

const offers = [];
const seen = new Set();
for (const value of raw) {
  if (!value || !/^[a-z0-9-]+$/.test(value.id||'')) throw new Error(`Invalid offer ID: ${value?.id}`);
  if (seen.has(value.id)) throw new Error(`Duplicate offer ID: ${value.id}`);
  seen.add(value.id);
  if (!MARKETS[value.country] || MARKETS[value.country].currency !== value.currency) throw new Error(`Country/currency mismatch: ${value.id}`);
  if (!positive(value.price) || !https(value.url||value.sourceUrl)) throw new Error(`Missing verified price/link: ${value.id}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.observedAt||'') || value.observedAt > date) throw new Error(`Invalid observation date: ${value.id}`);
  const offer={...value,name:clean(value.name),brand:normalizeBrand(value.brand),modelPart:clean(value.modelPart)||null,sku:clean(value.sku)||null,
    cpu:clean(value.cpu)||null,gpu:clean(value.gpu)||null,ram:numeric(value.ram),storage:numeric(value.storage),screen:numeric(value.screen),weight:numeric(value.weight),
    sourceOs:clean(value.os)||null,os:normalizeOs(value.os),city:clean(value.city)||null,
    sourceUrl:https(value.sourceUrl||value.url),url:https(value.url||value.sourceUrl),imageUrl:https(value.imageUrl),
    availability:['in_stock','out_of_stock','unknown'].includes(value.availability)?value.availability:'unknown'};
  if (!offer.name || !offer.brand) throw new Error(`Missing product identity: ${offer.id}`);
  offer.cpuFamily=cpuFamily(offer.cpu);offer.gpuType=gpuType(offer);offer.purposes=purposes(offer);
  // Store-scoped IDs are not assumed to be manufacturer part numbers. Keeping
  // the store in the identity avoids merging unrelated numerical retailer SKUs.
  const identity=[offer.brand,offer.store,offer.sku||offer.sourceUrl,offer.modelPart,offer.cpu,offer.ram,offer.storage,offer.gpu,offer.screen,offer.os];
  offer.catalogId=`retail-${digest(JSON.stringify(identity))}`;
  offer.laptopId=offer.catalogId;
  offers.push(offer);
}

function imageType(bytes) {
  if (bytes.length >= 12 && bytes.subarray(0,4).toString()==='RIFF' && bytes.subarray(8,12).toString()==='WEBP') return 'webp';
  if (bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (bytes.length >= 3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'jpg';
  return null;
}
const imageDirectory=new URL('dist/assets/photos/',root);
await mkdir(imageDirectory,{recursive:true});
let imageFailures=0;
async function importImage(offer) {
  const prior=previous.get(offer.catalogId);
  if (prior?.image && prior.imageUrl===offer.imageUrl && await exists(new URL(`dist/${prior.image}`,root))) return prior.image;
  if (!offer.imageUrl || process.argv.includes('--skip-images')) return null;
  const stem=`retail-${digest(offer.imageUrl)}`;
  for(const ext of ['jpg','png','webp']) if(await exists(new URL(stem+'.'+ext,imageDirectory))) return `assets/photos/${stem}.${ext}`;
  try {
    const response=await fetch(offer.imageUrl,{signal:AbortSignal.timeout(15000),headers:{'User-Agent':'Nout catalog asset importer/1.0'}});
    if(!response.ok || !https(response.url) || !/^image\/(?:jpe?g|png|webp)(?:;|$)/i.test(response.headers.get('content-type')||'')) throw Error('Invalid image response');
    if(Number(response.headers.get('content-length')||0)>5*1024*1024) throw Error('Image too large');
    const chunks=[];let total=0;const reader=response.body.getReader();
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>5*1024*1024){await reader.cancel();throw Error('Image too large');}chunks.push(Buffer.from(value));}
    const bytes=Buffer.concat(chunks),ext=imageType(bytes);if(!ext)throw Error('Invalid image signature');
    await writeFile(new URL(`${stem}.${ext}`,imageDirectory),bytes);
    return `assets/photos/${stem}.${ext}`;
  } catch { imageFailures++; return null; }
}
let cursor=0;
await Promise.all(Array.from({length:5},async()=>{while(cursor<offers.length){const offer=offers[cursor++];offer.image=await importImage(offer);if(offer.image){offer.imageSourceUrl=offer.sourceUrl;offer.imageMatch='product';}}}));

const groups=new Map();
for(const offer of offers){if(!groups.has(offer.catalogId))groups.set(offer.catalogId,[]);groups.get(offer.catalogId).push(offer);}
const retailers=[...groups].map(([id,list])=>{
  const first=list[0],quote=selectKztOffer(list),withImage=list.find(o=>o.image);
  const descriptionI18n={kk:`${first.store} дүкеніндегі конфигурация. Бағасы мен қолжетімділігі өзгеруі мүмкін; нақты ұсынысты дүкеннен тексер.`,ru:`Конфигурация из магазина ${first.store}. Цена и наличие могут измениться; проверь предложение у продавца.`,en:`A configuration listed by ${first.store}. Prices and availability may change; check the retailer's offer.`};
  return {id,brand:first.brand,name:first.name.replace(/^Ноутбук\s+/i,''),year:null,cpu:first.cpu,cpuFamily:first.cpuFamily,gpu:first.gpu,gpuType:first.gpuType,
    ram:first.ram,storage:first.storage,screen:first.screen,display:null,weight:first.weight,os:first.os,
    price:quote?.price??null,priceKind:quote?'retail_snapshot':'unknown',priceObservedAt:quote?.observedAt??null,priceStore:quote?.store??null,priceCity:quote?.city??null,priceOfferId:quote?.id??null,
    offerIds:list.map(o=>o.id),countries:[...new Set(list.map(o=>o.country))],purposes:[...new Set(list.flatMap(o=>o.purposes))],
    badge:'Дүкен ұсынысы',badgeI18n:{kk:'Дүкен ұсынысы',ru:'Предложение магазина',en:'Store listing'},description:descriptionI18n.kk,descriptionI18n,
    sourceKind:'retailer',sourceUrl:first.sourceUrl,sourceDate:first.observedAt,verifiedAt:first.observedAt,verificationScope:'retailer_page_snapshot',
    family:`${first.brand} ${first.modelPart||first.name}`,modelPart:first.modelPart||first.name,sku:first.sku,sourceName:first.name,
    popularityBasis:'editorial',popularityStars:stars(first),image:withImage?.image??null,imageUrl:withImage?.imageUrl??first.imageUrl??null,
    imageSourceUrl:withImage?.sourceUrl??null,imageMatch:withImage?'product':null,imageNote:withImage?'Product image from this retailer listing; color and keyboard layout should be checked with the seller.':null,
    imageKind:'silver',color:'#d4d7dc'};
});
data.laptops=[...originals,...retailers];data.updatedAt=date;
data.retail={observedAt:date,preferredCity:'Astana',offers:offers.length,configurations:retailers.length,stores:[...new Set(offers.map(o=>o.store))],countries:[...new Set(offers.map(o=>o.country))],
  photos:retailers.filter(l=>l.image).length,kztPrices:retailers.filter(l=>l.priceKind==='retail_snapshot').length,automaticUpdates:false,
  note:'Retailer price/availability observations, not a live feed. Native currencies are retained. Unknown city is not evidence of Astana availability.'};
data.disclaimerI18n={
  kk:`Каталогта ${data.laptops.length} конфигурация бар. Дүкен бағалары — ${date} күні қаралған ұсыныстар; бағалар мен қор өзгеруі мүмкін. Өндіруші жазбаларындағы бағалар — шартты бағдар, ал 2023 архивінің қазіргі бағасы белгісіз. Бұл толық немесе автоматты жаңаратын нарық базасы емес.`,
  ru:`Каталог содержит ${data.laptops.length} конфигураций. Цены магазинов — наблюдения от ${date}; цена и наличие могут меняться. Цены в записях производителей ориентировочные, актуальные цены архива 2023 года неизвестны. Это неполная база без автоматического обновления.`,
  en:`The catalogue contains ${data.laptops.length} configurations. Retail prices were observed on ${date}; prices and stock may change. Manufacturer entries use illustrative estimates, while current prices for the 2023 archive are unknown. This is a partial catalogue without automatic updates.`};
data.disclaimer=data.disclaimerI18n.kk;
data.sourceNotes=(data.sourceNotes||[]).filter(n=>n.kind!=='retail');
for(const store of data.retail.stores){const source=offers.find(o=>o.store===store);data.sourceNotes.push({kind:'retail',title:store,url:source.evidenceUrl||source.sourceUrl,note:`${date} күні қаралған дүкен ұсыныстары. Түпнұсқа валюта сақталған; автоматты баға жаңартуы қосылмаған.`});}
await writeFile(new URL('dist/store-offers.json',root),JSON.stringify({updatedAt:date,preferredCity:'Astana',offers},null,2)+'\n');
await writeFile(dataPath,JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({offers:offers.length,retailConfigurations:retailers.length,total:data.laptops.length,photos:data.retail.photos,downloadFailures:imageFailures,stores:data.retail.stores,kztPrices:data.retail.kztPrices}));
