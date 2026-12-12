// Browser smoke test at phone width, on sample data only. Run with `npm run test:smoke`.
// Uses the Chrome already installed on this machine (playwright-core downloads no browser).
// Checks: no horizontal overflow at 360 px, no console errors, inbox swipe-right confirms, Ask Coinoy drafts,
// the quiet bank notice shows, and a page that throws shows the fallback instead of a blank screen.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {createServer} from 'vite';
import {chromium} from 'playwright-core';
import {newCashCalendar} from '../domain/cash-calendar.js';
import {answerFinanceChat,financeChatRequest} from '../worker/finance-chat.js';

let server,browser,page;
const errors=[];

before(async()=>{
  server=await createServer({logLevel:'error',server:{port:0,strictPort:false}});
  await server.listen();
  const url=server.resolvedUrls.local[0]+'test/smoke/index.html';
  browser=await chromium.launch({channel:process.env.SMOKE_CHANNEL??'chrome',headless:true});
  page=await browser.newPage({viewport:{width:360,height:780},hasTouch:true});
  page.on('console',message=>{if(message.type()==='error'&&!/favicon/.test(message.location()?.url??'')&&!/smoke test render failure|The above error occurred/.test(message.text()))errors.push(message.text());});
  page.on('pageerror',error=>{if(!/smoke test render failure/.test(error.message))errors.push(error.message);});
  // The email summary panel reads and saves through the API; the smoke page answers with sample settings.
  let digest={enabled:false};
  await page.route('**/api/email-digest',async route=>{
    const body=route.request().postDataJSON?.();
    if(body?.type==='save')digest={enabled:true,email:body.email,weekly:body.weekly,alerts:body.alerts,amounts:body.amounts,language:body.language};
    await route.fulfill({json:digest});
  });
  await page.goto(url);
  await page.waitForSelector('.ask-coinoy');
});

after(async()=>{
  await browser?.close();
  await server?.close();
});

test('nothing is wider than a 360 px phone',async()=>{
  // Content inside its own scroll or clip box (a wide table that scrolls sideways) does not widen the page.
  const wide=await page.evaluate(()=>[...document.querySelectorAll('main *')]
    .filter(node=>node.getBoundingClientRect().right>document.documentElement.clientWidth+1)
    .filter(node=>{
      for(let parent=node.parentElement;parent&&parent.tagName!=='MAIN';parent=parent.parentElement)
        if(['auto','scroll','hidden','clip'].includes(getComputedStyle(parent).overflowX))return false;
      return true;
    })
    .map(node=>node.tagName.toLowerCase()+'.'+[...node.classList].join('.')).slice(0,5));
  assert.deepEqual(wide,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=360),true);
});

test('the quiet bank notice and balance check are visible',async()=>{
  assert.ok(await page.locator('.bank-health').isVisible());
  assert.ok(await page.locator('.balance-check, [class*="balance-check"]').first().isVisible());
});

test('the year review shows its figures, categories and share button',async()=>{
  const review=page.locator('[data-smoke="year-review"]');
  await review.getByRole('heading',{name:/Kilas Balik \d{4}/}).waitFor();
  assert.ok(await review.getByText('Ke mana uangnya pergi').isVisible());
  assert.ok(await review.getByRole('button',{name:'Buat gambar'}).isVisible());
});

test('the share picture is a PNG made in the browser',async()=>{
  const review=page.locator('[data-smoke="year-review"]');
  // Desktop Chrome may offer the system share sheet; the test takes the download path every browser has.
  await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true});});
  const [download]=await Promise.all([page.waitForEvent('download'),review.getByRole('button',{name:'Buat gambar'}).click()]);
  assert.match(download.suggestedFilename(),/^coinoy-kilas-balik-\d{4}\.png$/);
});

test('the email summary turns on with an address and offers a test email',async()=>{
  const panel=page.locator('[data-smoke="email-digest"]');
  await panel.getByLabel('Alamat email').fill('contoh@example.com');
  await panel.getByRole('button',{name:'Nyalakan email ringkasan'}).click();
  await panel.getByRole('button',{name:'Kirim email percobaan'}).waitFor();
  assert.ok(await panel.getByText('Email ringkasan menyala.').isVisible());
});

