// node tests/ui/mobile-saigon-check.cjs PLAYWRIGHT_PACKAGE CHROME_EXE OUTPUT_DIR [BASE_URL]
const { chromium } = require(process.argv[2]);
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.argv[5] || 'http://127.0.0.1:5295';
const out = process.argv[4];
const report = { case: process.env.MOBILE_SHAPES_ONLY || 'all', checks: [], errors: [], consoleErrors: [], failures: [], layouts: [] };
let browser;
let active;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function check(name, fn) { console.log(name); await fn(); report.checks.push(name); }
async function until(fn, label, timeout = 12000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await fn()) return; await sleep(100); }
    throw new Error(`Timed out: ${label}`);
}
async function diagnostics(page) { return page.evaluate(() => window.klineEngine3d.getDiagnostics()); }
async function start(shape = 'Vuông', players = 4) {
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
        storageState:{cookies:[],origins:[{origin:base,localStorage:[
            {name:'kline_monopoly_guide_seen_v1',value:'1'},
            {name:'kline_monopoly_quality_v1',value:'low'},
            {name:'kline_monopoly_reduce_motion_v1',value:'1'},
            {name:'kline_monopoly_theme',value:'light'}
        ]}]}});
    const page = active = await context.newPage();
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
    page.on('requestfailed',r=>report.failures.push({url:r.url().split('?')[0],error:r.failure()?.errorText}));
    page.setDefaultTimeout(15000);
    await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
    await page.getByRole('button',{name:'CHƠI NGAY',exact:true}).click({timeout:60000});
    await page.getByRole('button',{name:shape,exact:true}).click();
    for(let i=4;i<players;i++)await page.getByRole('button',{name:'Bot',exact:true}).click();
    await page.getByRole('button',{name:'Bắt đầu ván đấu',exact:true}).click({timeout:45000});
    await page.locator('#kline3dViewport canvas').waitFor({timeout:30000});
    await until(async()=>!!(await diagnostics(page))?.currentTokenScreen,'token ready');
    return page;
}
async function layout(page,w,h) {
    await page.setViewportSize({width:w,height:h});
    await sleep(250);
    const result=await page.evaluate(()=>{
        const viewport=document.querySelector('.viewport-3d').getBoundingClientRect();
        const selector=innerWidth<=900?'.hud-bottom-dock button,.hud-mobile-cam-triggers button':'.hud-bottom-dock button';
        const controls=[...document.querySelectorAll(selector)].filter(el=>el.getClientRects().length);
        return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,
            scene:{width:viewport.width,height:viewport.height},
            outside:controls.filter(el=>{const r=el.getBoundingClientRect();return r.x<0||r.right>innerWidth+1||r.bottom>innerHeight+1;}).map(el=>el.textContent.trim()),
            smallTargets:controls.filter(el=>{const r=el.getBoundingClientRect();return r.width<43.5||r.height<43.5;}).map(el=>el.textContent.trim())};
    });
    report.layouts.push(result);
    assert.equal(result.overflow,false,JSON.stringify(result));
    assert.deepEqual(result.outside,[],JSON.stringify(result));
    assert.ok(result.scene.width>100 && result.scene.height>100,JSON.stringify(result));
    if(w<=900)assert.deepEqual(result.smallTargets,[],JSON.stringify(result));
    await page.screenshot({path:path.join(out,`layout-${w}x${h}.png`)});
}
async function overview(page) {
    await page.getByRole('button',{name:'Toàn bàn',exact:true}).click();
    await until(async()=>{
        const d=await diagnostics(page);
        return d.cameraMode==='top' && d.boardCorners.every(([x,y])=>Math.abs(x)<=1&&Math.abs(y)<=1);
    },'whole board within camera');
}
(async()=>{
    await fs.mkdir(out,{recursive:true});
    browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
    let page;
    if (!process.env.MOBILE_SHAPES_ONLY) {
    page=await start();
    await check('Portrait starts following the current token',async()=>{
        const d=await diagnostics(page);assert.equal(d.cameraMode,'follow');
        assert.ok(d.currentTokenScreen.slice(0,2).every(n=>Math.abs(n)<0.9));
        assert.equal(await page.locator('.hud-player-card:visible').count(),4);
    });
    await check('A real drag pauses follow and Return restores it',async()=>{
        const r=await page.locator('#kline3dViewport canvas').boundingBox();
        await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
        await page.mouse.down();await page.mouse.move(r.x+r.width/2+45,r.y+r.height/2+20,{steps:6});await page.mouse.up();
        assert.equal((await diagnostics(page)).cameraMode,'manual');
        await page.getByRole('button',{name:'Về quân',exact:true}).click();
        assert.equal((await diagnostics(page)).cameraMode,'follow');
    });
    await check('Primary actions remain reachable at seven viewports',async()=>{
        for(const [w,h] of [[320,568],[360,740],[390,844],[430,932],[740,360],[844,390],[1366,768]])await layout(page,w,h);
    });
    await page.setViewportSize({width:390,height:844});
    await check('Overview fits the complete board and survives rotation',async()=>{
        await overview(page);await page.setViewportSize({width:844,height:390});await sleep(300);
        assert.equal((await diagnostics(page)).cameraMode,'top');
        await page.setViewportSize({width:390,height:844});await sleep(300);
        assert.equal((await diagnostics(page)).cameraMode,'top');
        await page.screenshot({path:path.join(out,'overview-square.png')});
    });
    await check('Tap a tile, read its summary, open and close a focused deed',async()=>{
        const d=await diagnostics(page);const tile=d.tileCenters.find(t=>t.index===1);
        const canvas=await page.locator('#kline3dViewport canvas').boundingBox();
        await page.touchscreen.tap(canvas.x+(tile.screen[0]+1)*canvas.width/2,canvas.y+(1-tile.screen[1])*canvas.height/2);
        await page.locator('.tile-summary').getByText('Đang xem',{exact:true}).waitFor();
        assert.equal((await diagnostics(page)).cameraMode,'top','a tap must not become a camera drag');
        const selected=await page.locator('.tile-summary-heading strong').innerText();assert.ok(selected);
        await page.getByRole('button',{name:'Chi tiết',exact:true}).click();
        await page.getByRole('dialog').waitFor();
        assert.equal(await page.locator('.title-deed-modal').evaluate(el=>el.contains(document.activeElement)),true);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.locator('.title-deed-modal').evaluate(el=>el.contains(document.activeElement)),true);
        await page.screenshot({path:path.join(out,'deed-mobile.png')});
        await page.keyboard.press('Escape');await page.locator('.title-deed-modal').waitFor({state:'hidden'});
        assert.equal(await page.locator('.tile-summary-heading strong').innerText(),selected);
    });
    await check('Overview and the inspected tile survive a real dice roll',async()=>{
        const selected=await page.locator('.tile-summary-heading strong').innerText();
        await page.getByRole('button',{name:'Tung 2 viên',exact:true}).click();
        await until(async()=>await page.getByRole('button',{name:'Kết thúc lượt',exact:true}).isVisible()
            || await page.locator('.modal-backdrop').count()>0
            || await page.getByRole('button',{name:/Tung thêm/}).isVisible(),'roll completed',18000);
        assert.equal((await diagnostics(page)).cameraMode,'top');
        assert.equal(await page.locator('.tile-summary-heading strong').innerText(),selected);
        // The default first-lap restriction must still prevent buying.
        assert.equal(await page.getByRole('button',{name:/^Mua .*\(/}).count(),0);
    });
    await check('Return to the current token restores follow',async()=>{
        for(let i=0;i<4 && await page.locator('.card-dialog').count();i++){
            const reveal=page.getByRole('button',{name:'Mở thẻ',exact:true});
            if(await reveal.isVisible())await reveal.click();
            const accept=page.getByRole('button',{name:'Thực hiện',exact:true});
            if(await accept.isVisible())await accept.click();
            await sleep(600);
        }
        await page.getByRole('button',{name:'Về quân',exact:true}).click();
        await until(async()=>{const d=await diagnostics(page);return d.cameraMode==='follow'&&d.currentTokenScreen.slice(0,2).every(n=>Math.abs(n)<0.9);},'follow restored');
    });
    await page.context().close();
    }
    for(const [label,shape,count] of [['rectangle','Chữ nhật',4],['circle','Vòng tròn',4],['winding-expanded','Uốn lượn',6]]){
        if(process.env.MOBILE_SHAPES_ONLY && process.env.MOBILE_SHAPES_ONLY!==label)continue;
        page=await start(shape,count);
        await check(`${label}: overview, resize and player list`,async()=>{
            await overview(page);const d=await diagnostics(page);assert.equal(d.tileCenters.length,count===6?48:40);
            if(count>4){await page.getByRole('button',{name:'Người chơi (6)',exact:true}).click();assert.equal(await page.locator('.hud-player-card:visible').count(),6);await page.getByRole('button',{name:'Thu gọn (6)',exact:true}).click();}
            await page.setViewportSize({width:844,height:390});await sleep(250);
            assert.equal((await diagnostics(page)).cameraMode,'top');
            await page.screenshot({path:path.join(out,`${label}.png`)});
        });
        await page.context().close();
    }
    assert.deepEqual(report.errors,[],'browser exceptions');
    report.passed=true;
})().catch(async error=>{
    report.passed=false;report.error=error.stack;console.error(error);
    if(active&&!active.isClosed())await active.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});
    process.exitCode=1;
}).finally(async()=>{
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
    if(browser)await browser.close();
});
