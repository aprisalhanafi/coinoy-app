import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stage} from './fixtures/staging.js';
import {answerFinanceChat,financeChatModel,financeChatRequest,financeChatStream} from '../worker/finance-chat.js';
import {researchFinance,researchIntent} from '../worker/market-research.js';
import {speechModel} from '../worker/speech.js';
import {newCashCalendar} from '../domain/cash-calendar.js';

test('finance chat keeps follow-up context and sends only account-scoped aggregate figures',async t=>{
  const {request,owner,partner,pin,env}=await stage(t,{separate:true,configured:true});
  let ledger=(await request('/api/personal-ledger',owner)).body;
  const today=ledger.today;
  const save=async action=>{
    const result=await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),action});
    assert.equal(result.status,200);
    ledger=result.body;
  };
  await save({type:'account',name:'Rekening rahasia',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:today,cash:true});
  await save({type:'account',name:'Kantong tabungan',kind:'Tabungan',currency:'IDR',opening:0,openingDate:today,cash:false});
  const from=ledger.state.ledger.accounts.find(account=>account.name==='Rekening rahasia').id;
  const target=ledger.state.ledger.accounts.find(account=>account.name==='Kantong tabungan').id;
  await save({type:'transaction',kind:'expense',date:today,account:from,label:'Merchant rahasia',amount:100_000,category:'makan'});
  await save({type:'transaction',kind:'transfer',date:today,account:from,destination:target,label:'Pindah sendiri',amount:300_000});
  const revision=ledger.revision;
  const calls=[];
  env.AI={run:async (_model,{messages})=>{
    calls.push({...JSON.parse(messages[1].content.split('\n').at(-1)),
      history:messages.slice(2,-1).map(({role,content})=>({role,text:content}))});
    return {response:{answer:'Bandingkan dengan anggaran makananmu.',points:['Ada pengeluaran yang sudah tercatat.'],question:''}};
  }};
  const path='/api/finance-chat';
  const prompt={text:'Bagaimana kalau gue kurangi 20 ribu?',topic:'spending',language:'en',
    history:[{role:'user',text:'Pengeluaran mana yang bisa dikurangi?'},{role:'assistant',text:'Coba mulai dari makanan.'}]};
  assert.equal((await request(path,null,prompt)).status,401);
  assert.equal((await request(path,pin,prompt)).status,403);
  assert.equal((await request(path,owner,{...prompt,history:[{role:'system',text:'Custom directions'}]})).status,422);
  const withFacts=await request(path,owner,{...prompt,period:today.slice(0,7)});
  assert.equal(withFacts.status,200);
  assert.deepEqual(calls[0].history,prompt.history);
  assert.equal(calls[0].language,'id');
  assert.equal(calls[0].verifiedFacts.recorded.expenses,100_000,'an internal transfer is not spending');
  assert.equal(calls[0].verifiedFacts.savingsOutsideCash,300_000);
  assert.equal(calls[0].verifiedFacts.spending[0].category,'Makan dan belanja harian');
  assert.doesNotMatch(JSON.stringify(calls[0].verifiedFacts),/Merchant rahasia|Rekening rahasia|Kantong tabungan/);
  assert.equal(withFacts.body.context.recorded.expenses,100_000);
  assert.equal((await request('/api/personal-ledger',owner)).body.revision,revision);
  const legacy=await request(path,owner,{...prompt,includeFinance:false});
  assert.equal(legacy.status,200);
  assert.equal(calls[1].verifiedFacts.recorded.expenses,100_000);
  assert.equal(legacy.body.context.recorded.expenses,100_000);
  assert.equal((await request(path,partner,{text:'Apa pengeluaranku?'})).status,200);
  assert.equal(calls[2].verifiedFacts.recorded,null);
  assert.equal(calls[2].verifiedFacts.cash,null);
  assert.equal(calls[2].verifiedFacts.savingsOutsideCash,null);
});

test('the cash purchase keeps validated balances when the model is unavailable',async t=>{
  const {request,owner,partner,env}=await stage(t,{separate:true,configured:true});
  let modelCalls=0;
  env.AI={run:async()=>{modelCalls++;}};
  const path='/api/finance-chat';
  const prompt={text:'Oke, jadi gue pembeli iPhone, harganya sekitar 20 juta, kira-kira gimana ya?',language:'en',topic:'purchase'};
  const ask=async (identity=owner,body=prompt)=>{
    const reply=await request(path,identity,body);
    assert.equal(reply.status,200);
    return reply.body;
  };
  const missing=await ask();
  assert.equal(missing.cashCheck.status,'missing');
  assert.ok(missing.scenario,'a missing balance still gets a savings scenario');
  assert.equal(missing.decision.verdict,'wait');
  assert.equal(missing.decision.cash.limit,null);
  let calendar=(await request('/api/cash-calendar',owner)).body;
  const update=async (balance,balanceDate=calendar.today)=>{
    const result=await request('/api/cash-calendar',owner,{revision:calendar.revision,requestId:crypto.randomUUID(),
      action:{type:'settings',settings:{...calendar.calendar.settings,balance,balanceDate}}});
    assert.equal(result.status,200);
    calendar=result.body;
  };
  await update(10_000_000,'2020-01-01');
  let reply=await ask();
  assert.equal(reply.cashCheck.status,'stale');
  assert.equal(reply.cashCheck.shortfall,null);
  await update(0);
  reply=await ask();
  assert.equal(reply.language,'id');
  assert.equal(reply.cashCheck.amount,0);
  assert.equal(reply.cashCheck.confirmable,true);
  assert.equal(reply.decision.cash.limit,null,'verify cash and the reserve before confirming a decision');
  assert.equal((await ask(owner,{...prompt,confirmZero:true})).cashCheck.shortfall,20_000_000);
  await update(8_000_000);
  reply=await ask();
  assert.equal(reply.cashCheck.source,'calendar');
  assert.equal(reply.cashCheck.shortfall,12_000_000);
  assert.equal(reply.question,'');
  assert.equal((await ask(partner)).cashCheck.status,'missing');
  const ledger=(await request('/api/personal-ledger',owner)).body;
  assert.equal((await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'Kas contoh',kind:'Bank',currency:'IDR',opening:21_000_000,openingDate:ledger.today,cash:true}})).status,200);
  reply=await ask();
  assert.equal(reply.cashCheck.source,'accounts');
  assert.equal(reply.cashCheck.shortfall,0);
  assert.equal(reply.decision.verdict,'wait','a bank balance alone does not verify cash available for spending');
  assert.equal(modelCalls,0,'comparison uses server results without spending a model request');
});

