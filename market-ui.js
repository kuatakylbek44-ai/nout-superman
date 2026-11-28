import { MARKETS, filterMarketOffers, formatOfferPrice } from './market.js?v=retail-20261128';
import { localized, getLanguage } from './i18n.js?v=retail-20261128';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? esc(u.href) : '#'; } catch { return '#'; } };
const names = {KZ:['Қазақстан','Казахстан','Kazakhstan'],RU:['Ресей','Россия','Russia'],BY:['Беларусь','Беларусь','Belarus'],UZ:['Өзбекстан','Узбекистан','Uzbekistan'],KG:['Қырғызстан','Кыргызстан','Kyrgyzstan']};
const countryName = code => names[code] ? localized(...names[code]) : code;
const locale = () => ({kk:'kk-KZ',ru:'ru-RU',en:'en-US'}[getLanguage()]);
const L = localized;

export function offerSourceLabel(offer) {
  return `${offer.store}${offer.seller && offer.seller!==offer.store ? ' · '+offer.seller : ''}`;
}
export function offerStatus(offer) {
  if(/Display unit/i.test(offer.priceNote||'')) return L('Витрина үлгісі','Витринный образец','Display unit');
  if(offer.availability==='out_of_stock') return L('Қоймада жоқ','Нет в наличии','Out of stock');
  if(offer.availability==='in_stock') return L('Дереккөзде бар деп көрсетілген','Указано в наличии в источнике','Listed in stock by source');
  return L('Қолда бар-жоғын нақтылау керек','Наличие нужно уточнить','Confirm availability');
}
export function offerLocation(offer) {
  return `${countryName(offer.country)} · ${offer.city || L('қала көрсетілмеген','город не указан','city not specified')}`;
}
function priceNote(offer) {
  if(offer.priceNoteI18n?.[getLanguage()]) return offer.priceNoteI18n[getLanguage()];
  if(offer.evidenceType==='search') return L('Бұл баға іздеу индексіндегі сатушы кестесінен алынған, дүкен бетінде тікелей қайта расталмаған. Алматыға қатысты; Астанаға жеткізуді нақтыла.','Цена взята из таблицы продавцов в поисковом индексе и не подтверждена повторно на странице магазина. Относится к Алматы; уточни доставку в Астану.','This seller price comes from a search-index snapshot and was not directly reverified on the store page. It is for Almaty; confirm Astana delivery.');
  const note=offer.priceNote||'';
  if(/round to whole BYN/i.test(note)) return L('Сайттың ашық дерегіндегі BYN сомасы. Дүкеннің каталог карточкасы бүтін рубльге дөңгелектеуі мүмкін.','Сумма в BYN из открытых данных страницы. Карточка каталога магазина может округлять её до целого рубля.','BYN amount from public page data. Store category cards may round it to whole rubles.');
  if(/Internet-store price/i.test(note)) return L('Интернет-дүкен бағасы. Сауда залындағы баға өзгеше болуы мүмкін. Астанадағы нақты филиалдың қорын тексер.','Цена интернет-магазина. В торговом зале она может отличаться. Уточни остаток в нужном филиале Астаны.','Online-store price; physical-store pricing may differ. Confirm stock at your Astana branch.');
  if(/128 GB UFS/i.test(note)) return L('Акциялық толық баға. Бұл нұсқада 128 ГБ UFS жинақтауыш бар; SSD емес.','Полная акционная цена. В этой версии накопитель 128 ГБ UFS, не SSD.','Full promotional price. This configuration has 128 GB UFS storage, not SSD.');
  if(/timed out/i.test(note)) return L('Дүкен каталогынан алынған баға. Өнімнің кейбір мәлімет беттері ашылмады; конфигурация мен қорды нақтыла.','Цена из каталога магазина. Некоторые страницы товара не открылись; уточни комплектацию и наличие.','Retailer category snapshot. Some product pages could not load; confirm configuration and stock.');
  if(/promotional|Black Friday/i.test(note)) return L('Акциялық толық баға, ай сайынғы төлем емес. Акция шарты, қолжетімділік пен жеткізуді дүкеннен тексер.','Полная акционная цена, не ежемесячный платёж. Условия акции, наличие и доставку уточни в магазине.','Full promotional price, not a monthly payment. Confirm promotion terms, availability and delivery at the store.');
  return L('Дүкен жариялаған толық баға, ай сайынғы бөліп төлеу сомасы емес. Баға мен қор өзгеруі мүмкін.','Полная опубликованная цена, не ежемесячный платёж. Цена и остатки могут измениться.','Published full price, not a monthly installment. Prices and stock may change.');
}
export function renderStoreOffers(laptop, offers = []) {
  const matched=offers.filter(o=>o.laptopId===laptop.id);
  if(!matched.length) return '';
  return `<section class="detail-store-offers"><h3>${L('Дүкен ұсыныстары','Предложения магазинов','Store offers')}</h3><p class="market-note">${L('Баға — дереккөзден алынған сәттік мәлімет. Қор мен жеткізуді дүкеннен нақтыла.','Цена — снимок данных источника. Наличие и доставку уточни в магазине.','Prices are source snapshots. Confirm stock and delivery with the store.')}</p>${matched.map(o=>`<div class="store-offer-row"><div><strong>${esc(offerSourceLabel(o))}</strong><small>${esc(offerLocation(o))}</small><small>${esc(offerStatus(o))} · ${esc(o.observedAt)}</small><small>${esc(priceNote(o))}</small></div><div><strong>${esc(formatOfferPrice(o,locale()))}</strong><a href="${link(o.url||o.sourceUrl)}" target="_blank" rel="noopener noreferrer">${L('Дүкенде қарау','Посмотреть в магазине','View at store')}</a></div></div>`).join('')}</section>`;
}

