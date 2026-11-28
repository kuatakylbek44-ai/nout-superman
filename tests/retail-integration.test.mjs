import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLaptops, rankLaptops } from '../dist/catalog.js';
import { buildInfoContent } from '../dist/info-content.js';
import { createChatHandler, normalizeChatFilters } from '../server/chat.mjs';
import { createSuperman } from '../dist/superman-engine.js';

const retail = { id:'retail-kz', brand:'Example', name:'Retail 14', sourceKind:'retailer', cpu:'Intel Core i5', cpuFamily:'intel', ram:16, storage:512, price:350000, priceKind:'retail_snapshot', priceObservedAt:'2026-11-28', priceStore:'Example Store', priceCity:'Astana', purposes:['student'], sourceCondition:null };
const foreign = { ...retail, id:'retail-ru', name:'Retail RU', price:null, priceKind:'unknown', priceStore:null, priceCity:null };
const estimate = { ...retail, id:'manufacturer', sourceKind:'manufacturer', price:400000, priceKind:'estimate', priceObservedAt:null, priceStore:null, priceCity:null };
const archived = { ...retail, id:'archive', sourceKind:'archive', price:null, priceKind:'unknown', sourceCondition:'New' };
const models=[retail,foreign,estimate,archived];

test('retailer collection keeps unknown condition and foreign KZT price unknown',()=>{
  assert.deepEqual(filterLaptops(models,{sourceKind:'retailer',condition:'New'}),[]);
  assert.deepEqual(filterLaptops(models,{sourceKind:'retailer',condition:'unknown',maxPrice:500000}).map(l=>l.id),['retail-kz']);
  assert.ok(!rankLaptops(models,{budget:500000}).includes(foreign));
  assert.equal(foreign.price,null);
  assert.deepEqual(normalizeChatFilters({sourceKind:'retailer',condition:'unknown'}),{purpose:'all',maxPrice:0,brands:[],sourceKind:'retailer',condition:'unknown'});
});

test('catalog explanation distinguishes manufacturer, retailer and archived records',()=>{
  const html=buildInfoContent({laptops:models,updatedAt:'2026-11-28'},{storeOffers:[{id:'offer-kz'},{id:'offer-ru'}]}).html;
  assert.match(html,/өндіруші сипаттамаларымен іріктелген 1 конфигурация/);
  assert.match(html,/дүкендерден қосылған 2 конфигурация/);
  assert.match(html,/алынған 1 мұрағат конфигурациясы/);
  assert.match(html,/Дүкен бөлімінде 2 ұсыныс/);
  assert.match(html,/store-offers\.json\?v=retail-20261128/);
  assert.match(html,/Валюта айырбастау жасалмайды/);
});

test('remote AI receives snapshot provenance rather than calling a store quote an estimate',async()=>{
  let prompt;
  const handler=createChatHandler({catalog:models,env:{AI_API_KEY:'test',AI_MODEL:'test',AI_ALLOWED_ORIGINS:'https://example.test'},fetchImpl:async(_url,options)=>{
    prompt=JSON.parse(options.body).messages[0].content;
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Check the recorded date before buying.',recommendations:[]})}}]});
  }});
  const response=await handler(new Request('https://api.test/api/chat',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify({message:'Help me choose',locale:'en',filters:{sourceKind:'retailer',maxPrice:500000}})}));
  assert.equal(response.status,200);
  assert.match(prompt,/"priceKZT":350000/);
  assert.match(prompt,/"priceKind":"retail_snapshot"/);
  assert.match(prompt,/"priceObservedAt":"2026-11-28"/);
  assert.match(prompt,/"priceStore":"Example Store"/);
  assert.match(prompt,/NOT live store quotes/);
  assert.ok(!prompt.includes('Retail RU'));
  assert.ok(!prompt.includes('"id":"manufacturer"'));
});

test('local AI preserves snapshot date and excludes foreign-only offers from KZT budgets',async()=>{
  let prompt;
  const ai=createSuperman({getCatalog:()=>models,getFilters:()=>({sourceKind:'retailer',maxPrice:500000}),getLocale:()=> 'en',config:{mode:'browser'}},{
    gpu:{requestAdapter:async()=>({features:new Set(['shader-f16'])})},makeWorker:()=>({terminate(){}}),
    loadRuntime:async()=>({CreateWebWorkerMLCEngine:async()=>({chat:{completions:{create:async request=>{prompt=request.messages[0].content;return{choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Check the source date.',ids:[]})}}]};}}},interruptGenerate(){},resetChat:async()=>{},unload:async()=>{}})}),
  });
  await ai.loadModel();await ai.reply('Help me choose');await ai.unload();
  assert.match(prompt,/"priceKind":"retail_snapshot"/);
  assert.match(prompt,/"priceCity":"Astana"/);
  assert.match(prompt,/not free/);
  assert.ok(!prompt.includes('Retail RU'));
});
