// Browsertest: node tests/app.test.js  (braucht Playwright mit Chromium)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const DIR = process.env.APP_DIR || path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(DIR, p), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'text/plain' }); r.end(e ? '' : b); }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'de-CH', timezoneId: 'Europe/Zurich', acceptDownloads: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  pg.setDefaultTimeout(5000);
  await pg.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  const shot = n => SHOTS && pg.screenshot({ path: `${SHOTS}/${n}.png` });
  const tab = t => pg.click(`nav [data-tab=${t}]`), txt = s => pg.locator(s).innerText();
  const pick = async (d, n) => { await pg.fill(`#g${d}Q`, n); await pg.press(`#g${d}Q`, 'Enter'); };
  await pg.goto(url); await pg.waitForSelector('.empty'); await shot('1-leer');

  // Person mit Geburtstag, doppelter Name, ungültiges Datum
  await tab('persons'); await pg.click('#fab'); await pg.fill('#pName', 'Anna'); await pg.fill('#pBirth', '31.02.2015'); await pg.click('#pSave');
  assert.match(await txt('#pErr'), /ungültig/); await pg.fill('#pBirth', '3,5,2015'); await pg.click('#pSave'); await pg.waitForSelector('#sheetPerson', { state: 'hidden' });
  await pg.click('#fab'); await pg.fill('#pName', 'anna'); await pg.click('#pSave'); assert.match(await txt('#pErr'), /gibt es schon/);
  await pg.click('#pCancel'); await pg.click('#dialogOk');

  // Geschenk 1: Geld von zwei neuen Personen, Weihnachten vorgeschlagen
  await tab('gifts'); await pg.click('#fab'); assert.equal(await pg.inputValue('#gOcc'), 'o-weihnachten');
  await pg.click('#gSave'); assert.match(await txt('#gErr'), /beschenkt/);
  await pg.click('#gToSug >> text=Anna'); await pick('From', 'Oma Rosa'); await pick('From', 'Opa Hans');
  await pg.click('#gDateSug button'); assert.equal(await pg.inputValue('#gDate'), '2026-12-24');
  await pg.click('[data-kind=money]'); await pg.click('#gSave'); assert.match(await txt('#gErr'), /Betrag/);
  await pg.fill('#gAmount', "1'100,50"); await shot('2-formular'); await pg.click('#gSaveNext');
  await pg.waitForFunction(() => document.getElementById('gToSel').children.length === 0);
  // Geschenk 2: Ausflug, neuer Anlass, Schreibversuch von HTML
  await pick('To', 'Oma Rosa'); await pick('From', 'Anna'); await pg.selectOption('#gOcc', '__new'); await pg.fill('#gOccNew', 'Muttertag');
  await pg.fill('#gDate', '2025-05-11'); await pg.click('[data-kind=trip]'); await pg.fill('#gWhat', 'Zoo <img src=x onerror=alert(1)>'); await pg.click('#gSave2');
  await pg.waitForSelector('#sheetGift', { state: 'hidden' });
  // Geschenk 3: Geburtstag schlägt Datum der Person vor; nicht übernommener Name wird gemeldet
  await pg.click('#fab'); await pick('To', 'Anna'); await pg.fill('#gFromQ', 'Opa'); await pg.selectOption('#gOcc', 'o-geburtstag'); await pg.fill('#gDate', '2026-06-01');
  await pg.click('#gDateSug button'); assert.equal(await pg.inputValue('#gDate'), '2026-05-03'); await pg.fill('#gWhat', 'Velo'); await pg.fill('#gAmount', '300');
  await pg.click('#gSave'); assert.match(await txt('#gErr'), /noch nicht/); await pg.click('#gFromSug >> text=Opa Hans'); await pg.click('#gSave'); await pg.waitForSelector('#sheetGift', { state: 'hidden' });
  assert.equal(await pg.locator('#giftList .row').count(), 3); assert.equal(await pg.locator('#giftList img').count(), 0); assert(await pg.isVisible('#backupBanner')); await shot('3-liste');
  await pg.fill('#q', 'oma zoo'); assert.equal(await pg.locator('#giftList .row').count(), 1); await pg.fill('#q', '');

  // Zusammenstellung
  await tab('persons'); await shot('4-personen'); await pg.click('#personList >> text=Anna');
  assert.match(await txt('#dSeg'), /Erhalten \(2\)\s+CHF 1.400\.50\s+Geschenkt \(1\)\s+ohne Betrag/); assert.match(await txt('#dList'), /von Oma Rosa, Opa Hans/); await shot('5-person');
  await pg.click('[data-dir=from]'); assert.match(await txt('#dList'), /an Oma Rosa/); await pg.click('#dClose');
  await pg.click('#personList >> text=Opa Hans'); assert.match(await txt('#dSeg'), /Geschenkt \(2\)\s+CHF 850\.25/); assert.match(await txt('#dList'), /Anteil 550\.25/); await shot('9-anteil');
  await pg.click('#dEdit'); await pg.click('#pDelete'); assert.match(await txt('#dialogText'), /kann deshalb nicht/); await pg.click('#dialogOk'); await pg.click('#pCancel'); await pg.click('#dClose');
  await tab('occasions'); assert.match(await txt('#occasionList'), /Muttertag/); await shot('6-anlaesse');

  // Backup, Löschen, Wiederherstellen
  await tab('more'); await shot('7-mehr');
  const dl = async b => { const [d] = await Promise.all([pg.waitForEvent('download'), pg.click(b)]); return fs.readFileSync(await d.path(), 'utf8'); };
  const bk = await dl('#btnExport'); assert.equal(JSON.parse(bk).data.gifts.length, 3); await pg.waitForFunction(() => /Letztes Backup/.test(document.getElementById('lastBackupInfo').textContent));
  const csv = await dl('#btnCsv'); assert(csv.startsWith('\uFEFF"Datum";')); assert.equal(csv.split('\r\n').length, 4);
  await tab('gifts'); await pg.click('#giftList >> text=Velo'); await pg.click('#gDelete'); await pg.click('#dialogOk'); await pg.waitForSelector('#sheetGift', { state: 'hidden' }); assert.equal(await pg.locator('#giftList .row').count(), 2);
  await tab('more'); const bad = JSON.parse(bk); bad.data.gifts.push({ id: 'x', date: 'kaputt' });
  const imp = async b => { await pg.setInputFiles('#importFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(b) }); await pg.waitForSelector('#dialog:not([hidden])'); };
  await imp('{"app":"anders"}'); assert.match(await txt('#dialogText'), /kein Geschenkebuch/); await pg.click('#dialogOk'); await pg.waitForTimeout(100);
  await imp(JSON.stringify(bad)); assert.match(await txt('#dialogText'), /Übersprungen \(fehlerhaft\): 1/); await pg.click('#dialogOk');
  await tab('gifts'); await pg.waitForFunction(() => document.querySelectorAll('#giftList .row').length === 3);

  // Neu laden, offline neu laden, Version
  await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(500); await ctx.setOffline(true); srv.closeAllConnections(); srv.close();
  await pg.reload(); await pg.waitForSelector('#giftList .row'); assert.equal(await pg.locator('#giftList .row').count(), 3);
  await tab('more'); await pg.waitForFunction(() => /^v\d+$/.test(document.getElementById('versionTag').textContent)); assert.deepEqual(errs, []);

  // Schreibfehler: Formular bleibt offen. Lesefehler: Sperrbild, Daten unverändert
  await tab('gifts'); await pg.click('#giftList >> text=Velo'); await pg.fill('#gNote', 'neu');
  await pg.evaluate(() => { const p = IDBDatabase.prototype; p._t = p.transaction; p.transaction = () => { throw new Error('Test'); }; });
  await pg.click('#gSave'); await pg.waitForFunction(() => /fehlgeschlagen/.test(document.getElementById('toast').textContent)); assert(await pg.isVisible('#sheetGift'));
  await pg.addInitScript(() => { const p = IDBDatabase.prototype; p._t = p.transaction; p.transaction = () => { throw new Error('Test'); }; });
  await pg.reload(); await pg.waitForSelector('#loadError:not([hidden])');
  await pg.evaluate(() => { IDBDatabase.prototype.transaction = IDBDatabase.prototype._t; }); await pg.click('#btnRetry'); await pg.waitForSelector('#giftList .row');
  assert.equal(await pg.locator('#giftList .row').count(), 3);
  assert(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (SHOTS){ await pg.emulateMedia({ colorScheme: 'dark' }); await shot('8-dunkel'); }
  console.log('Alle Tests bestanden'); await br.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
