const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    headless: true
  });

  try {
    const page = await browser.newPage({
      timezoneId: 'America/Argentina/Buenos_Aires',
      locale: 'es-AR'
    });

    await page.goto('https://farmaciasbragado.com.ar/', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });

    await page.getByText(/Guardia hasta las/i)
      .nth(1).waitFor({ timeout: 60000 });

    const datos = await page.evaluate(() => {
      const elementos = [...document.querySelectorAll('body *')];

      const horarios = elementos.filter(e =>
        e.children.length === 0 &&
        /Guardia hasta las\s+\d{1,2}:\d{2}/i.test(e.textContent)
      );

      return horarios.map(e => {
        let tarjeta = e;

        while (tarjeta &&
          !/\b\d{4}\s*-\s*\d{6,8}\b/.test(tarjeta.innerText || '')) {
          tarjeta = tarjeta.parentElement;
        }

        if (!tarjeta) throw Error('Tarjeta incompleta');

        const lineas = tarjeta.innerText.split('\n')
          .map(s => s.trim()).filter(Boolean);

        const telefono = tarjeta.innerText.match(
          /\b\d{4}\s*-\s*\d{6,8}\b/
        )[0];

        const hora = e.textContent.match(
          /(\d{1,2}):(\d{2})/
        );

        const indice = lineas.findIndex(s =>
          /Guardia hasta las/i.test(s)
        );

        return {
          nombre: lineas[0],
          direccion: lineas.slice(1, indice).join(' '),
          telefono,
          fin: Number(hora[1]) + Number(hora[2]) / 60
        };
      });
    });

    console.log('Farmacias encontradas:', datos);

    if (datos.length !== 2 ||
        datos.some(d => !d.nombre || !d.direccion ||
          !d.telefono || !Number.isFinite(d.fin) ||
          d.fin < 0 || d.fin >= 24)) {
      throw Error('No se encontraron dos guardias completas');
    }

    const placa = await browser.newPage({
      timezoneId: 'America/Argentina/Buenos_Aires'
    });

    await placa.goto(
      'file://' + path.resolve('site/index.html')
    );

    await placa.waitForFunction(
      () => img.complete && img.naturalWidth > 0
    );

    const resultado = await placa.evaluate(datos => {
      const fecha = localDate();
      document.getElementById('date').value = fecha;

      datos.forEach((d, i) => {
        document.getElementById('f' + i + '0').value = d.nombre;
        document.getElementById('f' + i + '1').value = d.direccion;
        document.getElementById('f' + i + '2').value = d.telefono;

        schedules[i] = [
          8, d.fin <= 8 ? d.fin + 16 : d.fin - 8
        ];
      });

      draw();

      return {
        fecha,
        png: document.getElementById('canvas')
          .toDataURL('image/png').split(',')[1]
      };
    }, datos);

    fs.writeFileSync(
      'site/farmacias-hoy.png',
      Buffer.from(resultado.png, 'base64')
    );

    fs.writeFileSync(
      'site/estado.json',
      JSON.stringify({ fecha: resultado.fecha })
    );

    console.log('Placa generada correctamente');

  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
