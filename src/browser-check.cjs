const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {setTimeout:delay} = require('node:timers/promises');

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(),'atlas-buffer-browser-'));
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const chrome = process.env.ATLAS_CHROME || (fs.existsSync(edge) ? edge : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
  const proc = spawn(chrome,[
    '--headless=new','--disable-background-networking','--disable-component-update',
    '--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',
    '--host-resolver-rules=MAP * ~NOTFOUND','--user-data-dir=' + profile,'about:blank'
  ],{windowsHide:true});
  let logs = '';
  proc.stderr.on('data',chunk=>{logs += chunk.toString()});
  const portFile = path.join(profile,'DevToolsActivePort');
  let socket;
  try {
    for (let i=0; i<80 && !fs.existsSync(portFile) && proc.exitCode===null; i++) await delay(125);
    if (!fs.existsSync(portFile)) throw Error('Chromium DevTools did not start. ' + logs.slice(-1100));
    const [port,suffix] = fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/);
    socket = new WebSocket('ws://127.0.0.1:' + port + suffix);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let id = 0;
    const pending = new Map();
    const exceptions = [];
    const requests = [];
    socket.onmessage = event => {
      const m = JSON.parse(event.data);
      if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails.text);
      if (m.method === 'Network.requestWillBeSent' && /^https?:/i.test(m.params.request.url)) {
        requests.push(m.params.request.url);
      }
      if (m.id && pending.has(m.id)) {
        const {resolve,reject} = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) reject(Error(m.error.message)); else resolve(m.result);
      }
    };
    const send = (method,params={},sessionId) => new Promise((resolve,reject)=>{
      const key=++id;
      pending.set(key,{resolve,reject});
      socket.send(JSON.stringify({id:key,method,params,sessionId}));
    });
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const call=(m,p)=>send(m,p,sessionId);
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Network.enable');
    await call('Network.setBlockedURLs',{urls:['http://*','https://*']});
    const evaluate=async expression=>{
      const reply=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
      return reply.result.value;
    };
    await call('Page.navigate',{url:pathToFileURL(path.join(__dirname,'atlas-buffers.html')).href});
    for(let i=0;i<50;i++){
      if(await evaluate("document.readyState === 'complete' && !!document.getElementById('recipe')")) break;
      await delay(100);
    }
    await evaluate('document.fonts.ready.then(()=>true)');
    assert.equal(await evaluate("document.querySelectorAll('#recipe option').length"),32);
    assert.equal(await evaluate("document.fonts.check('17px Instrument Sans')"),true);
    const results = await evaluate("[...document.querySelectorAll('#recipe option')].map(o=>{const s=document.querySelector('#recipe'); s.value=o.value; s.dispatchEvent(new Event('change',{bubbles:true})); document.querySelector('#calculatorForm').requestSubmit(); return [o.value,document.querySelector('#error').hidden,document.querySelectorAll('.result-rows li').length]})");
    assert(results.every(([,passed,rows])=>passed&&rows>0),JSON.stringify(results.filter(([,passed,rows])=>!passed||!rows)));
    assert.equal(await evaluate("document.querySelector('#historyButton').textContent"),'History (32)');
    await evaluate("document.querySelector('#historyButton').click();document.querySelector('#clearHistory').click();document.querySelector('#historyDialog').close()");
    fs.mkdirSync(path.join(__dirname,'checks'),{recursive:true});
    for (const width of [390,1024,1440]) {
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
      for (const tab of ['recipes','tables','reference']) {
        await evaluate("document.querySelector('[data-tab=" + tab + "]').click()");
        if(tab!=='reference') {
          await evaluate("document.querySelector('#exampleButton').click()");
          assert.equal(await evaluate("document.querySelector('#resultStatus').textContent"),'Calculated');
          if (tab==='tables') {
            assert.equal(await evaluate("document.querySelector('#concentration').tagName"),'P');
            assert.equal(await evaluate("document.querySelector('#concentration').textContent"),
              'Concentration: 100 mM (the only one this table covers).');
            await evaluate("document.querySelector('#targetPH').value=''; document.querySelector('#calculatorForm').requestSubmit()");
            assert.equal(await evaluate("document.querySelector('#error').textContent"),'Enter a target pH.');
            await evaluate("document.querySelector('#exampleButton').click()");
            assert.match(await evaluate("document.querySelector('.result-line strong:last-child').textContent"),/^34\.63 mL$/);
          }
        }
        assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'),true,tab + ' overflow at ' + width);
        if (tab === (width === 390 ? 'recipes' : width === 1024 ? 'reference' : 'tables')) {
          await evaluate('scrollTo(0,0)');
          const shot=await call('Page.captureScreenshot',{format:'png'});
          fs.writeFileSync(path.join(__dirname,'checks',width + '-' + tab + '.png'),Buffer.from(shot.data,'base64'));
        }
      }
    }
    await evaluate("document.querySelector('[data-tab=recipes]').click(); const recipe=document.querySelector('#recipe'); recipe.value='naoac-52'; recipe.dispatchEvent(new Event('change',{bubbles:true})); document.querySelector('#volume').value='10'; document.querySelector('#calculatorForm').requestSubmit();");
    assert.equal(await evaluate("document.querySelector('.result-line strong:last-child').textContent"), '4.082 g');
    const saved = await evaluate(`(async () => {
      let blob;
      URL.createObjectURL = value => { blob=value; return 'blob:atlas-test'; };
      HTMLAnchorElement.prototype.click = () => {};
      document.querySelector('#saveResult').click();
      return blob.text();
    })()`);
    assert.match(saved, /4\.0824 g/);
    console.log('UI regressions passed: empty target pH, fixed concentration, rounded results and full-precision export.');
    assert.deepEqual(exceptions,[]);
    assert.deepEqual(requests,[]);
    console.log('Offline direct-file Chromium browser: 32 recipes rendered, all tabs fit 390, 1024 and 1440 px. Three screenshots saved.');
    console.log('External request attempts: 0; uncaught runtime errors: 0.');
  } finally {
    socket?.close();
    proc.kill();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