test('the tax helper lists assets and debts with copy buttons and a CSV',async()=>{
  const tax=page.locator('[data-smoke="tax"]');
  await tax.getByRole('heading',{name:'Harta per 31 Desember'}).waitFor();
  assert.ok(await tax.getByRole('heading',{name:'Kas dan setara kas'}).isVisible());
  assert.ok(await tax.getByText('Pinjaman keluarga contoh').isVisible());
  assert.ok(await tax.getByRole('button',{name:/^Salin /}).first().isVisible());
  const [download]=await Promise.all([page.waitForEvent('download'),tax.getByRole('button',{name:/Unduh daftar harta/}).click()]);
  assert.match(download.suggestedFilename(),/^coinoy-spt-\d{4}\.csv$/);
});

test('Ask Coinoy turns a sentence into a draft',async()=>{
  await page.getByText('Siapkan draf transaksi atau kategori',{exact:true}).click();
  await page.fill('.ask-coinoy-form input','catat kopi 25rb');
  await page.press('.ask-coinoy-form input','Enter');
  await page.waitForSelector('.ask-coinoy-draft');
  assert.match(await page.locator('.ask-coinoy-draft').innerText(),/25/);
});

test('finance chat carries the previous answer and includes financial context automatically',async()=>{
  const chat=page.locator('.finance-chat');
  const composer=chat.getByRole('textbox',{name:'Pesan untuk Coinoy'});
  await composer.fill('Belanja mana yang bisa gue kurangi?');
  await composer.press('Enter');
  await chat.getByText('Mulai dengan melihat pos makan.').waitFor();
  await chat.getByText('Ringkasan akun untuk AI',{exact:true}).click();
  assert.ok(await chat.getByText('Pemasukan tercatat',{exact:true}).isVisible());
  await composer.fill('Kalau dikurangi berapa?');
  await composer.press('Enter');
  await chat.getByText('Jawaban lanjutan dari percakapan.').waitFor();
  assert.equal(await chat.getByRole('checkbox').count(),0);
  assert.equal(await chat.locator('.finance-chat-answer').last().locator('.finance-chat-facts').count(),1);
});

test('a recorded zero can be confirmed or changed, and the chat rechecks the same question after saving',async()=>{
  const chat=page.locator('.finance-chat');
  await chat.getByRole('button',{name:'Chat baru'}).click();
  const composer=chat.getByRole('textbox',{name:'Pesan untuk Coinoy'});
  await composer.fill('Berapa harga HP ini dibanding saldo kas gue?');
  await composer.press('Enter');
  await chat.getByRole('button',{name:'Rp 0 sudah benar'}).click();
  await chat.getByText('Cek saldo terbaru selesai.').waitFor();
  const count=await chat.locator('.finance-chat-user').count();
  await chat.getByRole('button',{name:'Perbarui saldo',exact:true}).click();
  const editor=chat.getByRole('region',{name:'Perbarui saldo',exact:true});
  const amount=editor.getByRole('textbox',{name:'Saldo kas hari ini'});
  await amount.fill('8000000');
  assert.equal(await amount.inputValue(),'8.000.000');
  await editor.getByRole('button',{name:'Simpan dan cek lagi'}).click();
  await chat.getByText('Rp 12.000.000',{exact:true}).waitFor();
  assert.ok(await chat.getByText('Rp 8.000.000',{exact:true}).isVisible());
  assert.equal(await chat.locator('.finance-chat-user').count(),count);
  assert.equal(await editor.count(),0);
});

