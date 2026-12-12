import test from 'node:test';
import assert from 'node:assert/strict';
import {stage} from './fixtures/staging.js';

const route='/api/reference-rates';
const service='https://www.bi.go.id/biwebservice/wskursbi.asmx/';
const today='2026-11-22',lastPublished='2026-11-20';
const atNoon=Date.parse(today+'T12:00:00+07:00');

function quote(currency,buy,sell,date=lastPublished,unit=1) {
  return `<Table id="Table1">
    <nil_subkurslokal>${unit}.00</nil_subkurslokal>
    <beli_subkurslokal>${buy}</beli_subkurslokal>
    <jual_subkurslokal>${sell}</jual_subkurslokal>
    <tgl_subkurslokal>${date}T00:00:00+07:00</tgl_subkurslokal>
    <mts_subkurslokal>${currency}  </mts_subkurslokal>
  </Table>`;
}

function feed(...rows) {
  return new Response(`<DataSet xmlns="http://tempuri.org/"><NewDataSet>${rows.join('')}</NewDataSet></DataSet>`,
    {headers:{'Content-Type':'text/xml; charset=utf-8'}});
}

test('the invited account sees the last published BI day with rates per unit, including on weekends',async t=>{
  t.mock.timers.enable({apis:['Date'],now:atNoon});
  const {owner,pin,request}=await stage(t);
  const upstream=t.mock.method(globalThis,'fetch',async(address,options)=>{
    assert.equal(Object.hasOwn(options.headers,'Cookie'),false);
    assert.equal(options.redirect,'manual');
    if(address===service+'getSubKursLokal1')return feed(quote('VND','0.70','0.71'));
    assert.equal(address,service+'getSubKursLokal2?tgl='+lastPublished);
    return feed(quote('SGD','14000','14100'),quote('EUR','19850','20020'),quote('USD','1810000','1830000',lastPublished,100),
      quote('USD','999','1000','2026-11-19'));
  });
  assert.equal((await request(route,null)).status,401);
  assert.equal((await request(route,pin)).status,403);
  assert.equal((await request(route,owner,{},{})).status,405);
  assert.equal((await request(route,owner,undefined,{isStage:false})).status,404);
  assert.equal(upstream.mock.callCount(),0);
  const result=await request(route,owner);
  assert.equal(result.status,200);
  assert.equal(result.cacheControl,'no-store');
  assert.equal(upstream.mock.callCount(),2);
  assert.deepEqual(result.body,{date:lastPublished,today,rates:[
    {currency:'USD',buy:18100,sell:18300},{currency:'SGD',buy:14000,sell:14100},{currency:'EUR',buy:19850,sell:20020},
  ]});
});

test('incomplete or future market data returns an explicit unavailable state',async t=>{
  t.mock.timers.enable({apis:['Date'],now:atNoon});
  const {owner,request}=await stage(t);
  const upstream=t.mock.method(globalThis,'fetch',async address=>address.endsWith('Lokal1')
    ?feed(quote('USD','18100','18300')):feed(quote('USD','18100','18300')));
  const incomplete=await request(route,owner);
  assert.equal(incomplete.status,503);
  assert.equal(incomplete.body.rates,undefined);
  assert.equal(upstream.mock.callCount(),2);
  upstream.mock.mockImplementation(async()=>feed(quote('VND','0.70','0.71','2026-11-23')));
  assert.equal((await request(route,owner)).status,503);
  assert.equal(upstream.mock.callCount(),3);
  upstream.mock.mockImplementation(async()=>new Response('x'.repeat(70_000),{headers:{'Content-Type':'text/xml'}}));
  assert.equal((await request(route,owner)).status,503);
  assert.equal(upstream.mock.callCount(),4);
  upstream.mock.mockImplementation(async()=>Response.redirect('https://example.test/',302));
  assert.equal((await request(route,owner)).status,503);
  assert.equal(upstream.mock.callCount(),5);
});