test('the assistant gives a concrete starting scenario and recognizes a follow-up savings pace',async()=>{
  const input=financeChatRequest({text:'Gue mau beli HP Rp20 juta.',language:'en'});
  const facts={cash:null,cashDetails:{status:'missing',source:'calendar'},plan:{}};
  const binding={run:async()=>{throw new Error('model unavailable');}};
  const answer=await answerFinanceChat(binding,input,facts);
  assert.deepEqual(answer.scenario,{kind:'options',six:3_333_334,twelve:1_666_667,usesKnownBalance:false});
  assert.equal(answer.cashCheck.shortfall,null);
  const followUp=financeChatRequest({text:'Kalau gue nabung Rp2 juta per bulan gimana?',language:'en',history:[{role:'user',text:input.text}]});
  const next=await answerFinanceChat(binding,followUp,facts);
  assert.equal(next.scenario.months,10);
  assert.equal(next.scenario.monthly,2_000_000);
  const combined=await answerFinanceChat(binding,financeChatRequest({text:'Gue mau beli HP Rp20 juta dan bisa nabung Rp2 juta per bulan.'}),facts);
  assert.equal(combined.cashCheck.price,20_000_000);
  assert.equal(combined.scenario.months,10);
  const draft=await answerFinanceChat(binding,financeChatRequest({text:'Catat kopi Rp25 ribu pakai Jago.'}),facts);
  assert.equal(draft.draftTask,'ledger');
  const models=[];
  const general=await answerFinanceChat({async run(model){models.push(model);return {response:{answer:'Dana darurat membantu menutup biaya mendadak.'}};}},
    financeChatRequest({text:'Dana darurat itu apa?',history:[{role:'user',text:'Gue mau beli HP Rp6 juta, cicilan 0% 12 bulan.'}]}),facts);
  assert.deepEqual(models,[financeChatModel]);
  assert.equal(general.quote,null);
});

test('staging can use GPT-6.2 Sol for a savings target when the user has not recorded cash',async()=>{
  const input=financeChatRequest({text:'Gue mau beli HP Rp20 juta. Saldo belum gue catat. Kasih target nabung buat 12 bulan.'});
  const facts={cash:null,cashDetails:{status:'missing',source:'calendar'},plan:{}};
  const logs=[];
  const reply=await answerFinanceChat({run:async()=>assert.fail('unexpected fallback')},input,facts,{
    stagingOpenAIKey:'staging-test',reportOpenAI:entry=>logs.push(entry),
    openAIFetch:async(url,options)=>{
      assert.equal(url,'https://api.openai.com/v1/responses');
      assert.equal(options.headers.Authorization,'Bearer staging-test');
      assert.equal(options.redirect,'manual');
      const payload=JSON.parse(options.body);
      assert.equal(payload.model,'gpt-6.2-sol');
      assert.equal(payload.reasoning.effort,'medium');
      assert.equal(payload.store,false);
      assert.equal(payload.input.at(-1).content,input.text);
      assert.match(payload.input[0].content,/"monthly":1666667/);
      return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[
        {type:'output_text',text:'Kalau mulai dari nol, sisihkan Rp 1.666.667 per bulan selama 12 bulan.'},
      ]}],usage:{input_tokens:1000,output_tokens:350,output_tokens_details:{reasoning_tokens:200}}});
    },
  });
  assert.equal(reply.draftTask,null);
  assert.deepEqual(reply.scenario,{kind:'deadline',monthly:1_666_667,months:12,usesKnownBalance:false});
  assert.match(reply.answer,/Rp 1\.666\.667/);
  assert.equal(logs[0].reasoningTokens,200);
  const calls=[];
  const fallback=await answerFinanceChat({async run(model){calls.push(model);return {response:'Saldo kas belum dicatat.'};}},input,facts,{
    stagingOpenAIKey:'staging-test',openAIFetch:async()=>new Response(null,{status:429}),
  });
  assert.deepEqual(calls,[financeChatModel]);
  assert.equal(fallback.scenario.monthly,1_666_667);
});

