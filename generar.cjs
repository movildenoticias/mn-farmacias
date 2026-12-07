const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
(async()=>{
 const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync('site/index.html'));}else{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({timezoneId:'America/Argentina/Buenos_Aires'});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.mnReady?.(),{},{timeout:30000});
 const result=await page.evaluate(()=>{draw();return {fecha:document.getElementById('date').value,png:document.getElementById('canvas').toDataURL('image/png').split(',')[1]};});
 fs.writeFileSync('site/farmacias-hoy.png',Buffer.from(result.png,'base64'));
 fs.writeFileSync('site/estado.json',JSON.stringify({fecha:result.fecha}));
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
