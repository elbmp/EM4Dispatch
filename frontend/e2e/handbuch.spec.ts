import { expect, test, type Page } from '@playwright/test';

const funde = (page: Page) => page.locator('.sf-funde');
async function suche(page: Page, eingabe: string) {
  const fenster = page.getByRole('dialog', { name: 'Suche' });
  if (!(await fenster.isVisible())) await page.getByRole('button', { name: 'Suche' }).click();
  await fenster.getByRole('textbox').fill(eingabe);
}

test.beforeEach(async ({ page }) => {
  await page.route('https://api.github.com/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/v1/changelog', (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { dispatch: [{ title: 'Neue <b>Kacheln</b>', notes: '### Neu\n- Erste Zeile\n- Die Kachelofenansicht ist da', published_at: '2026-12-28' }], mod: [] } }));
  await page.goto('/handbuch/index.html');
});

for (const [eingabe, treffer] of [
  ['04/49-01', '04/49-01'],
  ['4vlf1', '04/49-01'],
  ['tlf4000', '02/26-01'],
  ['hfl', '01/48-01'],
  ['64/82-01', '64/82-01'],
  ['41-NEF-1', '64/82-01'],
  ['Atmeschutz', '01/48-01'],
  ['Höhenretung', 'Höhenrettung im Hafen'],
  ['hoehenrettung', 'Höhenrettung im Hafen'],
  ['Alarmmonitro', 'Alarmmonitor'],
  ['bma', 'Brandmeldeanlagen'],
  ['cinemax', 'Cinemaxx'],
]) {
  test(`Handbuch-Suche findet ${treffer} mit "${eingabe}"`, async ({ page }) => {
    await suche(page, eingabe);
    await expect(funde(page).locator('b').filter({ hasText: new RegExp(`^${treffer}$`) })).toBeVisible();
  });
}

test('Handbuch-Suche verwechselt kurze Rufnamen nicht', async ({ page }) => {
  await suche(page, 'xyz');
  await expect(funde(page)).toHaveText('Nichts gefunden.');
  await suche(page, 'rth');
  await expect(funde(page)).not.toContainText('RTW');
});