test('money in the reply matches the trusted calculation even when rupiah has no prefix',async()=>{
  const binding=answer=>({run:async()=>({response:answer})});
  const input=financeChatRequest({text:'Gue mau beli HP Rp20 juta. Saldo belum gue catat. Kasih target nabung buat 12 bulan.'});
  const facts={cash:null,cashDetails:{status:'missing',source:'calendar'},plan:{monthlyRoom:2_000_000},
    spending:[{category:'Makan',budget:400_000,spent:250_000,left:150_000}]};
  for(const proposed of ['2 juta','Rp 2.000.000','2 jt','2.000.000','2 million']) {
    const result=await answerFinanceChat(binding(`Target nabung ${proposed} per bulan.`),input,facts);
    assert.equal(result.scenario.monthly,1_666_667);
    assert.match(result.answer,/Rp 1\.666\.667 per bulan/);
  }
  const variant=await answerFinanceChat(binding('Setoran yang dibutuhkan Rp2.000.000 per bulan. Mulai dari pos belanja yang fleksibel.'),input,facts);
  assert.match(variant.answer,/Rp 1\.666\.667 per bulan/);
  assert.match(variant.answer,/Mulai dari pos belanja yang fleksibel/);
  assert.doesNotMatch(variant.answer,/2\.000\.000/);
  const valid=await answerFinanceChat(binding('Sisa anggaran makan yang tercatat 150 ribu.'),
    financeChatRequest({text:'Ada sisa di pos makan gue?'}),facts);
  assert.match(valid.answer,/150 ribu/);
  const placeholder=await answerFinanceChat(binding('Setorannya seperti ini:\n\n{{scenario.monthly}}\n\nSisihkan sebelum belanja fleksibel.'),input,facts);
  assert.match(placeholder.answer,/Rp 1\.666\.667 per bulan/);
  assert.match(placeholder.answer,/Sisihkan sebelum belanja fleksibel/);
  assert.doesNotMatch(placeholder.answer,/\{\{|Setorannya seperti ini/);
  const wrongHeadline=await answerFinanceChat(binding('1.900.000 per bulan.'),input,facts);
  assert.match(wrongHeadline.answer,/Rp 1\.666\.667 per bulan/);

  const quoteInput=financeChatRequest({text:'Gue mau beli HP harga Rp6 juta, cicilan 0% 12 bulan tanpa DP, admin Rp240 ribu di muka. Berapa cicilan dan total?'});
  const quoteReply=await answerFinanceChat(binding('Cicilannya 240 ribu per bulan. Jumlah yang harus lo bayar Rp6 juta. Cek juga kapan biaya admin jatuh tempo.'),quoteInput,null);
  assert.equal(quoteReply.quote.total,6_240_000);
  assert.equal(quoteReply.quote.monthly,500_000);
  assert.match(quoteReply.answer,/Rp 500\.000 per bulan.*total Rp 6\.240\.000/);
  assert.match(quoteReply.answer,/Cek juga kapan biaya admin jatuh tempo/);
  assert.doesNotMatch(quoteReply.answer,/240 ribu|lo bayar Rp6 juta/);
});

test('public research rejects a differently numbered phone and reports stages with the verified listing status',async ()=>{
  const input=financeChatRequest({text:'Gue mau beli iPhone 7 Plus. Harga dan cicilan berapa?',language:'en'});
  const calls=[];
  const fetcher=async url=>{
    calls.push(new URL(url));
    if(url.includes('search/suggest'))return Response.json({resources:{results:{products:[{
      title:'iPhone 17 Plus 256GB',price:'19999000',available:true,url:'/products/another-model',
    }]}}});
    if(url.includes('support.apple.com'))return new Response('<h2>iPhone 7 Plus</h2><p>Tahun peluncuran: 2016</p>');
    return new Response('<p>Bunga Cicilan: 0%</p><p>Tenor: 12 Bulan</p><p>Periode promo berlangsung hingga 31 Desember 2026</p>');
  };
  let modelCalled=false;
  const model={async run(){modelCalled=true;}};
  const response=financeChatStream(progress=>answerFinanceChat(model,input,null,{progress,fetcher,today:'2026-12-04'}));
  const events=(await response.text()).trim().split('\n').map(line=>JSON.parse(line));
  assert.deepEqual(events.map(event=>event.stage??event.type),['research','answer','answer']);
  assert.equal(events.at(-1).result.language,'id');
  assert.equal(events.at(-1).result.research.catalogStatus,'no-exact-listing');
  assert.deepEqual(events.at(-1).result.research.offers,[]);
  assert.equal(events.at(-1).result.research.identity.year,2016);
  assert.deepEqual(events.at(-1).result.research.financing.zeroMonths,[12]);
  assert.match(events.at(-1).result.answer,/belum bisa gue verifikasi/);
  assert.equal(modelCalled,true,'public evidence can inform the model while the source card stays deterministic');
  assert.equal(calls.find(url=>url.pathname.includes('suggest')).searchParams.get('q'),'iPhone 7 Plus');
});

test('a CoinMarketCap quote uses IDR or returns a source without a price',async ()=>{
  const intent=researchIntent(financeChatRequest({text:'Berapa harga BTC di CoinMarketCap?'}));
  const fetcher=async url=>{
    assert.equal(new URL(url).searchParams.get('convert'),'IDR');
    return Response.json({data:[{slug:'bitcoin',quotes:[{quote:{IDR:{price:1_000_000_000}}}]}]});
  };
  assert.equal((await researchFinance(intent,{fetcher})).crypto.amount,1_000_000_000);
  assert.equal((await researchFinance(intent,{fetcher:async()=>new Response('',{status:429})})).status,'unavailable');
});

test('dictation requires a workspace session and sends audio without a fixed language',async t=>{
  const {request,owner,pin,env}=await stage(t,{separate:true,configured:true});
  const audio=Buffer.alloc(44+8000);
  for(const [offset,value] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])audio.write(value,offset);
  for(const [offset,value] of [[4,audio.length-8],[16,16],[24,16000],[28,32000],[40,audio.length-44]])audio.writeUInt32LE(value,offset);
  for(const [offset,value] of [[20,1],[22,1],[32,2],[34,16]])audio.writeUInt16LE(value,offset);
  const path='/api/speech-to-text';
  const payload={audio:audio.toString('base64')};
  let calls=0;
  env.AI={run:async (model,body)=>{
    calls++;
    assert.equal(model,speechModel);
    assert.deepEqual(body,{...payload,task:'transcribe',vad_filter:true});
    return {text:' Saya mau beli HP. '};
  }};
  assert.equal((await request(path,null,payload)).status,401);
  assert.equal((await request(path,pin,payload)).status,403);
  assert.equal((await request(path,owner,{audio:'bm90LXdhbg=='})).status,422);
  assert.deepEqual((await request(path,owner,payload)).body,{text:'Saya mau beli HP.'});
  assert.equal(calls,1);
});

test('a purchase follow-up lets the model respond with calculated installments as evidence',async ()=>{
  const input=financeChatRequest({text:'Kalau biaya admin Rp240 ribu dan cadangan tipis?',topic:'purchase',history:[
    {role:'user',text:'Aku mau beli HP Rp6 juta, cicilan 0% 12 bulan.'},
    {role:'assistant',text:'Compare the installment with your reserves.'},
  ]});
  let modelCalls=0;
  let seen;
  const model={async run(_name,{messages}){
    modelCalls++;
    seen=JSON.parse(messages[1].content.split('\n').at(-1));
    return {response:{answer:'Pertahankan cadangan. Bayar Rp7 juta per bulan.',points:['Baca biaya di awal.'],question:''}};
  }};
  const reply=await answerFinanceChat(model,input,null);
  assert.deepEqual(reply.quote,{price:6_000_000,monthly:500_000,months:12,admin:240_000,down:null,upfront:240_000,total:6_240_000});
  assert.equal(modelCalls,1);
  assert.deepEqual(seen.calculations.quote,reply.quote);
  assert.match(reply.answer,/Rp 500\.000 per bulan.*Rp 6\.240\.000/);
  assert.match(reply.answer,/Pertahankan cadangan/);
  assert.doesNotMatch(reply.answer,/Rp7 juta/);
  const generic=financeChatRequest({text:'Gue mau beli HP Rp20 juta. Cicilan 0% 12 bulan, admin Rp100 ribu. Berapa totalnya?'});
  const tight=await answerFinanceChat(model,generic,{plan:{monthlyRoom:1_450_000}},{fetcher:async()=>new Response('',{status:503})});
  assert.equal(tight.quote.monthly,1_666_667);
  assert.equal(tight.quote.total,20_100_000,'rounding each installment must not increase the estimated total');
  assert.equal(seen.verifiedFacts.plan.monthlyRoom,1_450_000);
  const ambiguous=await answerFinanceChat(model,{...input,text:'Kalau biaya admin Rp240 ribu atau Rp500 ribu?'},null);
  assert.equal(ambiguous.quote,null);
  assert.equal(ambiguous.answer,'Pertahankan cadangan.');
  assert.deepEqual(ambiguous.points,['Baca biaya di awal.']);
  const revised=await answerFinanceChat(model,{...input,text:'Kalau tenornya 24 bulan?'},null);
  assert.equal(revised.quote.months,24);
  assert.equal(revised.quote.monthly,250_000);
});

test('a target change carries the last purchase and uses a full-price scenario for unknown or stale cash',async()=>{
  const noModel={async run(){throw new Error('model offline');}};
  const history=[{role:'user',text:'Gue mau beli HP Rp20 juta.'},{role:'assistant',text:'Kita bisa mulai dari harga yang lo sebut.'}];
  const facts={cash:null,cashDetails:{status:'missing',source:'calendar'},plan:{monthlyRoom:2_000_000}};
  for(const text of ['Kalau gue mau nabung untuk 24 bulan, setor berapa?','Kalau 24 bulan aja gimana?','Kalau 2 tahun aja?']) {
    const reply=await answerFinanceChat(noModel,financeChatRequest({text,history}),facts);
    assert.equal(reply.cashCheck.price,20_000_000);
    assert.deepEqual(reply.scenario,{kind:'deadline',monthly:833_334,months:24,usesKnownBalance:false});
    assert.match(reply.answer,/Rp 833\.334 per bulan/);
  }
  const input=financeChatRequest({text:'Kalau 24 bulan aja?',history});
  const stale=await answerFinanceChat(noModel,input,{...facts,cash:8_000_000,cashDetails:{status:'stale',amount:8_000_000}});
  assert.equal(stale.scenario.monthly,833_334);
  assert.match(stale.answer,/Rp 833\.334 per bulan.*harga penuh/);
  const confirmed=await answerFinanceChat(noModel,input,{...facts,cash:8_000_000,cashDetails:{status:'recorded',amount:8_000_000}});
  assert.equal(confirmed.scenario.monthly,500_000);
  assert.match(confirmed.answer,/Rp 500\.000 per bulan.*Cek tagihan/);
  const reserved=await answerFinanceChat(noModel,input,{...facts,plan:{monthlyRoom:2_000_000,plannedContribution:1_500_000}});
  assert.match(reserved.answer,/butuh tambahan Rp 333\.334 per bulan/);
  const unrelated=await answerFinanceChat({run:async()=>({response:'Harga HP tidak relevan dengan kontrak itu.'})},
    financeChatRequest({text:'Kalau 24 bulan aja?',history:[...history,{role:'user',text:'Jelaskan kontrak kerja.'}]}),facts);
  assert.equal(unrelated.scenario,undefined);
});

test('account-based arithmetic and signed balances survive without a model',async()=>{
  const facts={cash:null,plan:{monthlyIncome:8_000_000,monthlyExpenses:8_250_000,monthlyRoom:-250_000}};
  const noModel={async run(){throw new Error('offline');}};
  const percent=await answerFinanceChat(noModel,financeChatRequest({text:'Kalau gue sisihkan 15% dari gaji buat tabungan, berapa?'}),facts);
  assert.equal(percent.answer,'15% dari Rp 8.000.000 = Rp 1.200.000.');
  const actual=await answerFinanceChat(noModel,financeChatRequest({text:'Berapa 20% dari pengeluaran yang tercatat?'}),
    {...facts,recorded:{expenses:4_000_000}});
  assert.equal(actual.answer,'20% dari Rp 4.000.000 = Rp 800.000.');
  const split=await answerFinanceChat(noModel,financeChatRequest({text:'Kalau Rp1 juta dibagi jadi 3, berapa?'}),facts);
  assert.equal(split.answer,'Rp 1.000.000 ÷ 3 ≈ Rp 333.333.');
  const deficit=await answerFinanceChat(noModel,financeChatRequest({text:'Apa kondisi anggaran bulanan gue?'}),facts);
  assert.equal(deficit.answer,'Anggaran bulananmu defisit Rp 250.000.');
  const signed=await answerFinanceChat({run:async()=>({response:'Sisa rencana tercatat minus Rp250.000.'})},
    financeChatRequest({text:'Bisa jelasin angka rencana gue?'}),facts);
  assert.match(signed.answer,/minus Rp250\.000/);
});

test('the staging model can calculate new values using authorized operands and the real tool message shape',async()=>{
  const facts={plan:{monthlyRoom:2_000_000,monthlyIncome:8_000_000}};
  const input=financeChatRequest({text:'Berapa sisa gaji kalau dipotong 12,5%?'},'id');
  const call=(id,operation,left,right)=>({type:'function_call',call_id:id,name:'calculate_rupiah',arguments:JSON.stringify({operation,left,right})});
  const requests=[];
  const openAIFetch=async (_url,options)=>{
    const body=JSON.parse(options.body);
    requests.push(body);
    if(requests.length===1) {
      assert.equal(body.tools[0].strict,true);
      const context=JSON.parse(body.input[0].content.split('\n').at(-1));
      assert.deepEqual(context.arithmeticOperands.inputPercent1,{value:12.5,unit:'percent'});
      return Response.json({status:'completed',output:[call('call_ok','decrease','monthlyIncome','inputPercent1'),
        call('call_foreign','add','anotherAccount','monthlyIncome')]});
    }
    assert.equal(body.store,false);
    assert.equal(body.tool_choice,'none');
    const outputs=Object.fromEntries(body.input.filter(item=>item.type==='function_call_output').map(item=>[item.call_id,JSON.parse(item.output)]));
    assert.equal(outputs.call_ok.result,7_000_000);
    assert.match(outputs.call_foreign.error,/Choose compatible operands/);
    return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',
      text:'Sisanya Rp2 juta. Cek dampaknya ke pengeluaran tetap.'}]}]});
  };
  const reply=await answerFinanceChat({run:async()=>assert.fail('unexpected fallback')},input,facts,{stagingOpenAIKey:'test',openAIFetch});
  assert.equal(requests.length,2);
  assert.match(reply.answer,/Rp 8\.000\.000 − 12,5% = Rp 7\.000\.000/);
  assert.match(reply.answer,/Cek dampaknya ke pengeluaran tetap/);
  assert.doesNotMatch(reply.answer,/Rp2 juta/);
});

