import json, re
from pathlib import Path
from urllib.parse import urljoin
from bs4 import BeautifulSoup

ROOT=Path(__file__).parent
CACHE=ROOT.parent/'.local'/'kz-source-snapshots'
DATE='2026-11-28'
offers=[]
def number(s):
    m=re.search(r'\d+(?:[.,]\d+)?',str(s or ''))
    return float(m[0].replace(',','.')) if m else None
def capacity(s):
    n=number(s)
    return int(n*1024 if re.search(r'TB|ТБ|Тб',str(s or '')) else n) if n else None
def normbrand(s):
    return {'Asus':'ASUS','Hp':'HP','ACER':'Acer','APPLE':'Apple','LENOVO':'Lenovo','HUAWEI':'Huawei','MSI':'MSI'}.get(s,s)
def base(store,key,name,brand,url,price,city,listing):
    return dict(id=f'{key}',store=store,seller=store,name=name,brand=normbrand(brand),modelPart=None,sku=None,cpu=None,ram=None,storage=None,screen=None,gpu=None,gpuType='unknown',weight=None,os=None,price=float(price),currency='KZT',country='KZ',city=city,sourceUrl=url,url=url,imageUrl=None,availability='unknown',observedAt=DATE,observationDate=DATE,evidenceType='page',evidenceUrl=listing,evidenceText='Published product price from retailer catalogue.',priceNote='Full displayed price; not the monthly installment. Price and stock may change.')
def graphics(o):
    if o['gpu']:
        o['gpuType']='discrete' if re.search(r'RTX|GTX|GeForce MX|Radeon RX',o['gpu'],re.I) else 'integrated'
    return o

# Sulpak: city-specific catalogue card facts and complete displayed purchase price.
listing='https://www.sulpak.kz/f/noutbuki/astana'
soup=BeautifulSoup((CACHE/'sulpak.html').read_text(encoding='utf8'),'html.parser')
assert 'Астане' in soup.title.get_text()
for card in soup.select('.product__item.tile-container'):
    if not card.get('data-code') or not number(card.get('data-price')): continue
    a=card.select_one('.product__item-name a')
    if not a: continue
    name=card['data-name']; url=urljoin(listing,a['href'])
    o=base('Sulpak','sulpak-'+card['data-code'],name,card['data-brand'],url,card['data-price'],'Астана',listing)
    o['sku']=card['data-code']
    desc=card.select_one('.product__item-description')
    props=dict(x.strip().split(':',1) for x in desc.get_text(' ',strip=True).split(' / ') if ':' in x) if desc else {}
    props={k.strip():v.strip() for k,v in props.items()}
    o['cpu']=props.get('Модель процессора')
    o['ram']=capacity(props.get('Объем оперативной памяти'))
    o['storage']=capacity(props.get('Тип и объем накопителя'))
    o['gpu']=props.get('Модель видеоадаптера')
    o['os']=props.get('Операционная система')
    m=re.search(r'(\d{2}(?:[.,]\d)?)\s*(?:\"|дюйм)',name)
    o['screen']=number(m[1]) if m else None
    # Explicit manufacturer part after final slash; retain title when code uncertain.
    tail=name.split(' / ')[-1]
    o['modelPart']=tail if re.search(r'\d',tail) and len(tail)<45 else None
    img=card.select_one('img[data-src],img[src]')
    if img:o['imageUrl']=img.get('data-src') or img.get('src')
    status=card.select_one('.product__item-showcase')
    status=status.get_text(' ',strip=True) if status else ''
    o['availability']='in_stock' if status in ['Есть в наличии','На витрине'] else 'out_of_stock' if 'Нет в наличии' in status else 'unknown'
    if status=='На витрине':o['priceNote']+=' Display unit listed.'
    o['evidenceText']=f"Price {int(o['price'])} KZT; {status or 'availability not stated'}; Astana catalogue."
    offers.append(graphics(o))