test('Handbuch-Suche zeigt Treffer im Titel zuerst', async ({ page }) => {
  await suche(page, 'rwt');
  await expect(funde(page).locator('b').first()).toHaveText('01/83-01');
  await suche(page, 'wache 4');
  await funde(page).locator('a').first().click();
  await expect(page).toHaveURL(/#wache-4$/);
  await expect(page.locator('#wache-4 h1')).toBeInViewport();
});

test('Handbuch-Suche findet auch Neuigkeiten, trotz Tippfehler', async ({ page }) => {
  await suche(page, 'kachelofnansicht');
  const fund = funde(page).locator('a');
  await expect(fund.locator('b')).toHaveText('Neue <b>Kacheln</b>');
  await expect(fund.locator('span')).toHaveText('Leitstelle, 28. Dezember 2026. Die Kachelofenansicht ist da');
  await expect(fund).toHaveAttribute('href', 'https://elbmp.de/neuigkeiten.html#leitstelle-2026-12-28');
  await page.keyboard.press('ArrowDown');
  await expect(fund).toBeFocused();
});

test('Handbuch-Überschriften haben eindeutige, funktionierende Links', async ({ page }) => {
  const ids = await page.locator('[id]').evaluateAll((alle) => alle.map((e) => e.id));
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  const ziele = await page.locator('a[href^="#"]').evaluateAll((alle) => alle.map((a) => (a as HTMLAnchorElement).hash.slice(1)));
  expect(ziele.filter((id) => !ids.includes(id))).toEqual([]);

  await page.goto('about:blank');
  await page.goto('/handbuch/index.html#04-49-01');
  await expect(page.locator('[id="04-49-01"]')).toBeInViewport();
});

test('Handbuch merkt sich die dunkle Ansicht', async ({ page }) => {
  const hintergrund = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const hell = await hintergrund();
  await page.getByRole('button', { name: 'Dunkle Ansicht' }).click();
  await expect.poll(hintergrund).not.toBe(hell);
  await page.reload();
  await expect.poll(hintergrund).not.toBe(hell);
});

test('Handbuch zählt Kräfte, Material und Springer eines Einsatzes', async ({ page }) => {
  await page.goto('/handbuch/index.html#einsatz-zusammenstellen');
  const waehle = async (wache: string, ...fahrzeuge: string[]) => {
    await page.locator('#einsatzwache').getByRole('button', { name: wache }).click();
    for (const f of fahrzeuge) await page.locator(`#einsatzwahl [data-r="${f}"]`).click();
  };
  const ergebnis = page.locator('#einsatz');
  await waehle('Wache 4 Neustadt', '04/48-01', '04/49-01');
  await expect(ergebnis.locator('h3')).toHaveText('2 Einheiten, 8 bis 10 Einsatzkräfte');
  await expect(ergebnis).toContainText('2750 l Wasser');
  await expect(ergebnis).toContainText('8 Atemschutzgeräte');
  await waehle('Wache 4 Neustadt', '04/59-01');
  await expect(ergebnis.locator('h3')).toHaveText('3 Einheiten, 10 Einsatzkräfte');
  await waehle('Wache 1 Innenstadt', '01/56-01', '01/96-01');
  await expect(ergebnis.locator('.hinweis')).toContainText('Wache 1 hat nur 2 Springer');
  await ergebnis.getByRole('button', { name: 'Alle entfernen' }).click();
  await expect(ergebnis).toHaveText('Noch kein Fahrzeug ausgewählt.');
});

test('Handbuch findet Unterbaumaterial, Behandlungsplatz, Sprungpolster und Spineboards an den richtigen Fahrzeugen', async ({ page }) => {
  await page.goto('/handbuch/index.html#ausruestung');
  const fahrzeuge = async (material: string) => {
    await page.locator('#material').getByRole('button', { name: material, exact: true }).click();
    return (await page.locator('#funde b').allTextContents()).sort();
  };
  expect(await fahrzeuge('Unterbaumaterial')).toEqual(['01/48-01', '01/48-02', '02/48-01', '02/52-01', '03/48-01', '04/48-01', '11/48-01', '31/48-01', 'AB-Rüst']);
  expect(await fahrzeuge('Behandlungsplatz (BHP)')).toEqual(['01/96-01', 'AB-MANV']);
  expect(await fahrzeuge('Sprungpolster')).toEqual(['01/48-01', '02/48-01', '04/48-01']);
  expect(await fahrzeuge('Spineboards')).toEqual(['01/48-01', '01/48-02', '01/83-01', '01/96-01', '02/48-01', '02/52-01', '02/83-01', '02/84-01', '02/86-09', '03/48-01', '03/83-01', '03/83-02', '04/48-01', '04/49-01', '04/87-01', '06/83-01', '06/83-02', '11/48-01', '31/48-01', '49/83-01', '49/83-02', '64/83-01', '64/83-02', '64/83-09', 'AB-MANV', 'AB-Rüst', 'Christoph 112', 'Christoph Elbstadt']);
  expect(await fahrzeuge('Wasser')).not.toContain('AB-Mulde');
});

test('Handbuch zeigt Bilder groß an', async ({ page }) => {
  await page.goto('/handbuch/index.html#04-49-01');
  const gross = page.locator('#gross');
  await page.locator('.fz [data-gross="04-49-01"]').click();
  await expect(gross).toBeVisible();
  await expect(gross.locator('h2')).toHaveText(/^04\/49-01/);
  await expect(gross).toContainText('Tierrettungsbox');
  await page.keyboard.press('ArrowRight');
  await expect(gross.locator('h2')).toHaveText(/^04\/59-01/);
  await gross.getByRole('button', { name: 'Schließen' }).click();
  await expect(gross).toBeHidden();
  const fehlend = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-gross]')].map((b) => b.dataset.gross ?? '').filter((id) => !document.getElementById(id)));
  expect(fehlend).toEqual([]);
});

test('Handbuch markiert das Kapitel in der Navigation', async ({ page }) => {
  await page.goto('/handbuch/index.html');
  const aktiv = page.locator('#klappe [aria-current]');
  await expect(aktiv).toHaveText('Vorwort');
  if (!(await aktiv.isVisible())) await page.locator('#klappe summary').click();
  await page.locator('#klappe').getByRole('link', { name: 'Notarztwache Hansen Klinik' }).click();
  await expect(aktiv).toHaveText('Notarztwache Hansen Klinik');
  await expect(page.locator('#wache-hansen-klinik h1')).toBeInViewport();
});

test('Handbuch zeigt Wachen und Werkzeuge als eigene Seiten', async ({ page }) => {
  await page.locator('#standorte').scrollIntoViewIfNeeded();
  const wache = page.locator('#wache a');
  await wache.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => history.state?.y === scrollY && scrollY > 0);
  const vorher = await page.evaluate(() => scrollY);
  await wache.click();
  await expect(page.locator('main > section:visible')).toHaveCount(1);
  await expect(page.locator('#wache-4 h1')).toBeInViewport();
  await expect(page).toHaveTitle('Feuerwache 4 Neustadt | Handbuch Elbstadt');
  await page.goBack();
  await expect(page.locator('#vorwort')).toBeVisible();
  await expect(page.locator('#wache-4')).toBeHidden();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(vorher);
});