test('Workers AI uses the same calculation and still answers when its follow-up fails',async()=>{
  const input=financeChatRequest({text:'Kalau Rp1 juta disebar untuk 3 orang, berapa masing-masing?'},'id');
  const calls=[];
  const call={id:'tool_split',type:'function',function:{name:'calculate_rupiah',arguments:{operation:'divide',left:'inputMoney1',right:'inputCount1'}}};
  const binding={run:async(model,body)=>{
    calls.push({model,body});
    if(calls.length===1)return {choices:[{message:{tool_calls:[call]}}]};
    const output=body.messages.at(-1);
    assert.equal(output.tool_call_id,'tool_split');
    assert.equal(JSON.parse(output.content).result,333_333);
    assert.equal(JSON.parse(output.content).rounded,true);
    throw new Error('second model request offline');
  }};
  const reply=await answerFinanceChat(binding,input,null);
  assert.equal(calls.length,2);
  assert.equal(reply.answer,'Rp 1.000.000 ÷ 3 ≈ Rp 333.333.');
});

test('the chat passes prior turns and leaves general explanations intact',async()=>{
  const history=[{role:'user',text:'Kenapa langit biru?'},{role:'assistant',text:'Molekul udara lebih banyak menyebarkan cahaya biru.'}];
  const input=financeChatRequest({text:'Terus kenapa senja merah? Jelasin dua paragraf.',topic:'purchase',history});
  const natural='Saat matahari rendah, cahaya melewati lapisan udara yang lebih panjang.\n\nCahaya biru lebih banyak terpencar, sehingga warna merah dan jingga lebih mudah terlihat.';
  const facts={cash:8_000_000,plan:{monthlyRoom:2_000_000}};
  const binding={async run(model,{messages,reasoning_effort}){
    assert.equal(model,financeChatModel);
    assert.equal(reasoning_effort,'high');
    assert.deepEqual(messages.slice(2,-1),history.map(({role,text})=>({role,content:text})));
    assert.equal(messages.at(-1).content,input.text);
    assert.deepEqual(JSON.parse(messages[1].content.split('\n').at(-1)).verifiedFacts,facts);
    return {choices:[{message:{content:natural,reasoning_content:'internal'}}]};
  }};
  const reply=await answerFinanceChat(binding,input,facts);
  assert.equal(reply.answer,natural);
  assert.equal(reply.quote,null);
  assert.equal(reply.question,'');
  assert.doesNotMatch(JSON.stringify(reply),/reasoning_content/);
  const general=financeChatRequest({text:'Berapa populasi kota fiktif tadi?',language:'id'});
  const population='Populasi kota fiktif itu sekitar 2 juta orang.';
  assert.equal((await answerFinanceChat({run:async()=>({response:population})},general,facts)).answer,population);
  const withUnrelatedBalance=await answerFinanceChat({run:async()=>({response:population+' Saldo kasmu Rp8 juta.'})},general,facts);
  assert.equal(withUnrelatedBalance.answer,population);
  const definition=await answerFinanceChat({run:async()=>({response:'Surplus anggaran adalah selisih yang tersisa setelah pengeluaran.'})},
    financeChatRequest({text:'Apa itu surplus anggaran?'}),facts);
  assert.equal(definition.answer,'Surplus anggaran adalah selisih yang tersisa setelah pengeluaran.');
});

