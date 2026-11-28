# CIS retail snapshot — 2026-11-28

`cis-offers.json` contains **32 offers across four countries and four retailers**:

| Country | Retailer | Currency | Offers | Evidence |
| --- | --- | --- | ---: | --- |
| Belarus | [PLAYNGO](https://playngo.by/laptops) | BYN | 12 | Public HTML and its serialized initial product records, with exact product links and photographs |
| Uzbekistan | [Asaxiy](https://asaxiy.uz/ru/product/kompyutery-i-orgtehnika/noutbuki) | UZS | 6 | Individual product pages show price, article/model, specifications and stock |
| Kyrgyzstan | [Kivano](https://www.kivano.kg/noutbuki?brands=lenovo) | KGS | 8 | Category shows exact configuration, full price and stock label; product links resolved from the category |
| Russia | [M.Video](https://www.mvideo.ru/catalog/noutbuki-planshety-i-kompyutery) | RUB | 6 | Category and product pages show full Black Friday marketplace prices; Moscow context |

## Interpretation

- These are observations made during this research session, not a connected live inventory or automatic daily price feed. Web retrieval can use previously indexed pages; `observedAt` is our reading date, not a guarantee that a retailer updated its price that day.
- Every price remains in its original currency. No exchange rates or KZT conversions were invented. Instalment payments were not recorded as full prices.
- PLAYNGO's visible cards round to whole BYN; the supplied prices preserve the precise numeric value from the public page data. There are 435 products in its category, but this bounded sample contains the 12 records actually read.
- Asaxiy promotions are marked in `priceNote`; promotion expiry and checkout totals must be checked at the store. Six product pages explicitly report stock. The Lenovo 128 GB configuration uses UFS rather than SSD.
- Kivano's first five offers explicitly report stock. The other three say to check availability, so they retain `availability: "unknown"`. Several configuration pages timed out; the category itself supplies the observed price and specs. The `V15 GEN3 ITL` name is preserved as written by the retailer even though its naming is unusual for an i3-1315U.
- M.Video listings are marketplace offers. A basket button or displayed delivery estimate is not treated as proof of physical stock, so availability remains unknown. Full prices come from the category; the Range 17 and Genesis R17 product pages corroborated their amounts. The 911 Plus G3M XD specification was additionally corroborated by the same product ID on [Eldorado](https://www.eldorado.ru/products/404163005), while its price is the M.Video offer, not Eldorado's different amount.
- Screen resolution inconsistencies in the Range 17 title/description are not normalized into a claimed display specification. The Genesis R17 page did not establish its CPU, so `cpu` remains null. Missing GPU, weight, operating system and SKU fields remain null; no guessed exact hardware is added.
- The 14 supplied product image URLs come directly from the relevant retailer's page. They are not a license grant. Two other Asaxiy photo URLs returned 404 and were omitted.

## Access limits and exclusions

Asaxiy and Kivano rejected direct unauthenticated HTTP fetches with 403. Their public pages were read through the web tool instead; no login or bot checks were bypassed. Some M.Video/Kivano product fetches timed out. Citilink search results contained offers, but its opened page did not consistently expose product records/links, so no Citilink offer was included. No sufficiently verified 21vek or 5element product offer was obtained in this pass. Aggregators and old promotional PDFs were not used as retailer-price evidence.

This sample does not represent every laptop in the CIS or prove cross-border shipping to Kazakhstan. Availability and prices should be rechecked through each linked store before purchase.