# Technodom SSR catalogue state: price is payment.price, not creditTerms.amount.
listing='https://www.technodom.kz/astana/catalog/noutbuki-i-komp-jutery/noutbuki-i-aksessuary/noutbuki'
d=json.loads((CACHE/'technodom-state.json').read_text(encoding='utf8'))['props']['pageProps']['initialState']
assert d['core']['currentCity']['title']=='Астана'
soup=BeautifulSoup((CACHE/'technodom.html').read_text(encoding='utf8'),'html.parser')
for item in d['productList']['items']:
    url=urljoin(listing,'/astana/p/'+item['uri'])
    # Ensure product URL occurs in observed page, rather than invent a route.
    href=next((a['href'] for a in soup.select('a[href]') if item['uri'] in a['href']),None)
    if not href:continue
    url=urljoin(listing,href)
    o=base('Technodom','technodom-'+item['sku'],item['title'],item['brand'],url,item['payment']['price'],'Астана',listing)
    o['sku']=item['sku']
    parts=re.findall(r'\(([^()]+)\)',item['title'])
    o['modelPart']=parts[-1] if parts else None
    props={v['title']:' '.join(x['value_ru'] for x in v.get('values',[])) for v in item.get('shortDescription',[])}
    cpu=' '.join(filter(None,[props.get('Линейка процессора'),props.get('Модель процессора')]))
    o['cpu']=cpu.replace('N100 N100','N100').replace('N150 N150','N150') or None
    o['ram']=capacity(props.get('Объем оперативной памяти, ГБ'))
    o['storage']=capacity(props.get('Объем SSD накопителя, ГБ'))
    o['screen']=number(props.get('Диагональ дисплея, дюйм'))
    o['gpu']=props.get('Модель видеокарты')
    o['os']=props.get('Операционная система')
    # Keep exact image URL actually present in HTML.
    image=next((img.get('src') for img in soup.select('img[src]') if item['images'] and item['images'][0] in img['src']),None)
    o['imageUrl']=image
    # An order/preorder CTA is not current stock. Same-day pickup is explicit stock evidence.
    o['availability']='in_stock' if str(item.get('pickupDate','')).startswith(DATE) and not item.get('isPreorder') else 'unknown'
    o['evidenceText']=f"Price {int(o['price'])} KZT; pickup {str(item.get('pickupDate') or 'not stated')[:10]}; Astana catalogue."
    if item.get('showcase'):o['priceNote']+=' Display unit listed.'
    offers.append(graphics(o))

# White Wind: catalogue microdata and descriptive spec fields, with explicit web price.
shop_cards=[]
for shop_brand in ['lenovo','asus']:
    soup=BeautifulSoup((CACHE/f'shop-astana-{shop_brand}.html').read_text(encoding='utf8'),'html.parser')
    assert 'Астане' in soup.title.get_text()
    for card in soup.select('.bx_catalog_item[data-product]'):
        card['data-evidence-url']=f'https://shop.kz/astana/offers/noutbuki/{shop_brand}/'
        shop_cards.append(card)