test('asking for a fictional explanation without account figures omits personal context and nominal claims',async()=>{
  const facts={cash:3_125_000,plan:{monthlyRoom:1_750_000}};
  const text='Jelaskan bedanya sisa anggaran dan saldo kas dengan satu contoh fiktif tanpa nominal. Jangan sebut angka atau data rekening akun gue.';
  const source=financeChatRequest({text,history:[{role:'assistant',text:'Saldo kasmu Rp3.125.000.'}]});
  let sent;
  const binding={run:async(_model,{messages})=>{
    sent=messages;
    return {response:'Sisa anggaran Rp1.750.000 per bulan. Saldo kas adalah uang yang tersedia di rekening atau dompet. Contohnya, tagihan yang sudah dianggarkan baru mengurangi saldo saat dibayar.'};
  }};
  const reply=await answerFinanceChat(binding,source,facts);
  const modelContext=JSON.parse(sent[1].content.split('\n').at(-1));
  assert.equal(modelContext.verifiedFacts,null);
  assert.equal(sent.length,3,'earlier personal turns do not accompany a fictional example');
  assert.doesNotMatch(JSON.stringify(sent),/3125000|1750000|3\.125\.000|1\.750\.000/);
  assert.equal(reply.context,null);
  assert.match(reply.answer,/Saldo kas adalah uang/);
  assert.doesNotMatch(reply.answer,/1\.750\.000|Rp\s*\d/);
});