test('different entry points preserve one conversation and launch drafts and simulations from it',async()=>{
  const assistant=await browser.newPage({viewport:{width:320,height:800}});
  try {
    await assistant.goto(page.url()+'?assistant=1');
    await assistant.getByRole('heading',{name:'Asisten Coinoy',exact:true}).waitFor();
    assert.equal(await assistant.getByRole('link',{name:'Asisten Coinoy',exact:true}).getAttribute('aria-current'),'page');
    const composer=assistant.getByRole('textbox',{name:'Pesan untuk Coinoy'});
    await assistant.getByRole('button',{name:'Dari simulasi'}).click();
    assert.match(await composer.inputValue(),/bandingin bayar tunai/);
    assert.equal(await assistant.locator('.finance-chat-user').count(),0);
    await composer.fill('Gue mau beli HP Rp20 juta.');
    await composer.press('Enter');
    const comparison=assistant.getByRole('region',{name:'Bandingkan cara beli'});
    await comparison.waitFor();
    assert.match(await comparison.innerText(),/Tunai sekarang[\s\S]*Nabung dulu[\s\S]*1\.666\.667[\s\S]*555\.556[\s\S]*Cicilan[\s\S]*850\.000/);
    for(const width of [320,375,414,768]) {
      await assistant.setViewportSize({width,height:800});
      assert.ok(await comparison.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.ok(await assistant.locator('.workspace-toolbar').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await comparison.getByRole('button',{name:'Isi penawaran cicilan'}).click();
    assert.match(await composer.inputValue(),/Penawaran cicilan.*20\.000\.000.*Layak diambil/);
    await composer.fill('');
    await assistant.getByRole('button',{name:'Buka simulasi'}).click();
    await assistant.getByText('Harga diteruskan 20000000').waitFor();
    await assistant.getByRole('button',{name:'Dari transaksi'}).click();
    assert.match(await composer.inputValue(),/catat transaksi/);
    assert.equal(await assistant.locator('.finance-chat-user').count(),1);
    assert.equal(await assistant.locator('.finance-chat').count(),1);
    await composer.fill('Catat kopi Rp25 ribu pakai Bank contoh');
    await composer.press('Enter');
    await assistant.getByRole('button',{name:'Tinjau draf'}).click();
    const draft=assistant.getByRole('region',{name:'Tinjau draf'});
    await draft.getByRole('button',{name:'Simpan transaksi'}).click();
    await draft.getByText('Transaksi tersimpan.').waitFor();
    await assistant.getByRole('button',{name:'Bantuan',exact:true}).click();
    const help=assistant.getByRole('dialog',{name:'Bantuan aplikasi'});
    await help.getByRole('textbox',{name:'Topik bantuan'}).fill('Cara impor transaksi CSV');
    await help.getByRole('button',{name:'Cari panduan'}).click();
    await help.getByText('Masukkan mutasi dari bank').waitFor();
    await help.getByRole('button',{name:'Lanjutkan di Asisten Coinoy'}).click();
    assert.equal(await composer.inputValue(),'Cara impor transaksi CSV');
    assert.equal(await assistant.locator('.finance-chat-user').count(),2,'sending the draft requires a separate action');
    await assistant.getByRole('button',{name:'Cari fitur',exact:true}).click();
    const finder=assistant.getByRole('dialog',{name:'Cari fitur'});
    await finder.getByRole('searchbox').fill('Mending beli sekarang atau nanti?');
    await finder.getByRole('button',{name:'Lanjutkan di Asisten Coinoy'}).click();
    assert.equal(await composer.inputValue(),'Mending beli sekarang atau nanti?');
    assert.equal(await assistant.locator('.finance-chat').count(),1);
    for(const width of [320,375,414,768]) {
      await assistant.setViewportSize({width,height:800});
      assert.ok(await assistant.locator('.ai-assistant').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
  } finally {await assistant.close();}
});

test('the budget graphic keeps the category and all figures in the same item',async()=>{
  const rows=page.locator('[data-smoke="budget-actual"] .budget-usage-grid > li');
  const first=rows.filter({hasText:'Tempat tinggal'});
  assert.ok(await first.getByText('Lewat anggaran',{exact:true}).isVisible());
  assert.ok(await first.getByText('Rp 600.000',{exact:true}).isVisible());
  assert.ok(await rows.filter({hasText:'Belanja baru contoh'}).getByText('Belum ada anggaran untuk pos ini.').isVisible());
});

test('a phone user gets a clear decision and can change the purchase mid-chat',async()=>{
  const device=await browser.newPage({viewport:{width:360,height:780},hasTouch:true});
  try {
    const today='2026-12-05';
    const calendar=newCashCalendar();
    calendar.settings={...calendar.settings,balance:3_000_000,balanceDate:today,reserve:1_000_000,confirmed:true};
    const facts={cash:3_000_000,cashDetails:{status:'recorded',amount:3_000_000},
      plan:{monthlyIncome:8_000_000,monthlyExpenses:6_500_000,monthlyRoom:1_500_000,plannedContribution:600_000,monthlyDebt:800_000}};
    await device.route('**/api/finance-chat',async route=>{
      const input=financeChatRequest(route.request().postDataJSON());
      const binding={run:async()=>({response:'Jawaban umum.'})};
      const result=await answerFinanceChat(binding,input,facts,{calendar,today,fetcher:async()=>new Response(null,{status:503})});
      await route.fulfill({json:result});
    });
    await device.goto(page.url()+'?assistant=1&decision-audit=1');
    await device.getByRole('heading',{name:'Asisten Coinoy',exact:true}).waitFor();
    const composer=device.getByRole('textbox',{name:'Pesan untuk Coinoy'});
    const replies=device.locator('.finance-chat-answer');
    const ask=async text=>{
      const next=replies.nth(await replies.count());
      await composer.fill(text);
      await composer.press('Enter');
      await next.waitFor();
      return next;
    };
    const first=await ask('Laptop 6jt, gas cicil ga ya?');
    assert.match(await first.innerText(),/^Tunda beli dan nabung dulu/);
    assert.ok(await first.getByRole('region',{name:'Bandingkan cara beli'}).isVisible());
    const extra=await ask('Cicilannya Rp1,2 juta per bulan. Masuk akal nggak?');
    assert.match(await extra.innerText(),/Lewati cicilan ini.*Rp 300\.000/);
    const changed=await ask('Sekarang mikir ganti HP. Kalau cicilan 0% 12 bulan gimana?');
    assert.match(await changed.innerText(),/^Tunda dulu sampai tahu harga tunainya/);
    assert.doesNotMatch(await changed.innerText(),/6\.000\.000/);
    assert.equal(await composer.count(),1);
    assert.ok(await changed.evaluate(element=>element.scrollWidth<=element.clientWidth+1));
  } finally {await device.close();}
});

test('dictation puts either language into an editable draft without a language picker',async()=>{
  const micPage=await browser.newPage({viewport:{width:375,height:800}});
  try {
    await micPage.addInitScript(()=>{
      localStorage.setItem('coinoy.language','en');
      navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){}}]});
      window.MediaRecorder=class {
        start() {this.state='recording';}
        stop() {
          this.state='inactive';
          this.ondataavailable({data:new Blob(['sample'])});
          this.onstop();
        }
      };
      window.AudioContext=class {
        async decodeAudioData() {return {duration:0.5};}
        async close() {}
      };
      window.OfflineAudioContext=class {
        createBufferSource() {return {connect(){},start(){}};}
        async startRendering() {return {getChannelData:()=>new Float32Array(8000)};}
      };
    });
    await micPage.goto(page.url());
    const chat=micPage.locator('.finance-chat');
    const input=chat.getByRole('textbox',{name:'Message Coinoy'});
    await input.waitFor();
    assert.equal(await chat.getByRole('button',{name:/Switch to English|Switch to Indonesian/}).count(),0);
    for(const sample of ['Mau beli HP','I want to buy a phone']) {
      await input.clear();
      await micPage.evaluate(value=>{window.smokeTranscript=value;},sample);
      await chat.getByRole('button',{name:/^Dictate/}).click();
      await chat.getByRole('button',{name:'Stop dictating'}).click();
      await micPage.waitForFunction(value=>document.querySelector('.finance-chat textarea')?.value===value,sample);
      assert.equal(await chat.locator('.finance-chat-user').count(),0);
    }
  } finally {await micPage.close();}
});

