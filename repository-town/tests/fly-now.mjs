// Real Chromium/WebGL acceptance for Narromine aircraft on desktop and phone.
// Build first: npm run build. Local server is started automatically.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium,devices} from 'playwright';
import {startStaticServer} from '../tools/narromine-visual-qa/run.mjs';

const out=process.env.FLIGHT_SCREENSHOT_DIR||'test-results/narromine-flight';
fs.mkdirSync(out,{recursive:true});
const ext=process.env.TOWN_URL||'';
const server=ext?null:await startStaticServer(path.resolve('dist/public'));
const url=ext||server.url;
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],
});

try {
  for(const [device,opts] of [
    ['desktop',{viewport:{width:960,height:600},deviceScaleFactor:1}],
    ['android',{...devices['Pixel 7']}],
  ]){
    const context=await browser.newContext({...opts,deviceScaleFactor:1});
    const page=await context.newPage();
    page.setDefaultTimeout(120000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/api/npc-chat',route=>route.abort('connectionrefused'));
    page.on('pageerror',console.error);
    const target=new URL(url);
    target.searchParams.set('mode','flight');
    await page.goto(target.href);
    await page.waitForFunction(()=>window.__town?.airport&&document.querySelector('#loading')?.hidden,
      null,{timeout:210000});

    const hud=page.locator('#narromine-flight-hud');
    const click=async name=>{
      const target=hud.getByRole('button',{name});
      if(!(await target.isVisible())&&device==='android')await hud.getByRole('button',{name:'Flight menu'}).click();
      await target.click();
    };
    const flight=()=>page.evaluate(()=>window.__town.flight());
    console.log(device,'loaded');
    const initial=await flight();
    assert.equal(initial.aircraft,'trainer');
    assert.equal(initial.view,1);
    assert.equal(initial.aircraftExteriorVisible,false,'No exterior mesh can obscure cockpit');
    assert.equal(initial.flightSkyVisible,true);
    assert(await hud.locator('.flight-horizon').isVisible());
    assert(initial.state.engine&&initial.state.onGround&&initial.state.airspeed===0);
    assert.match(await hud.innerText(),/High-wing/);
    assert.equal(Math.round(initial.state.heading*180/Math.PI),121);
    assert(await hud.isVisible());
    if(device==='android'){
      // Portrait first, then landscape; the view is not covered by a modal.
      for(const viewport of [{width:360,height:640},{width:851,height:393}]){
        await page.setViewportSize(viewport);
        const stick=page.locator('.flight-stick'),power=page.getByRole('slider',{name:'Throttle power'});
        assert(await stick.isVisible());assert(await power.isVisible());
        assert(!(await hud.getByRole('button',{name:'Throttle +'}).isVisible()),'Legacy buttons hidden in analogue mode');
        for(const locator of [stick,power,page.locator('#flight-instruments')]){
          const rect=await locator.boundingBox();
          assert(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=viewport.width+1&&rect.y+rect.height<=viewport.height+1,'Flight control fits viewport');
        }
        const cdp=await context.newCDPSession(page),box=await stick.boundingBox();
        await power.fill('60');
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:9,x:box.x+box.width/2,y:box.y+box.height*0.15}]});
        await page.waitForFunction(()=>window.__town.flight().controls.pitch>0.7);
        const advanced=await page.evaluate(()=>window.__town.stepFlight(1));
        assert(advanced.state.throttle>0.2,'Slider changes actual engine power while joystick is held');
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(()=>window.__town.flight().controls.pitch===0&&window.__town.flight().controls.roll===0);
        await cdp.detach();
        await hud.getByRole('button',{name:/Line up 11/}).click();
      }
      assert(!(await hud.getByRole('button',{name:'Switch aircraft'}).isVisible()),'Secondary actions collapsed');
      await click('Hold buttons');
      assert(await hud.getByRole('button',{name:'Throttle +'}).isVisible());
      assert(!(await page.locator('.flight-stick').isVisible()),'Analogue controls hidden in hold-button mode');
    }
    await page.screenshot({path:path.join(out,device+'-ready.png')});
    await click(/Switch aircraft/);
    assert.equal((await flight()).aircraft,'sport');
    await click(/Switch aircraft/);
    await click(/View/);
    assert.equal((await flight()).view,0);
    assert.equal((await flight()).aircraftExteriorVisible,true,'Chase camera restores exterior');
    const origin=await page.evaluate(()=>JSON.parse(localStorage.getItem('repository-town.save.v2')).pos);
    const cdp=device==='android'?await context.newCDPSession(page):null;
    async function touchHold(names){
      if(!cdp)return;
      const points=[];
      for(const [id,name] of names.entries()){
        const box=await page.getByRole('button',{name,exact:true}).boundingBox();
        assert.ok(box,'Touch control is laid out: '+name);
        points.push({id,x:box.x+box.width/2,y:box.y+box.height/2});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:points.length?'touchStart':'touchEnd',touchPoints:points});
      const expected={throttle:0,pitch:0,roll:0};
      for(const name of names){
        if(name==='Throttle +')expected.throttle=1;
        if(name==='Throttle −')expected.throttle=-1;
        if(name==='↑ Nose')expected.pitch=1;
        if(name==='↓ Nose')expected.pitch=-1;
      }
      await page.waitForFunction(expected=>{
        const actual=window.__town.flight().controls;
        return Object.keys(expected).every(k=>actual[k]===expected[k]);
      },expected,{timeout:60000});
    }
    let before=await page.evaluate(()=>window.__town.flight().state);
    assert.equal(before.onGround,true,device+': on runway');
    await page.evaluate(()=>document.activeElement?.blur?.());
    if(cdp)await touchHold(['Throttle +','↑ Nose']);
    else { await page.keyboard.down('w'); await page.keyboard.down('ArrowUp'); }
    const airborne=await page.evaluate(()=>window.__town.stepFlight(28));
    if(cdp)await touchHold([]);
    else { await page.keyboard.up('ArrowUp'); await page.keyboard.up('w'); }
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('repository-town.save.v2')).pos),origin);
    assert(airborne.state.altitude>20,device+': actual browser actor takes off');
    assert(airborne.state.airspeed>=28,device+': airspeed reaches rotation velocity');
    assert(airborne.state.x>before.x+100,device+': aircraft actually travels down the runway');
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(out,device+'-03-airborne-over-narromine.png')});
    await click(/View/);
    assert.equal((await flight()).aircraftExteriorVisible,false,'Exterior remains hidden when airborne');
    await page.screenshot({path:path.join(out,device+'-04-clear-cockpit.png')});
    await click(/View/);
    assert.equal((await flight()).aircraftExteriorVisible,true);
    await click('Landing assist');
    assert.equal((await flight()).landingAssist,true);
    const descending=await page.evaluate(()=>window.__town.stepFlight(6));
    assert(descending.state.verticalSpeed<0,'Descent assist commands actual flight dynamics');
    await click('Cancel landing assist');
    assert.equal((await flight()).landingAssist,false);

    // This tests ground contact, not a surveyed runway approach or landing skill.
    if(cdp)await touchHold(['Throttle −','↓ Nose']);
    else { await page.keyboard.down('s'); await page.keyboard.down('ArrowDown'); }
    let landed;
    for(let i=0;i<4;i++){
      landed=await page.evaluate(()=>window.__town.stepFlight(120));
      if(landed.state.onGround&&landed.state.airspeed<0.1)break;
    }
    if(cdp)await touchHold([]);
    else { await page.keyboard.up('s'); await page.keyboard.up('ArrowDown'); }
    assert.equal(landed.state.onGround,true,device+': landed');
    assert.equal(landed.state.altitude,0,device+': grounded');
    assert.ok(landed.state.airspeed<0.1,device+': stopped');
    await page.screenshot({path:path.join(out,device+'-06-landed-stopped.png')});

    await click(/Return to Town/);
    assert(!new URL(page.url()).searchParams.has('mode'));
    assert.equal((await flight()).flightSkyVisible,false);
    assert.deepEqual(await page.evaluate(()=>window.__town.state().pos),origin);
    await page.locator('#fly-now').click();
    assert.equal((await flight()).view,1);
    await click(/Return to Town/);
    assert.deepEqual(errors,[]);
    console.log(device,initial.state,airborne.state.altitude,landed.state.airspeed,origin);
    await context.close();
  }
}finally{await browser.close();await server?.close();}
