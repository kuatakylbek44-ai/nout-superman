# Kazakhstan retailer observations

Observation date: **2026-11-28** (Asia/Qyzylorda). Output: `research/kz-offers.json`.

103 offers with complete displayed KZT purchase prices, across four stores/marketplaces:

| Source | Offers | City scope | Evidence |
| --- | ---: | --- | --- |
| [Sulpak Astana](https://www.sulpak.kz/f/noutbuki/astana) | 22 | Astana | Direct HTTP 200 HTML, product-card price, product link and specs |
| [Technodom Astana](https://www.technodom.kz/astana/catalog/noutbuki-i-komp-jutery/noutbuki-i-aksessuary/noutbuki) | 24 | Astana | Direct HTTP 200 HTML and its public server-rendered state; `currentCity.title = Астана` |
| [White Wind Lenovo Astana](https://shop.kz/astana/offers/noutbuki/lenovo/), [ASUS Astana](https://shop.kz/astana/offers/noutbuki/asus/) | 56 | Astana | Direct HTTP 200 HTML product microdata and visible specifications; 28 products per category |
| [Kaspi Lenovo 83EM0067RK](https://kaspi.kz/shop/p/lenovo-ideapad-slim-3-15irh8-15-6-intel-core-i5-13420h-16-gb-ssd-512-gb-uhd-graphics-bez-os-83em0067rk-seryi-128976358/) | 1 | Almaty page | Search index seller table, crawled today; seller Computer.kz, total 370403 KZT |

Kaspi's direct product HTML and web-open output supplied specifications but omitted seller prices. A targeted indexed search exposed the seller table. This entry deliberately has `evidenceType: search`, `availability: unknown`, and an explicit note that the price was not directly reverified. It must not be described as Astana availability. Its monthly payment (15434 KZT) is not the purchase price.

For other stores, `evidenceType: page` means public HTML was fetched on the observation date. The dataset does not use the search engine's older cached catalogue prices. Product URL and image URL were copied from the returned page, not invented. Technodom uses `payment.price`; White Wind uses its Internet-store price, which can differ from physical-store price. Sulpak uses the displayed current `data-price`, not the crossed-out old price. Cashback and monthly installment amounts are excluded.

Availability describes only the observed retailer catalogue: Sulpak's explicit stock/showroom labels, Technodom's same-day Astana pickup date, and White Wind's `dimension3: available`. It is not a guarantee of physical stock at every branch. Prices and stock can change after this observation. The catalogue is a sampled snapshot, not all Kazakhstan laptops, and does not refresh automatically.

All 103 entries include CPU, RAM, storage, price, product URL and real image URL. Thirteen screen sizes and eight GPU values remain null where catalogue evidence is insufficient. No unknown values were filled using another configuration. Product part numbers and retailer SKUs remain separate. Some White Wind items use special-order SKUs beginning `ЗКЗ`; their stable offer IDs transliterate that prefix to `zakaz-`, while the original SKU is retained.

## Collection limits

- Mechta direct category access returned HTTP 403 with a challenge; no attempt was made to bypass it and no Mechta prices were added.
- Kaspi Astana category could not be read with the web tool. The single verified indexed Kaspi offer remains scoped to its Almaty page.
- Full HTML snapshots are kept only under ignored `.local/kz-source-snapshots/`; do not publish them. `research/extract-kz.py` reproduces extraction from those snapshots (requires Python `beautifulsoup4`).
- Retailer photographs remain owned by their respective rights holders. Their source URLs establish provenance, not a blanket reuse license.

The entries contain product facts and short evidence notes only; retailer marketing prose, reviews and full descriptions are not republished.