test('a page that throws shows the fallback, not a blank screen',async()=>{
  await page.click('[data-smoke="break"]');
  await page.waitForSelector('.page-error');
  assert.ok(await page.locator('.ask-coinoy').isVisible(),'the rest of the page keeps working');
});

test('swiping an inbox row right confirms it',async()=>{
  const rows=page.locator('li.transaction-row');
  const before=await rows.count();
  assert.ok(before>=3);
  await rows.first().scrollIntoViewIfNeeded();
  const box=await rows.first().boundingBox();
  // The title line, not the category dropdown in the middle: swipes deliberately ignore controls.
  const y=box.y+18;
  // Swipes ignore the mouse on purpose, so this sends real touch input through the DevTools protocol.
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await touch('touchStart',box.x+40);
  for(let step=1;step<=12;step++)await touch('touchMove',box.x+40+step*18);
  await touch('touchEnd');
  await cdp.detach();
  await page.waitForFunction(count=>document.querySelectorAll('li.transaction-row').length<count,before);
});

test('a dated budget line is scheduled once its day is entered',async()=>{
  const box=page.locator('[data-smoke="budget-bills"]');
  const rows=box.locator('li');
  assert.equal(await rows.count(),2);
  const schedule=rows.first().getByRole('button',{name:'Jadwalkan'});
  assert.equal(await schedule.isDisabled(),true);
  await rows.first().getByRole('textbox').fill('25');
  await schedule.click();
  await box.locator('li').first().waitFor({state:'visible'});
  assert.equal(await box.locator('li').count(),1);
});

test('no console errors',()=>{
  assert.deepEqual(errors,[]);
});