export function initMarket({getCatalog,getOffers,getStatus=()=> 'loaded',onRetry=()=>{}}) {
  const root=document.querySelector('#market');
  if(!root) return;
  let state={country:'KZ',store:'all',brand:'all',query:'',city:'Astana',purpose:'all',minRam:0,gpuType:'all',maxPrice:null,sort:'price-asc'};
  let visible=6,initialized=false;
  const select=(id,label,options,value)=>`<label class="market-field"><span>${label}</span><select id="${id}">${options.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  function render(){
    const offers=getOffers();
    const catalog=getCatalog();
    const countries=Object.keys(MARKETS).filter(c=>offers.some(o=>o.country===c));
    if(!offers.length){const failed=getStatus()==='error';root.innerHTML=`<div class="market-heading"><h2>${L('Дүкендердегі бағалар','Цены в магазинах','Store prices')}</h2><p role="status">${failed?L('Бағалар жүктелмеді. Қайта жүктеп көр.','Цены не загрузились. Попробуй ещё раз.','Prices could not load. Please try again.'):getStatus()==='loading'?L('Ұсыныстар жүктелуде…','Предложения загружаются…','Loading offers…'):L('Әзірге дүкен ұсынысы жоқ.','Пока нет предложений магазинов.','No store offers yet.')}</p>${failed?`<button class="button secondary" data-market-retry>${L('Қайта жүктеу','Повторить','Retry')}</button>`:''}</div>`;return;}
    if(!initialized){initialized=true;if(!offers.some(o=>o.country==='KZ'&&/астана|astana/i.test(o.city||'')))state.city='all';}
    const regional=offers.filter(o=>o.country===state.country);
    const stores=[...new Set(regional.map(o=>o.store))].sort();
    const brands=[...new Set(regional.map(o=>o.brand))].sort();
    const result=filterMarketOffers(offers,state);
    const currency=MARKETS[state.country].currency;
    const countLabel=L(`${offers.length} ұсыныс · ${new Set(offers.map(o=>o.store)).size} дүкен · ${countries.length} ел`,`${offers.length} предложений · ${new Set(offers.map(o=>o.store)).size} магазинов · ${countries.length} стран`,`${offers.length} offers · ${new Set(offers.map(o=>o.store)).size} stores · ${countries.length} countries`);
    root.innerHTML=`<div class="market-heading"><div><span class="section-kicker">ASTANA · KAZAKHSTAN · CIS</span><h2>${L('Бағаны біл. Дүкенді таңда.','Узнай цену. Выбери магазин.','Know the price. Choose your store.')}</h2><p>${countLabel}</p></div><a class="market-download" href="store-offers.json?v=retail-20261128" download="nout-store-offers.json">${L('Бағалар базасы · JSON','База цен · JSON','Price data · JSON')}</a></div>
      <div class="market-countries" role="group" aria-label="${L('Елді таңдау','Выбор страны','Choose country')}">${countries.map(c=>`<button type="button" data-market-country="${c}" aria-pressed="${state.country===c}"><span>${c}</span>${countryName(c)}<small>${MARKETS[c].currency}</small></button>`).join('')}</div>
      <p class="market-note">${L('Дүкен бағалары мен қолжетімділігі төмендегі күндерге қатысты. Бұл автоматты жаңаратын таспа емес. Басқа елден жеткізу мен кеден шығыны бағаға қосылмаған.','Цены и наличие относятся к указанным ниже датам. Автообновления нет. Доставка из другой страны и таможенные расходы не включены.','Prices and availability are snapshots from the dates below, not an automatic live feed. International delivery and customs charges are not included.')}</p>
      <div class="market-controls"><label class="market-field market-search"><span>${L('Іздеу','Поиск','Search')}</span><input id="market-query" type="search" value="${esc(state.query)}" placeholder="${L('Модель, SKU немесе процессор','Модель, SKU или процессор','Model, SKU or processor')}"></label>
      ${select('market-store',L('Дүкен','Магазин','Store'),[['all',L('Барлық дүкен','Все магазины','All stores')],...stores.map(s=>[s,s])],state.store)}
      ${select('market-brand',L('Бренд','Бренд','Brand'),[['all',L('Барлық бренд','Все бренды','All brands')],...brands.map(b=>[b,b])],state.brand)}
      ${state.country==='KZ'?select('market-city',L('Қала','Город','City'),[['Astana',L('Тек Астана','Только Астана','Astana only')],['all',L('Барлық қала / белгісіз','Все города / не указан','All cities / unspecified')]],state.city):''}
      <label class="market-field"><span>${L('Бюджет шегі','Максимальная цена','Maximum price')} · ${currency}</span><input id="market-budget" type="number" min="1" step="any" value="${state.maxPrice??''}" placeholder="${L('Шектеусіз','Без ограничений','No limit')}"></label>
      ${select('market-ram','RAM',[[0,L('Кез келген','Любая','Any')],[8,'8 GB+'],[16,'16 GB+'],[32,'32 GB+']],state.minRam)}
      ${select('market-purpose',L('Мақсаты','Для чего','Use case'),[['all',L('Барлығы','Все','All')],['student',L('Оқуға','Для учёбы','Study')],['developer',L('Код жазуға','Для разработки','Coding')],['office',L('Жұмысқа','Для работы','Work')],['gaming',L('Ойынға','Для игр','Gaming')],['creative',L('Күрделі жұмысқа','Творческие задачи','Creative work')]],state.purpose)}
      ${select('market-sort',L('Реттеу','Порядок','Sort'),[['price-asc',L('Арзаны алдымен','Сначала дешевле','Price: low to high')],['price-desc',L('Қымбаты алдымен','Сначала дороже','Price: high to low')],['name',L('Атауы бойынша','По названию','Name')]],state.sort)}</div>
      <div class="market-results"><p role="status" aria-live="polite">${L(`${result.length} дүкен ұсынысы`,`${result.length} предложений магазинов`,`${result.length} store offers`)}</p><button type="button" data-market-reset>${L('Сүзгілерді тазалау','Сбросить фильтры','Reset filters')}</button></div>
      <div class="market-grid">${result.slice(0,visible).map(o=>card(o,catalog)).join('') || `<div class="market-empty">${L('Бұл шарттарға сай ұсыныс жоқ. Қаланы немесе бюджетті өзгертіп көр.','Нет предложений по этим условиям. Измени город или бюджет.','No matching offers. Try changing the city or budget.')}</div>`}</div>
      ${result.length>visible?`<button class="button secondary market-more" type="button" data-market-more>${L('Тағы 6 ұсыныс','Ещё 6 предложений','6 more offers')}</button>`:''}`;
  }
  function card(o,catalog){
    const laptop=catalog.laptops.find(l=>l.id===o.laptopId);
    const photo=laptop?.image||'assets/photo-unavailable.svg';
    const indexed=o.evidenceType==='search';
    const facts=[o.cpu,o.ram?`${o.ram} GB RAM`:null,o.storage?`${o.storage} GB`:null,o.gpu].filter(Boolean);
    return `<article class="market-card"><div class="market-photo"><img src="${esc(photo)}" alt="${esc(laptop?.image?o.name:L('Фото әзірге жоқ','Фото пока нет','Photo unavailable'))}" loading="lazy" width="320" height="180"><span class="market-store-badge">${esc(o.store)}</span></div><div class="market-card-body"><p class="market-location">${esc(offerLocation(o))}</p><h3>${esc(laptop?.name||o.name)}</h3><p class="market-specs">${facts.map(esc).join(' · ')||L('Сипаттамаларды дүкеннен қара','Характеристики на сайте магазина','See store for specifications')}</p><strong class="market-price">${esc(formatOfferPrice(o,locale()))}</strong><p class="market-status ${o.availability==='out_of_stock'?'unavailable':''}">${esc(offerStatus(o))}</p>${o.seller?`<p class="market-meta">${L('Сатушы','Продавец','Seller')}: ${esc(o.seller)}</p>`:''}<p class="market-meta">${indexed?L('Іздеу индексіндегі дерек','Данные поискового индекса','Search-index snapshot'):L('Дерек қаралды','Данные просмотрены','Source observed')}: ${esc(o.observedAt)}</p><details class="market-source"><summary>${L('Баға туралы','О цене','Price details')}</summary><p>${esc(priceNote(o))}</p>${o.sku?`<p>SKU: ${esc(o.sku)}</p>`:''}</details><div class="market-card-actions"><a href="${link(o.url||o.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="button primary">${L('Дүкенде қарау','В магазин','View store')}</a><button class="button secondary" data-action="detail" data-id="${esc(o.laptopId)}">${L('Сипаттамалар','Характеристики','Specifications')}</button></div></div></article>`;
  }
  root.addEventListener('click',e=>{
    if(e.target.closest('[data-market-retry]'))onRetry();
    const country=e.target.closest('[data-market-country]');
    if(country){state={...state,country:country.dataset.marketCountry,city:country.dataset.marketCountry==='KZ'?'Astana':'all',store:'all',brand:'all',maxPrice:null};visible=6;render();}
    if(e.target.closest('[data-market-more]')){visible+=6;render();}
    if(e.target.closest('[data-market-reset]')){state={...state,store:'all',brand:'all',query:'',city:state.country==='KZ'?'Astana':'all',purpose:'all',minRam:0,maxPrice:null,sort:'price-asc'};visible=6;render();}
  });
  const controls={'market-query':'query','market-store':'store','market-brand':'brand','market-city':'city','market-budget':'maxPrice','market-ram':'minRam','market-purpose':'purpose','market-sort':'sort'};
  let inputTimer;
  root.addEventListener('input',e=>{
    const id=e.target.id;
    if(!['market-query','market-budget'].includes(id))return;
    state[controls[id]]=id==='market-budget'?Number(e.target.value)||null:e.target.value;
    visible=6;clearTimeout(inputTimer);
    inputTimer=setTimeout(()=>{
      const focused=document.activeElement?.id===id;
      const start=id==='market-query'?document.activeElement?.selectionStart:null;
      render();
      if(focused){const input=document.getElementById(id);input.focus({preventScroll:true});if(start!==null)input.setSelectionRange(start,start);}
    },220);
  });
  root.addEventListener('change',e=>{const key=controls[e.target.id];if(!key)return;state[key]=['maxPrice','minRam'].includes(key)?Number(e.target.value)||null:e.target.value;visible=6;render();});
  root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='market-query'){e.preventDefault();e.target.dispatchEvent(new Event('change',{bubbles:true}));}});
  document.addEventListener('nout:catalog',render);
  document.addEventListener('nout:language',render);
  render();
  return {render};
}