test('open debt advice keeps useful guidance and omits invented offer percentages',async()=>{
  const input=financeChatRequest({text:'Mending bayar utang kartu kredit berbunga 2% atau tambah dana darurat?'});
  let system;
  const reply=await answerFinanceChat({run:async(_model,{messages})=>{
    system=messages[0].content;
    return {response:'Bayar tagihan wajib dan sisakan cadangan awal. Setelah itu, prioritaskan utang dengan bunga 2%. Pembayaran minimum kartu kredit biasanya 3%. Ambil promo paylater 0%. Utang yang bunganya > 10% selalu harus dilunasi dulu.'};
  }},input,null);
  assert.match(system,/separate small cushion.*highest-interest debt/);
  assert.equal(reply.research,null);
  assert.match(reply.answer,/^Bayar tagihan wajib/);
  assert.match(reply.answer,/bunga 2%/);
  assert.doesNotMatch(reply.answer,/3%|0%|promo|> 10/);
});

test('public offer lookup stays on the product or provider the user actually asks about',()=>{
  const history=[{role:'user',text:'Mau cek harga iPhone 17 Pro.'}];
  const lookup=text=>researchIntent(financeChatRequest({text,history,topic:'purchase'}));
  assert.equal(lookup('Cicilannya berapa?').product,'iPhone 17 Pro');
  assert.equal(lookup('Sekarang ganti HP lain. Mending cicilan atau tunai?'),null);
  assert.equal(lookup('Amankah paylater kalau gaji gue naik turun?'),null);
  assert.equal(lookup('Ada promo cicilan kartu kredit BCA?').bank,true);
});

