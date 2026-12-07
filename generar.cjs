const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');

(async () => {
  const api = 'https://api.farmaciasbragado.com.ar/api_v1/guardias/getToday';

  const response = await fetch(api, {
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    throw new Error('Error API: HTTP ' + response.status);
  }

  const data = await response.json();
  console.log('Datos recibidos de la API');

  const server = http.createServer((req, res) => {
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(fs.readFileSync('site/index.html'));
    } else {
      res.statusCode = 404;
      res.end();
    }
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));

  let browser;
  try {
    browser = await chromium.launch({ headless: true });

    const page = await browser.newPage({
      timezoneId: 'America/Argentina/Buenos_Aires'
    });

    page.on('pageerror', e => console.error(e.message));

    await page.route(api, route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(data)
    }));

    await page.goto('http://127.0.0.1:' + server.address().port);

    try {
      await page.waitForFunction(
        () => window.mnReady?.(),
        {},
        { timeout: 60000 }
      );
    } catch (e) {
      console.error(await page.locator('#status').textContent());
      throw e;
    }

    const result = await page.evaluate(() => {
      draw();
      return {
        fecha: document.getElementById('date').value,
        png: document.getElementById('canvas')
          .toDataURL('image/png').split(',')[1]
      };
    });

    fs.writeFileSync('site/farmacias-hoy.png',
      Buffer.from(result.png, 'base64'));

    fs.writeFileSync('site/estado.json',
      JSON.stringify({ fecha: result.fecha }));

    console.log('Placa generada correctamente');

  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