test('Handbuch führt von der Übersicht der Brandmeldeanlagen zur Lagekarte', async ({ page }) => {
  await page.goto('/handbuch/index.html#brandmeldeanlagen');
  await expect(page.locator('#bma-karte a')).toHaveCount(13);
  await page.locator('#bma-liste').getByRole('link', { name: 'Aerofuel' }).click();
  await expect(page.locator('#bma-aerofuel')).toBeInViewport();
  // Every line of the table needs its detectors, and every plan its picture.
  expect(await page.locator('.linien td:last-child').evaluateAll((alle) => alle.filter((z) => !z.textContent).length)).toBe(0);
  const bilder = page.locator('.lageplaene img');
  await expect(bilder).toHaveCount(10);
  for (const b of await bilder.all()) {
    await b.scrollIntoViewIfNeeded();
    await expect.poll(() => b.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await page.locator('[data-gross="BMA-Aerofuel-Halle-1"]').click();
  await expect(page.locator('#gross h2')).toHaveText('Aerofuel, Halle 1');
});

test('Springer-Rechner lässt die Besatzung des VLF wählen', async ({ page }) => {
  await page.goto('/handbuch/index.html#springer-rechner');
  await page.getByRole('group', { name: 'Besatzung' }).getByRole('button', { name: '2' }).click();
  await page.locator('#planer [data-r="04/49-01"]').click();
  await expect(page.locator('#plaetze')).toHaveText('2 von 4 Springern frei');
});

test('Handbuch zeigt Feuerwachen rot und Rettungswachen blau, in der Liste und auf der Karte', async ({ page }) => {
  const farbe = (auswahl: string, pseudo?: string) => page.locator(auswahl).evaluate((e, p) => getComputedStyle(e, p).backgroundColor, pseudo);
  for (const [nr, erwartet] of [['1', 'rgb(217, 0, 0)'], ['VAW', 'rgb(217, 0, 0)'], ['UK', 'rgb(16, 43, 68)'], ['64', 'rgb(16, 43, 68)'], ['HK', 'rgb(16, 43, 68)']]) {
    expect(await farbe(`.inhalt [data-nr="${nr}"]`, '::before'), `Liste ${nr}`).toBe(erwartet);
    expect(await farbe(`#plan [data-nr="${nr}"]`), `Karte ${nr}`).toBe(erwartet);
  }
});

test('Handbuch-Suche schlägt etwas vor, bevor jemand tippt, und schließt mit Escape', async ({ page }) => {
  await page.keyboard.press('Control+k');
  await expect(funde(page).locator('b')).toHaveText(['Installation mit dem Hub', 'Neue Namen', 'Neue <b>Kacheln</b>']);
  await funde(page).locator('a').first().click();
  await expect(page).toHaveURL(/#installation$/);
  await suche(page, 'springer');
  await page.waitForTimeout(400);
  // The window keeps its height while it fades out.
  const hoehen = await page.locator('.suchfenster').evaluate(async (d: HTMLDialogElement) => {
    const vorher = d.offsetHeight;
    d.close();
    await new Promise(requestAnimationFrame);
    return [vorher, d.offsetHeight || vorher];
  });
  expect(hoehen[1]).toBe(hoehen[0]);
  await suche(page, 'springer');
  await page.keyboard.press('Escape');
  await expect(page.locator('.suchfenster')).toBeHidden();
});

test('Handbuch klappt die Seiten auf dem Handy in ein Menü', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const menue = page.getByRole('button', { name: 'Menü' }), ziel = page.getByRole('link', { name: 'Neuigkeiten' });
  await expect(ziel).toBeHidden();
  await menue.click();
  await expect(ziel).toBeVisible();
  await expect(menue).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(ziel).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('Handbuch bestätigt das Kopieren eines Links mit einem Häkchen', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const marke = page.locator('#vorwort h1 .marke'), meldung = page.locator('#meldung');
  await marke.click();
  await expect(marke).toHaveClass(/kopiert/);
  await expect(meldung).toHaveText('Link kopiert');
  await expect(meldung.locator('.haken')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#vorwort$/);
  await expect(meldung).toBeHidden();
  await expect(marke).not.toHaveClass(/kopiert/);
});

test('Handbuch lädt einmal zum Discord ein und merkt sich die Antwort', async ({ page }) => {
  await page.clock.install();
  await page.reload();
  const einladung = page.getByRole('status', { name: 'Einladung zum Discord' });
  await page.clock.runFor(20_000);
  await expect(einladung).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(einladung.getByRole('link', { name: 'Beitreten' })).toHaveAttribute('href', /^https:\/\/discord\.gg\//);
  await einladung.getByRole('button', { name: 'Schließen' }).click();
  await page.clock.runFor(1_000);
  await expect(einladung).toHaveCount(0);
  await page.reload();
  await page.clock.runFor(60_000);
  await expect(einladung).toHaveCount(0);

  await page.clock.setSystemTime(Date.now() + 15 * 864e5);
  await page.reload();
  await page.clock.runFor(30_000);
  await einladung.getByRole('button', { name: 'Bin schon dabei' }).click();
  await page.clock.setSystemTime(Date.now() + 400 * 864e5);
  await page.reload();
  await page.clock.runFor(60_000);
  await expect(einladung).toHaveCount(0);
});