test('when amounts are missing, common credit decisions still get a useful first answer',async()=>{
  let modelCalls=0;
  const ask=text=>answerFinanceChat({run:async()=>{modelCalls++;return {response:'Model answer'};}},financeChatRequest({text}),null);
  const debt=await ask('Mending lunasin kartu kredit yang ada bunganya atau bangun dana darurat dulu? Dana darurat gue belum penuh dan gue masih perlu uang buat tagihan bulan ini.');
  assert.match(debt.answer,/^Amankan uang buat tagihan wajib.*Sisakan cadangan kecil.*bunga tertinggi/);
  const payLater=await ask('Menurut lo, aman nggak ambil paylater buat jaga cash flow kalau penghasilan gue suka naik turun? Gue belum punya penawaran spesifik.');
  assert.match(payLater.answer,/^Tunda pakai paylater dulu.*bulan pemasukan rendah/);
  assert.match(payLater.question,/pemasukan bersih/);
  assert.equal(modelCalls,0);
});

test('the first purchase answer compares cash, saving and credit with verified account limits',async()=>{
  const noModel={run:async()=>assert.fail('this decision should be calculated before calling AI')};
  const today='2026-12-05';
  const plan={monthlyIncome:8_000_000,monthlyExpenses:6_500_000,monthlyRoom:1_500_000,plannedContribution:600_000,monthlyDebt:800_000};
  const ask=(text,{amount=3_000_000,confirmed=true,status='recorded',entries=[],history=[]}={})=>{
    const calendar=newCashCalendar();
    calendar.settings={...calendar.settings,balance:amount,balanceDate:today,reserve:1_000_000,confirmed,entries};
    return answerFinanceChat(noModel,financeChatRequest({text,history}),{plan,cash:amount,cashDetails:{status,amount}},
      {calendar,today,fetcher:async()=>new Response(null,{status:503})});
  };
  const text='Gue mau beli laptop Rp20 juta, mending tunai atau cicil?';
  const first=await ask(text);
  assert.equal(first.decision.verdict,'save');
  assert.deepEqual(first.decision.cash,{limit:2_000_000,gap:18_000_000,minimumGap:null,date:null});
  assert.equal(first.decision.savings.months,20);
  assert.deepEqual(first.decision.savings.targets,[{months:12,monthly:1_500_000},{months:24,monthly:750_000},{months:36,monthly:500_000}]);
  assert.equal(first.decision.monthly.installmentCap,900_000);
  assert.equal(first.decision.credit,null);
  assert.equal(first.question,'');
  const followUp=await ask('Kalau 24 bulan aja?',{history:[{role:'user',text}]});
  assert.equal(followUp.decision.savings.amount,18_000_000);
  assert.match(followUp.answer,/Rp 750\.000 per bulan/);
  const uncertain=await ask(text,{confirmed:false});
  assert.equal(uncertain.decision.cash.limit,null);
  assert.equal(uncertain.decision.cash.minimumGap,17_000_000);
  assert.equal(uncertain.decision.savings.basis,'full');
  const cash=await ask(text,{amount:25_000_000});
  assert.equal(cash.decision.verdict,'cash');
  const credit=await ask('Gue mau beli laptop harga Rp6 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Layak diambil?');
  assert.equal(credit.decision.verdict,'credit');
  assert.equal(credit.decision.credit.total,6_000_000);
  const fromForm=await ask('Penawaran cicilan untuk barang tadi. Harga Rp6 juta. DP Rp0, angsuran Rp500 ribu per bulan selama 12 bulan, biaya admin Rp0. Layak diambil?');
  assert.equal(fromForm.decision.verdict,'credit');
  assert.equal(fromForm.decision.credit.complete,true);
  const switched=await ask('Gue mau beli HP harga 6 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Layak diambil?',{
    history:[{role:'user',text:'Gue mau beli laptop harga Rp12 juta, cicilan 0% 24 bulan, admin Rp500 ribu dan DP Rp1 juta.'}],
  });
  assert.equal(switched.decision.credit.price,6_000_000);
  assert.equal(switched.decision.credit.admin,0);
  assert.equal(switched.decision.credit.down,0);
  const short=await ask('Gue mau beli laptop harga Rp12 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Layak diambil?');
  assert.equal(short.decision.verdict,'save');
  assert.equal(short.decision.credit.over,100_000);
  assert.equal(short.decision.credit.minimumIncome,8_100_000);
  assert.equal(short.decision.credit.incomeGap,100_000);
  assert.match(short.answer,/penghasilan bersih perlu naik Rp 100\.000/);
  const upcoming=await ask('Gue mau beli laptop Rp5 juta, mending tunai sekarang atau nanti?',{
    entries:[{id:'salary',label:'Gajian',amount:4_000_000,date:'2026-12-08',kind:'income',recurrence:'once',reliable:true,skipped:[]}],
  });
  assert.equal(upcoming.decision.verdict,'later');
  assert.equal(upcoming.decision.cash.date,'2026-12-09');
  const noPrice=await ask('Gue mau beli laptop, mending tunai atau cicil?');
  assert.equal(noPrice.decision.verdict,'price');
  assert.equal(noPrice.decision.monthly.installmentCap,900_000);
  const spendingQuestion='Sisa anggaran itu boleh gue anggap uang yang bisa dipakai hari ini?';
  const unknown=await ask(spendingQuestion,{status:'missing'});
  assert.match(unknown.answer,/Cek saldo, tagihan terdekat, dan cadangan/);
  assert.equal(unknown.cashCheck.limit,null);
  assert.equal(unknown.cashCheck.needsSchedule,true);
  const spending=await ask(spendingQuestion,{entries:[
    {id:'bill',label:'Tagihan',amount:1_500_000,date:'2026-12-08',kind:'expense',recurrence:'once',skipped:[]},
  ]});
  assert.match(spending.answer,/Rp 500\.000 setelah tagihan dan cadangan/);
  assert.equal(spending.cashCheck.limit,500_000);
});

