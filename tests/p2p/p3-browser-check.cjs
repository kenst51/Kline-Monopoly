// Usage: node tests/p2p/p3-browser-check.cjs PLAYWRIGHT_PACKAGE CHROMIUM_EXE OUTPUT_DIR [BASE_URL]
// Uses isolated browser contexts and the real PeerJS/WebRTC transport. No saved user profile.
const { chromium } = require(process.argv[2]);
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.argv[5] || 'http://127.0.0.1:5295';
const out = process.argv[4];
const report = { checks: [], errors: [], consoleErrors: [], failedRequests: [] };
const pages = [];
let browser;
let guestBrowser;
let activePage;

const fields = [
    ['Hoàn tiền bán công trình (%)', 'BuildingRefundPercent', 75, 50],
    ['Tiền bảo lãnh tù (K)', 'JailBail', 1250, 500],
    ['Tỷ lệ thế chấp (%)', 'MortgagePercent', 60, 50],
    ['Phí chuộc đất (%)', 'MortgageInterestPercent', 20, 10],
    ['Lượt bắt buộc đóng bảo lãnh', 'JailForcedPaymentTurns', 2, 3],
    ['Lượt ân xá miễn phí', 'JailAmnestyTurns', 4, 5],
    ['Hệ số tiền thuê (%)', 'RentMultiplierPercent', 150, 100],
    ['Hệ số thuế ô bàn cờ (%)', 'TaxMultiplierPercent', 0, 100],
    ['Xác suất xuất hiện sự kiện (%)', 'MarketEventChancePercent', 80, 35],
    ['Tỷ lệ cổ phần (%)', 'ShareStakePercent', 40, 25],
    ['Giá mua cổ phần (% giá đất)', 'ShareBuyPricePercent', 30, 40],
    ['Giá cổ phần khi Siết tín dụng (%)', 'ShareCreditCrunchPricePercent', 20, 35],
    ['Giá mua lại cổ phần (% giá đất)', 'ShareBuybackPricePercent', 45, 50],
    ['Phí phút bảo hiểm đầu (%)', 'InsuranceFirstMinutePercent', 10, 15],
    ['Bước tăng phí mỗi phút (%)', 'InsuranceAdditionalMinuteStepPercent', 3, 5],
    ['Phụ phí mỗi ô bảo hiểm khác (%)', 'InsuranceQuantitySurchargePercent', 25, 50],
    ['Thời gian bảo hiểm tối đa (phút)', 'InsuranceMaxMinutes', 3, 5],
    ['Tỷ lệ hạn mức vay (% giá đất)', 'LoanCollateralPercent', 65, 50]
];
const input = (page, name) => page.getByRole('spinbutton', { name, exact: true });
async function poll(read, expected, label, timeout = 30000) {
    const until = Date.now() + timeout;
    let actual;
    do {
        actual = await read();
        if (JSON.stringify(actual) === JSON.stringify(expected)) return actual;
        await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < until);
    assert.deepEqual(actual, expected, label);
}
async function step(name, run) {
    console.log(`Checking: ${name}`);
    await run();
    report.checks.push(name);
}
async function newPage(viewport = { width: 1280, height: 720 }, target = base, instance = browser) {
    const context = await instance.newContext({ viewport, storageState: { cookies: [], origins: [{ origin: base, localStorage: [
        { name: 'kline_monopoly_quality_v1', value: 'low' },
        { name: 'kline_monopoly_reduce_motion_v1', value: '1' }
    ] }] } });
    const page = await context.newPage();
    await page.bringToFront();
    pages.push(page);
    page.setDefaultTimeout(30000);
    page.on('pageerror', e => report.errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') report.consoleErrors.push(msg.text()); });
    page.on('requestfailed', req => report.failedRequests.push({ url: req.url().split('?')[0], error: req.failure()?.errorText }));
    await page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: target === base ? 'CHƠI NGAY' : 'Phòng & Người chơi', exact: true }).waitFor({ timeout: 90000 });
    const close = page.getByRole('button', { name: 'Đóng', exact: true });
    if (await close.isVisible()) await close.click();
    console.log(`Loaded ${new URL(target).pathname}: ${await page.evaluate(() => document.visibilityState)}`);
    return page;
}
async function edit(page, name, value) {
    await page.bringToFront();
    await input(page, name).fill(String(value));
    await input(page, name).press('Tab');
    await poll(() => input(page, name).inputValue(), String(value), name);
}
async function openMarket(page) {
    await page.bringToFront();
    const details = page.locator('.market-rule-editor');
    if (!await details.evaluate(node => node.open)) await details.locator('summary').click();
}
async function screenshot(page, name) { await page.screenshot({ path: path.join(out, `${name}.png`) }); }
async function readSaved(page) {
    await page.bringToFront();
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.waitForFunction(() => localStorage.getItem('kline_monopoly_save_v1') !== null);
    return page.evaluate(() => JSON.parse(localStorage.getItem('kline_monopoly_save_v1')));
}
async function verifyFields(page, custom = true) {
    await page.bringToFront();
    for (const [label, , value, fallback] of fields)
        await poll(() => input(page, label).inputValue(), String(custom ? value : fallback), label);
}
async function verifyLayout(page) {
    const overflow = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    assert.ok(overflow.document <= overflow.viewport + 1 && overflow.body <= overflow.viewport + 1, JSON.stringify(overflow));
    const overlap = await page.locator('.market-rule-row').evaluateAll(rows => rows.flatMap(row => {
        const children = [...row.children].map(node => node.getBoundingClientRect());
        return children.flatMap((a, i) => children.slice(i + 1).filter(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(() => row.textContent));
    }));
    assert.deepEqual(overlap, [], 'market editor controls overlap');
}

(async () => {
    await fs.mkdir(out, { recursive: true });
    const launchOptions = { headless: true, executablePath: process.argv[3], args: ['--use-angle=swiftshader', '--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
    browser = await chromium.launch(launchOptions);
    if (process.env.P3_SKIP_OFFLINE !== '1') {
    const offline = activePage = await newPage();
    await step('offline: edit every P3 value and both nested event fields', async () => {
        await offline.getByRole('button', { name: 'CHƠI NGAY', exact: true }).click();
        await offline.getByRole('button', { name: 'Luật nâng cao', exact: true }).click();
        for (const [label, , value] of fields) await edit(offline, label, value);
        await openMarket(offline);
        await edit(offline, 'Trọng số Bùng nổ du lịch', 9);
        await edit(offline, 'Thời lượng Bùng nổ du lịch (s)', 321);
        assert.match(await offline.locator('.rule-preset-status').textContent(), /Tùy chỉnh/);
    });
    for (const [width, height] of [[1280, 720], [1024, 600], [390, 844], [844, 390]]) {
        await step(`layout: ${width}x${height}`, async () => {
            await offline.setViewportSize({ width, height });
            await input(offline, 'Trọng số Bùng nổ du lịch').scrollIntoViewIfNeeded();
            await verifyLayout(offline);
            await screenshot(offline, `rules-${width}x${height}`);
        });
    }
    await step('offline: preset resets nested rules and numeric limits normalize', async () => {
        await offline.setViewportSize({ width: 1280, height: 720 });
        await offline.getByRole('button', { name: /^Sài Gòn Pro/ }).click();
        await verifyFields(offline, false);
        await openMarket(offline);
        await poll(() => input(offline, 'Trọng số Bùng nổ du lịch').inputValue(), '1.5', 'reset weight');
        await poll(() => input(offline, 'Thời lượng Bùng nổ du lịch (s)').inputValue(), '120', 'reset duration');
        await input(offline, 'Thời gian bảo hiểm tối đa (phút)').fill('99');
        await input(offline, 'Thời gian bảo hiểm tối đa (phút)').press('Tab');
        await poll(() => input(offline, 'Thời gian bảo hiểm tối đa (phút)').inputValue(), '5', 'clamp insurance');
        await offline.getByRole('button', { name: /^Cổ điển thuần/ }).click();
        assert.equal(await input(offline, 'Tỷ lệ cổ phần (%)').count(), 0);
        assert.equal(await offline.locator('.market-rule-editor').count(), 0);
        await offline.getByRole('button', { name: /^Sài Gòn Pro/ }).click();
        await verifyFields(offline, false);
    });
    await offline.context().close();
    }
    const host = activePage = await newPage(undefined, `${base}/online/host`);
    await step('P2P: create host using real PeerJS signaling', async () => {
        await host.getByText('Phòng sẵn sàng', { exact: true }).waitFor({ timeout: 60000 });
        report.room = (await host.locator('.room-code-val').textContent()).trim();
    });
    guestBrowser = await chromium.launch(launchOptions);
    const guest = activePage = await newPage(undefined, `${base}/online/join/${report.room}`, guestBrowser);
    report.browserSessions = 2;
    await step('P2P: independent guest connects and receives initial rules', async () => {
        await guest.bringToFront();
        // Let the joining tab finish its first Blazor render before activating the host.
        await guest.getByText('Người chơi trong phòng (2)', { exact: true }).waitFor({ timeout: 60000 });
        await host.bringToFront();
        await host.getByText('Người chơi trong phòng (2)', { exact: true }).waitFor({ timeout: 60000 });
        await guest.bringToFront();
        await guest.getByText('Người chơi trong phòng (2)', { exact: true }).waitFor();
        report.connection = await guest.locator('.room-code-hero').textContent();
        for (const page of [host, guest]) {
            await page.bringToFront();
            await page.getByRole('button', { name: 'Hình dáng & Luật chơi', exact: true }).click();
        }
        await verifyFields(guest, false);
        // Playwright isDisabled() does not classify FIELDSET itself as a disabled control.
        assert.notEqual(await guest.locator('fieldset').getAttribute('disabled'), null);
        assert.equal(await input(guest, 'Hệ số tiền thuê (%)').isDisabled(), true);
        await openMarket(guest);
        assert.equal(await input(guest, 'Trọng số Bùng nổ du lịch').isDisabled(), true);
    });
    activePage = host;
    await step('P2P: every P3 edit, P2 values and nested event fields sync live', async () => {
        for (const [label, , value] of fields) await edit(host, label, value);
        await openMarket(host);
        await edit(host, 'Trọng số Bùng nổ du lịch', 9);
        await edit(host, 'Thời lượng Bùng nổ du lịch (s)', 321);
        await verifyFields(guest);
        await poll(() => input(guest, 'Trọng số Bùng nổ du lịch').inputValue(), '9', 'guest event weight');
        await poll(() => input(guest, 'Thời lượng Bùng nổ du lịch (s)').inputValue(), '321', 'guest event duration');
        await input(guest, 'Trọng số Bùng nổ du lịch').scrollIntoViewIfNeeded();
        await screenshot(guest, 'guest-synced-rules');
    });
    await step('P2P: preset resets all rules on both peers', async () => {
        await host.bringToFront();
        await host.getByRole('button', { name: /^Cổ điển thuần/ }).click();
        await guest.bringToFront();
        await poll(() => guest.locator('.market-rule-editor').count(), 0, 'guest hides market settings');
        await host.bringToFront();
        await host.getByRole('button', { name: /^Sài Gòn Pro/ }).click();
        await verifyFields(guest, false);
        await openMarket(guest);
        await poll(() => input(guest, 'Thời lượng Bùng nổ du lịch (s)').inputValue(), '120', 'guest resets nested duration');
        for (const [label, , value] of fields) await edit(host, label, value);
        await openMarket(host);
        await edit(host, 'Trọng số Bùng nổ du lịch', 9);
        await edit(host, 'Thời lượng Bùng nổ du lịch (s)', 321);
        await verifyFields(guest);
    });
    let hostState;
    await step('P2P: start match and compare actual saved game configuration', async () => {
        await host.bringToFront();
        await host.getByRole('button', { name: /^Bắt đầu ván đấu/ }).click();
        await host.waitForURL('**/game');
        await guest.bringToFront();
        await guest.waitForURL('**/game');
        await host.getByRole('button', { name: 'Lưu', exact: true }).waitFor();
        await guest.getByRole('button', { name: 'Lưu', exact: true }).waitFor();
        hostState = await readSaved(host);
        const guestState = await readSaved(guest);
        assert.deepEqual(guestState.Config, hostState.Config);
        for (const [, property, value] of fields) assert.equal(guestState.Config[property], value, property);
        assert.equal(guestState.Config.MarketEventRules.TourismBoom.Weight, 9);
        assert.equal(guestState.Config.MarketEventRules.TourismBoom.DurationSeconds, 321);
        await screenshot(guest, 'guest-in-match');
    });
    activePage = guest;
    await step('P2P: reload guest, rejoin same room and restore identical P3 rules', async () => {
        await guest.reload();
        await guest.goto(`${base}/online/join/${report.room}`);
        await guest.waitForURL('**/game', { timeout: 60000 });
        await guest.getByRole('button', { name: 'Lưu', exact: true }).waitFor();
        const restored = await readSaved(guest);
        assert.deepEqual(restored.Config, hostState.Config);
        assert.deepEqual(restored.Players.map(p => p.Id), hostState.Players.map(p => p.Id));
        await screenshot(guest, 'guest-reconnected');
    });
    assert.deepEqual(report.errors, [], 'browser page exceptions');
    report.passed = true;
})().catch(async e => {
    report.passed = false;
    report.failure = e.stack;
    for (const [index, page] of pages.entries()) if (!page.isClosed()) {
        await fs.writeFile(path.join(out, `failure-${index}.txt`), await page.locator('body').innerText().catch(() => '')).catch(() => {});
        await screenshot(page, `failure-${index}`).catch(() => {});
    }
    process.exitCode = 1;
}).finally(async () => {
    if (browser) await browser.close();
    if (guestBrowser) await guestBrowser.close();
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
});
