#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const tmp = await mkdtemp(join(tmpdir(), 'hover-pip-chrome-'));
const source = fileURLToPath(new URL('.', import.meta.url));
let chrome;
let socket;
let chromeError;
const profile = join(tmp, 'profile');
const fixture = join(tmp, 'fixture.html');

async function until(check, message, limit = 2400) {
  const deadline = Date.now() + limit;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(25);
  }
  throw new Error(message);
}

try {
  await mkdir(profile);
  for (const type of ['css', 'js']) {
    const name = 'hover-picture-in-picture.' + type;
    await copyFile(join(source, name), join(tmp, name));
  }
  await writeFile(fixture, `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reader fixture</title>
<link rel="stylesheet" href="hover-picture-in-picture.css">
<style>
  body { min-height: 1400px; margin: 0; }
  #cover { position: absolute; left: 40vw; top: 65vh; width: 120px; height: 48px; }
  #reader { border: 1px solid black; background: white; }
  #contents { min-height: 200px; }
  #after { position: fixed; left: 8px; top: 8px; }
</style>
<button id="cover" type="button" data-hpip-trigger>Open story</button>
<section role="dialog" aria-labelledby="title" id="reader" data-hpip-reader inert hidden>
  <button id="close" type="button" data-hpip-close>Close reader</button>
  <button id="native" type="button" hidden>Open in a floating window</button>
  <div id="contents"><h2 id="title">Morning tide</h2><p>Some text to read.</p></div>
</section>
<button id="after" type="button">Next item</button>
<script src="hover-picture-in-picture.js"></script>
<script>
  const $ = (id) => document.getElementById(id);
  const trigger = $('cover');
  const surface = $('reader');
  const closeButton = $('close');
  const native = $('native');
  const params = new URLSearchParams(location.search);
  const mock = params.get('native');
  if (params.has('noanimation')) Element.prototype.animate = undefined;
  window.requests = 0;
  window.renders = 0;
  window.rejections = 0;
  window.popupCloses = 0;
  if (mock && mock !== 'real') {
    const api = mock === 'missing' ? { requestWindow: false } : {
      async requestWindow() {
        window.requests += 1;
        if (mock === 'reject') throw new Error('Fixture denied the request');
        return Object.assign(new EventTarget(), {
          closed: false,
          close() { this.closed = true; window.popupCloses += 1; this.dispatchEvent(new Event('pagehide')); },
        });
      },
    };
    Object.defineProperty(window, 'documentPictureInPicture', {value: api});
  }
  window.reader = HoverPictureInPicture.connectReader({ trigger, surface, closeButton, hoverDelay: 160, leaveDelay: 220 });
  window.disposeNative = mock ? HoverPictureInPicture.connectDocumentPictureInPicture({
    button: native,
    render() { window.renders += 1; },
    onUnavailable() { window.rejections += 1; }
  }) : null;
  window.testState = () => {
    const rect = (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      cover: rect(trigger),
      reader: rect(surface),
      hidden: surface.hidden,
      inert: surface.inert,
      expanded: trigger.getAttribute('aria-expanded'),
      focus: document.activeElement.id,
      motion: surface.getAnimations().map(({ playState }) => playState),
      viewport: { width: window.visualViewport.width, height: window.visualViewport.height },
    };
  };
</script>`);

  chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run',
    "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
    '--no-default-browser-check', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.once('error', (error) => { chromeError = error; });
  let stderr = '';
  chrome.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
  let port;
  await until(async () => {
    if (chromeError) throw chromeError;
    if (chrome.exitCode !== null) throw new Error(stderr);
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      return Boolean(port);
    } catch { return false; }
  }, 'Chrome did not open its DevTools port', 6000);

  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const response = JSON.parse(data);
    const call = pending.get(response.id);
    if (!call) return;
    pending.delete(response.id);
    clearTimeout(call.timer);
    if (response.error) call.reject(new Error(response.error.message));
    else call.resolve(response.result);
  };

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const key = ++id;
      const timer = setTimeout(() => { pending.delete(key); reject(new Error('Timed out: ' + method)); }, 6000);
      pending.set(key, { resolve, reject, timer });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  }

  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }

  const metrics = (width = 960, height = 720, mobile = false) => send('Emulation.setDeviceMetricsOverride', {
    width, height, mobile, deviceScaleFactor: 1,
  });
  const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const state = () => evaluate('testState()');
  const isOpen = async () => (await state()).expanded === 'true';
  const settled = async () => {
    const snapshot = await state();
    return snapshot.expanded === 'true' && snapshot.motion.every((phase) => phase !== 'running');
  };
  const closed = async () => (await state()).hidden;
  const center = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

  async function navigate(query = '') {
    await move(3, 3);
    const url = pathToFileURL(fixture).href + query;
    await send('Page.navigate', { url });
    await until(() => evaluate('location.href === ' + JSON.stringify(url) + ' && typeof testState === "function"')
      .catch(() => false), 'Fixture did not load');
  }

  async function click(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
  }

  async function key(name, code, windowsVirtualKeyCode) {
    const params = { key: name, code, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode };
    const text = name === 'Enter' ? '\r' : name === ' ' ? ' ' : '';
    await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...params });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
  }

  function bounded(snapshot) {
    const { reader, viewport } = snapshot;
    assert.ok(reader.x >= 11 && reader.y >= 11, JSON.stringify(reader));
    assert.ok(reader.x + reader.width <= viewport.width - 11, JSON.stringify(reader));
    assert.ok(reader.y + reader.height <= viewport.height - 11, JSON.stringify(reader));
  }

  await metrics();
  await navigate();
  assert.equal(await evaluate('matchMedia("(any-hover: hover) and (any-pointer: fine)").matches'), true);
  const original = (await state()).cover;
  await move(...center(original));
  await delay(55);
  assert.equal(await isOpen(), false, 'Mouse dwell must precede the preview.');
  await move(2, 300);
  await delay(200);
  assert.equal(await closed(), true, 'A brief pass must cancel the dwell.');
  await move(...center(original));
  await until(settled, 'Hover did not open and settle');
  let snapshot = await state();
  assert.deepEqual(snapshot.cover, original);
  assert.equal(snapshot.focus, '', 'Hover must leave focus alone.');
  assert.equal(snapshot.inert, false);
  bounded(snapshot);

  await move(original.x + 60, original.y - 6);
  await delay(35);
  await move(...center(snapshot.reader));
  await delay(280);
  assert.equal(await isOpen(), true, 'The preview must survive crossing the pointer gap.');
  await move(2, 300);
  await until(closed, 'Preview did not dismiss after pointer departure');
  assert.deepEqual((await state()).cover, original);
  console.log('Mouse dwell, cancelled pass, pointer crossing and stable source bounds passed.');

  await move(...center(original));
  await until(isOpen, 'Reopening failed');
  await move(2, 300);
  await until(async () => (await state()).inert, 'Preview did not start closing');
  assert.equal(await closed(), false, 'Surface should remain until the reverse animation ends.');
  await move(...center(original));
  await until(settled, 'Return during close did not reopen');
  await click(...center(original));
  await move(2, 300);
  await delay(290);
  assert.equal(await isOpen(), true, 'Activation must pin a hovered preview.');
  await click(2, 300);
  await until(closed, 'Outside press did not close the pinned preview');
  console.log('Close reversal, pinned hover and outside dismissal passed.');

  await navigate();
  await key('Tab', 'Tab', 9);
  assert.equal((await state()).focus, 'cover');
  await delay(200);
  assert.equal(await closed(), true, 'Tab focus alone should leave the reader closed.');
  await key('Enter', 'Enter', 13);
  await until(settled, 'Enter did not open the reader');
  assert.equal((await state()).focus, 'close');
  await key('Tab', 'Tab', 9);
  assert.equal((await state()).focus, 'after', 'Reader must be nonmodal.');
  await key('Escape', 'Escape', 27);
  await until(closed, 'Escape did not close after tabbing past the reader');
  assert.equal((await state()).focus, 'after');
  await evaluate('trigger.focus()');
  await key(' ', 'Space', 32);
  await until(settled, 'Space did not open the reader');
  assert.equal((await state()).focus, 'close');
  await key('Enter', 'Enter', 13);
  await until(closed, 'Close button did not dismiss');
  assert.equal((await state()).focus, 'cover');
  await key('Enter', 'Enter', 13);
  await until(settled, 'Reader could not be reopened with the keyboard');
  await key('Escape', 'Escape', 27);
  await until(closed, 'Escape did not close from inside the reader');
  assert.equal((await state()).focus, 'cover');
  console.log('Keyboard activation, Escape, Close, focus restoration and nonmodal tab order passed.');

  await metrics(320, 420);
  await navigate();
  await evaluate("trigger.style.cssText = 'top: 14px; left: 194px' ; trigger.focus()");
  await key('Enter', 'Enter', 13);
  await until(settled, 'Reader did not open on a narrow viewport');
  snapshot = await state();
  bounded(snapshot);
  assert.ok(snapshot.reader.y >= snapshot.cover.y + snapshot.cover.height, 'Top-edge reader must flip below.');
  await evaluate("trigger.style.top = '330px'");
  await metrics(321, 420);
  await until(async () => (await state()).reader.y < 310, 'Reader did not track the resize');
  snapshot = await state();
  bounded(snapshot);
  assert.ok(snapshot.reader.y + snapshot.reader.height <= snapshot.cover.y, 'Bottom-edge reader must flip above.');
  await evaluate('scrollTo(0, 800)');
  await until(closed, 'The reader should close when its source leaves the viewport');
  console.log('Narrow viewport, edge flipping, resize and offscreen dismissal passed.');

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate();
  await evaluate('trigger.focus()');
  await key('Enter', 'Enter', 13);
  assert.deepEqual((await state()).motion, []);
  bounded(await state());
  await key('Escape', 'Escape', 27);
  assert.equal(await closed(), true);
  await send('Emulation.setEmulatedMedia', { features: [] });
  await navigate('?noanimation');
  await evaluate('trigger.focus()');
  await key('Enter', 'Enter', 13);
  assert.deepEqual((await state()).motion, []);
  bounded(await state());
  await key('Escape', 'Escape', 27);
  assert.equal(await closed(), true);
  console.log('Reduced motion and missing-animation fallbacks passed.');

  await metrics(375, 510, true);
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await navigate();
  const point = (await state()).cover;
  const [touchX, touchY] = center(point);
  async function tap(x, y) {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchX, y: touchY }] });
  await delay(220);
  assert.equal(await closed(), true, 'Contact without activation must not get mouse dwell behavior.');
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(settled, 'Tap did not open the reader');
  bounded(await state());
  const touchClose = await evaluate('({ x: closeButton.getBoundingClientRect().x, y: closeButton.getBoundingClientRect().y })');
  await tap(touchClose.x + 12, touchClose.y + 8);
  await until(closed, 'Tap on Close did not dismiss');
  assert.equal((await state()).focus, 'cover');
  console.log('Real DevTools touch input and tap dismissal passed.');

  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await metrics();
  await navigate('?native=missing');
  assert.equal(await evaluate('native.hidden'), true);
  assert.equal(await evaluate('HoverPictureInPicture.supportsDocumentPictureInPicture({ isSecureContext: false })'), false);
  for (const mock of ['reject', 'allow']) {
    await navigate('?native=' + mock);
    await click(...center((await state()).cover));
    await until(settled, 'In-page fallback did not open');
    assert.equal(await evaluate('native.hidden'), false);
    await evaluate('native.click()');
    assert.equal(await evaluate('requests'), 0, 'Synthetic activation must not request a native window.');
    const rect = await evaluate('native.getBoundingClientRect().toJSON()');
    await click(...center(rect));
    await until(() => evaluate('requests === 1'), 'Native request did not receive trusted activation');
    assert.equal(await isOpen(), true);
    assert.equal(await evaluate('rejections'), mock === 'reject' ? 1 : 0);
    assert.equal(await evaluate('renders'), mock === 'allow' ? 1 : 0);
    await evaluate('disposeNative()');
    assert.equal(await evaluate('popupCloses'), mock === 'allow' ? 1 : 0);
  }
  console.log('Optional Document PiP detection, trusted activation and mocked success/rejection passed.');
} finally {
  socket?.close();
  if (chrome && chrome.exitCode === null && !chromeError) {
    chrome.kill('SIGTERM');
    await new Promise((resolve) => chrome.once('exit', resolve));
  }
  await rm(tmp, { recursive: true, force: true, maxRetries: 5 });
}