test('ordinary purchase chat gives a verdict without guessing a quote or reusing a different item',async t=>{
  const today='2026-12-05';
  const calendar=newCashCalendar();
  calendar.settings={...calendar.settings,balance:3_000_000,balanceDate:today,reserve:1_000_000,confirmed:true};
  const facts={cash:3_000_000,cashDetails:{status:'recorded',amount:3_000_000},
    plan:{monthlyIncome:8_000_000,monthlyExpenses:6_500_000,monthlyRoom:1_500_000,plannedContribution:600_000,monthlyDebt:800_000}};
  const laptop='Laptop harga Rp6 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Layak diambil?';
  const switchToPhone='Sekarang mikir ganti HP. Kalau cicilan 0% 12 bulan gimana?';
  const ask=(text,previous=[])=>answerFinanceChat({run:async()=>({response:'Jawaban umum.'})},
    financeChatRequest({text,language:'en',history:previous.map(text=>({role:'user',text}))}),facts,
    {today,calendar,fetcher:async()=>new Response(null,{status:503})});

  await t.test('message shorthand and a payment with missing terms',async()=>{
    const casual=await ask('HP 6jt, gas cicil ga ya?');
    assert.equal(casual.language,'id');
    assert.equal(casual.decision.price,6_000_000);
    assert.match(casual.answer,/^Tunda beli dan nabung dulu/);
    const partial=await ask('HP Rp6 juta, cicilan Rp1,2 juta per bulan. Gas nggak?');
    assert.equal(partial.decision.credit,null);
    assert.equal(partial.decision.creditExample,null);
    assert.equal(partial.decision.monthly.over,300_000);
    assert.match(partial.answer,/Lewati cicilan ini.*Rp 300\.000/);
  });
  await t.test('an offer with zero headroom does not get a favorable verdict',async()=>{
    const tight=await ask('Laptop harga Rp10,8 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Layak diambil?');
    assert.equal(tight.decision.credit.monthly,900_000);
    assert.equal(tight.decision.credit.fits,false);
    assert.match(tight.answer,/seluruh sisa anggaran/);
    const comfortable=await ask(laptop);
    assert.match(comfortable.answer,/^Ambil cicilan.*Rp 500\.000/);
  });
  await t.test('follow-up opinion and a proposed tenure change serve different purposes',async()=>{
    const followUp=await ask('Jadi mending gimana nih?',[laptop]);
    assert.equal(followUp.decision.verdict,'credit');
    assert.equal(followUp.decision.price,6_000_000);
    const term=await ask('Kalau tenor jadi 24 bulan gimana?',[laptop]);
    assert.equal(term.decision.credit.monthly,250_000);
    assert.equal(term.decision.credit.complete,false);
    assert.match(term.answer,/simulasi tenor baru/);
  });
  await t.test('a different item, a price range, or a correction does not inherit old terms',async()=>{
    const switched=await ask(switchToPhone,[laptop]);
    assert.equal(switched.decision.price,null);
    assert.equal(switched.quote,null);
    assert.match(switched.question,/harga tunai/);
    const stillUnknown=await ask('Jadi mending gimana nih?',[laptop,switchToPhone]);
    assert.equal(stillUnknown.quote,null);
    assert.equal(stillUnknown.decision?.price??null,null);
    const corrected=await ask('Eh tadi harga salah, 9 jt deh. Mending cicil?',[laptop]);
    assert.equal(corrected.decision.price,9_000_000);
    assert.equal(corrected.decision.credit,null);
    const range=await ask('HP harga 6–8 juta. Mending tunai atau cicil?');
    assert.equal(range.decision.price,null);
  });
  await t.test('stated balances and precise questions stay separate from the price and opinion',async()=>{
    const mixed=await ask('Gue ada duit Rp2 juta, HP-nya Rp6 juta, cicilan 12 bulan 0%, gimana ya?');
    assert.equal(mixed.decision.price,6_000_000);
    assert.equal(mixed.decision.credit.monthly,500_000);
    assert.equal(mixed.decision.credit.complete,false);
    const noPrice=await ask('Gaji gue Rp8 juta. Mending cash atau cicil?');
    assert.equal(noPrice.decision.price,null);
    const total=await ask('Gue mau beli HP harga Rp6 juta, cicilan 0% 12 bulan, tanpa DP dan tanpa biaya admin. Berapa totalnya?');
    assert.equal(total.decision,undefined);
    assert.equal(total.quote.total,6_000_000);
    const budget=await ask('Kalau nabung untuk 6 bulan aja gimana?',['Gue mau beli laptop Rp20 juta.']);
    assert.match(budget.answer,/6 bulan butuh Rp 3\.000\.000.*Rp 2\.100\.000 di atas/);
  });
});
