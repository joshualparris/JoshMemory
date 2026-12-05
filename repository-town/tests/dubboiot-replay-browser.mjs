// Actual DOM and WebGL settings acceptance: use the real UI, not a mode hook.
// Run against a verified build: node tests/dubboiot-replay-browser.mjs --url URL
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const u=process.argv.indexOf('--url'),url=u<0?process.env.TOWN_URL||'http://localhost:8091/':process.argv[u+1];
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
mkdirSync('artifacts',{recursive:true});
try{
  for(const [device,options] of [['desktop',{viewport:{width:1150,height:760}}],['android',{...devices['Pixel 7']}]]){
    const context=await browser.newContext(options),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    await page.route('**/api/npc-chat',r=>r.abort('connectionrefused'));
    const ready=()=>page.waitForFunction(()=>window.__town&&document.getElementById('loading').hidden,null,{timeout:90000});
    const open=async()=>{
      if(await page.locator('#btn-hud-toggle').getAttribute('aria-expanded')==='false')await page.locator('#btn-hud-toggle').click();
      await page.locator('#btn-settings').click();
    };
    await page.goto(url);await ready();await open();
    assert.equal(await page.locator('#dubboiot-toggle').isChecked(),false);
    await page.locator('#dubboiot-toggle').check();
    await page.waitForFunction(()=>document.getElementById('dubboiot-status').textContent.includes('ERA5'));
    await page.locator('#dubboiot-preview').click();
    await page.locator('#dubboiot-day').fill('2');
    await page.waitForFunction(()=>window.__town.solar().gameDay===2);
    const before=await page.evaluate(()=>window.__town.state());
    await page.locator('#dubboiot-rewind').click();
    await page.waitForFunction(()=>document.getElementById('dubboiot-status').textContent.includes('Weather preview'));
    const after=await page.evaluate(()=>window.__town.state());
    assert.equal(after.day,before.day);assert.equal(after.minute,before.minute,'preview must hold underlying clock');
    await page.screenshot({path:'artifacts/dubboiot-'+device+'-preview.png'});
    await page.locator('#dubboiot-resume').click();
    await page.locator('#dubboiot-capture').click();
    await page.waitForFunction(()=>document.getElementById('dubboiot-checkpoint').options.length>1);
    const older=await page.locator('#dubboiot-checkpoint option').nth(1).getAttribute('value');
    await page.evaluate(()=>{window.__town.life.setDay(3);window.__town.life.setTime(720);});
    await page.locator('#dubboiot-checkpoint').selectOption(older);
    await page.locator('#dubboiot-restore').click();
    await ready();
    assert.equal((await page.evaluate(()=>window.__town.state())).day,Number(older.split(':')[0]),'saved checkpoint restored on reload');
    await open();assert.equal(await page.locator('#dubboiot-toggle').isChecked(),true);
    assert.equal(await page.locator('#dubboiot-backup').isVisible(),true);
    await page.locator('#dubboiot-toggle').uncheck();
    assert.equal(await page.locator('#dubboiot-options').isVisible(),false);
    assert.equal(errors.length,0,device+': '+errors.join('; '));
    console.log('PASS '+device+': settings, modelled preview, held clock, persistent toggle and saved checkpoint recovery');
    await context.close();
  }
}finally{await browser.close();}