seen=set()
for card in shop_cards:
    listing=card['data-evidence-url']
    item=json.loads(card['data-product'])
    if str(item['item_id']) in seen:continue
    seen.add(str(item['item_id']))
    if not str(item.get('item_category','')).startswith('Ноутбуки') or not item.get('price'):continue
    link=card.select_one('link[itemprop=url]')
    if not link:continue
    url=urljoin(listing,link['href'])
    o=base('Белый Ветер (shop.kz)','shopkz-'+str(item['item_id']).replace('ЗКЗ','zakaz-'),item['item_name'],item['item_brand'],url,item['price'],'Астана',listing)
    o['sku']=str(item['item_id']);o['modelPart']=item.get('item_variant') or None
    o['imageUrl']=item.get('image')
    props={x.get_text(' ',strip=True).rstrip(':'):x.find_next_sibling(class_='bx_catalog_item_value').get_text(' ',strip=True) for x in card.select('.bx_catalog_item_prop') if x.find_next_sibling(class_='bx_catalog_item_value')}
    o['cpu']=' '.join(filter(None,[props.get('Процессор'),props.get('Модель процессора')])) or None
    o['ram']=capacity(props.get('Объем оперативной памяти, ГБ'))
    o['storage']=capacity(props.get('Твердотельный накопитель'))
    o['screen']=number(props.get('Диагональ экрана, дюйм'))
    o['gpu']=props.get('Модель дискретной видеокарты') or props.get('Дискретная графика') or props.get('Дискретный графический процессор') or props.get('Интегрированная в процессор графика')
    o['os']=props.get('Операционная система');o['weight']=number(props.get('Вес, кг'))
    # Some special-order cards supply hardware in the product title only.
    if not o['cpu']:
        m=re.search(r'(?:Ryzen (?:AI )?(?:MAX\+ |[3579] )\d+[A-Z]*|Core (?:Ultra [579]|i[3579]) \d+[A-Z]*)',o['name'])
        if m:o['cpu']=m[0]
    if not o['gpu']:
        m=re.search(r'RTX\s*\d{4}(?:\s*Ti)?',o['name'])
        if m:o['gpu']=m[0]
    if not o['ram'] or not o['storage']:
        m=re.search(r'(\d+)GB\s+(\d+(?:GB|TB))',o['name'])
        if m:
            o['ram']=o['ram'] or int(m[1]);o['storage']=o['storage'] or capacity(m[2])
    if not o['screen']:
        m=re.search(r'(\d{2}(?:[.,]\d)?)\s*\"',o['name'])
        if m:o['screen']=number(m[1])
    o['availability']='in_stock' if item.get('dimension3')=='available' else 'unknown'
    o['evidenceText']=f"Online price {int(o['price'])} KZT; retailer marks {item.get('dimension3','unknown')}; Astana catalogue."
    o['priceNote']='Internet-store price; retail-store price may differ. Astana catalogue; confirm branch stock. Not an installment.'
    offers.append(graphics(o))

# Kaspi shows seller offers in its search-index rendering, while direct HTML omits prices.
# Preserve that narrower evidence status rather than claiming direct seller verification.
url='https://kaspi.kz/shop/p/lenovo-ideapad-slim-3-15irh8-15-6-intel-core-i5-13420h-16-gb-ssd-512-gb-uhd-graphics-bez-os-83em0067rk-seryi-128976358/'
o=base('Kaspi.kz','kaspi-128976358-computerkz','Lenovo IdeaPad Slim 3 15IRH8 · 83EM0067RK','Lenovo',url,370403,'Алматы',url)
o.update(seller='Computer.kz',sku='128976358',modelPart='83EM0067RK',cpu='Intel Core i5-13420H',ram=16,storage=512,screen=15.6,gpu='Intel UHD Graphics',gpuType='integrated',weight=1.62,os='Без ОС',evidenceType='search',availability='unknown',sourceCrawledAt=DATE)
soup=BeautifulSoup((CACHE/'kaspi-128976358.html').read_text(encoding='utf8'),'html.parser')
img=soup.select_one('meta[property="og:image"]')
o['imageUrl']=img.get('content') if img else None
o['evidenceText']='Computer.kz seller offer: 370403 KZT. Search index rendered seller table; direct page omitted prices.'
o['priceNote']='Search-index seller price observed 2026-11-28, not directly reverified. Almaty page; Astana availability unverified. Not monthly 15434 KZT.'
offers.append(o)

assert len(offers)==len({o['id'] for o in offers})
assert all(o['price']>10000 and o['sourceUrl'].startswith('https:') for o in offers)
(ROOT/'kz-offers.json').write_text(json.dumps(offers,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
from collections import Counter
print(json.dumps({'offers':len(offers),'stores':dict(Counter(o['store'] for o in offers)),'cities':dict(Counter(str(o['city']) for o in offers))},ensure_ascii=False))
