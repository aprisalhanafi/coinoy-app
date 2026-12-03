// Browser smoke test at phone width, on sample data only. Run with `npm run test:smoke`.
// Uses the Chrome already installed on this machine (playwright-core downloads no browser).
// Checks: no horizontal overflow at 360 px, no console errors, inbox swipe-right confirms, Ask Coinoy drafts,
// the quiet bank notice shows, and a page that throws shows the fallback instead of a blank screen.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {createServer} from 'vite';
import {chromium} from 'playwright-core';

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
  await page.fill('.ask-coinoy-form input','catat kopi 25rb');
  await page.press('.ask-coinoy-form input','Enter');
  await page.waitForSelector('.ask-coinoy-draft');
  assert.match(await page.locator('.ask-coinoy-draft').innerText(),/25/);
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
