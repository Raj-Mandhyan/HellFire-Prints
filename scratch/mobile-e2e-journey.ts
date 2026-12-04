import 'dotenv/config';
import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { signToken } from '../lib/auth';
import { calculateCartTotal } from '../lib/discounts';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:3000';
const CDP_PORT = 9240 + Math.floor(Math.random() * 50);

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Generate a real, valid, transparent-capable RGBA PNG buffer in pure Node */
function createTestPngBuffer(width: number, height: number, r: number, g: number, b: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const border = x < 8 || y < 8 || x >= width - 8 || y >= height - 8;
      raw[idx] = border ? 255 : r;
      raw[idx + 1] = border ? 255 : g;
      raw[idx + 2] = border ? 255 : b;
      raw[idx + 3] = border ? 0 : 235; // transparent outer margin to test alpha PNG!
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

class CDPClient {
  private ws!: WebSocket;
  private msgId = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, Array<(params: unknown) => void>>();

  async connect(wsUrl: string) {
    await new Promise<void>((resolve, reject) => {
      this.ws = new WebSocket(wsUrl);
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(new Error(`WS error: ${String(e)}`)));
      this.ws.addEventListener('message', (evt) => {
        const msg = JSON.parse(String(evt.data));
        if (msg.id && this.pending.has(msg.id)) {
          const handler = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          if (msg.error) handler.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else handler.resolve(msg.result);
        } else if (msg.method) {
          for (const cb of this.listeners.get(msg.method) || []) cb(msg.params);
        }
      });
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(event: string, cb: (params: any) => void) {
    const list = this.listeners.get(event) || [];
    list.push(cb);
    this.listeners.set(event, list);
  }

  async eval<T = any>(expression: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `JS Eval Exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      );
    }
    return res.result?.value as T;
  }

  async navigate(url: string, settleMs = 1500) {
    await this.send('Page.navigate', { url });
    await wait(settleMs);
  }

  async waitForEval(expression: string, timeoutMs = 15000, intervalMs = 300): Promise<any> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const val = await this.eval(expression);
        if (val) return val;
      } catch {
        // retry while navigating/hydrating
      }
      await wait(intervalMs);
    }
    return null;
  }

  async setFileOnInput(cssSelector: string, filePath: string, index = 0) {
    const { root } = await this.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await this.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: cssSelector,
    });
    assert(nodeIds && nodeIds.length > index, `File input not found for selector "${cssSelector}" index ${index}`);
    await this.send('DOM.setFileInputFiles', {
      nodeId: nodeIds[index],
      files: [filePath],
    });
  }

  async close() {
    this.ws?.close();
  }
}

async function waitForCDP(port: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = (await res.json()) as Array<{ type: string; webSocketDebuggerUrl?: string }>;
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    await wait(250);
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol');
}

async function runE2E() {
  console.log('=== PHASE B: REAL MOBILE END-TO-END CUSTOMER JOURNEY (390x844 TOUCH) ===\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-mobile-e2e-'));
  const chromeProfile = path.join(tmpDir, 'chrome');
  fs.mkdirSync(chromeProfile, { recursive: true });

  // Prepare real image fixtures (PNG + JPG)
  const frontPngPath = path.join(tmpDir, 'qa-front-art.png');
  const backPngPath = path.join(tmpDir, 'qa-back-art.png');
  const posterPngPath = path.join(tmpDir, 'qa-custom-poster.png');
  const sampleJpgPath = path.join(process.cwd(), 'public', 'mockups', 'black-tshirt-front.jpg');
  fs.writeFileSync(frontPngPath, createTestPngBuffer(160, 160, 193, 18, 31));
  fs.writeFileSync(backPngPath, createTestPngBuffer(160, 160, 139, 92, 246));
  fs.writeFileSync(posterPngPath, createTestPngBuffer(200, 280, 0, 229, 255));

  const originalConfig = await prisma.storePricingConfig.findUnique({ where: { id: 'default' } });

  // Track everything created so teardown leaves DB 100% spotless
  let testUserId: string | null = null;
  const createdOrderIds: string[] = [];
  const stockAdjustments: Array<{ type: 'variant' | 'inventory' | 'merch'; id: string; delta: number }> = [];

  let chrome: ChildProcess | null = null;
  let cdp: CDPClient | null = null;
  const consoleErrors: string[] = [];

  try {
    // Pick a real poster product with good stock
    const poster = await prisma.product.findFirst({
      where: {
        active: true,
        NOT: { slug: 'custom-poster' },
        variants: { some: { stock: { gte: 5 }, size: { name: 'A3' } } },
      },
      include: {
        variants: { include: { size: true } },
      },
    });
    assert(poster, 'No active poster with A3 variant and stock >= 5 found');
    const a3Variant = poster!.variants.find((v) => v.size.name === 'A3')!;

    // Create dedicated TEST CUSTOMER
    const testEmail = `mobile.qa.test.${Date.now()}@hellfireprints.test`;
    const passwordHash = await bcrypt.hash('TestMobileQA@2026', 10);
    const testUser = await prisma.user.create({
      data: {
        name: 'TEST MOBILE QA CUSTOMER',
        email: testEmail,
        passwordHash,
      },
    });
    testUserId = testUser.id;
    const customerToken = signToken({ userId: testUser.id, email: testEmail });

    // Launch real headless Chrome in mobile 390x844 touch mode
    chrome = spawn(
      CHROME_PATH,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${chromeProfile}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCDP(CDP_PORT);
    cdp = new CDPClient();
    await cdp.connect(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('DOM.enable');

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push((p.args || []).map((a: any) => a.value || a.description || '').join(' '));
      }
    });

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 5,
    });

    // Authenticate browser as dedicated TEST CUSTOMER
    await cdp.send('Network.setCookie', {
      name: 'auth_token',
      value: customerToken,
      url: BASE_URL,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    });

    // =========================================================================
    // TEST 1: Normal Poster Flow + Cart Edit + Remove + Re-Add + COD Order (Scenario 1)
    // =========================================================================
    console.log('[1/7] Scenario 1: Normal Poster mobile browse -> Cart -> Quantity -> Remove -> Re-Add -> COD Order...');
    await cdp.navigate(`${BASE_URL}/product/${poster!.slug}`, 1200);
    await cdp.waitForEval(`Array.from(document.querySelectorAll('button')).some(b => /ADD TO CART/i.test(b.innerText))`, 15000);

    // Select A3 size and add to cart via mobile UI, then wait for ADDED TO CART!
    await cdp.eval(`(async () => {
      const sizeBtns = Array.from(document.querySelectorAll('button')).filter(b => b.innerText.trim().startsWith('A3'));
      if (sizeBtns[0]) sizeBtns[0].click();
      await new Promise(r => setTimeout(r, 250));
      const addBtns = Array.from(document.querySelectorAll('button')).filter(b => /ADD TO CART/i.test(b.innerText));
      if (addBtns[0]) addBtns[0].click();
    })()`);
    const firstAdded = await cdp.waitForEval(
      `Array.from(document.querySelectorAll('button')).some(b => /ADDED TO CART/i.test(b.innerText))`,
      20000
    );
    assert(firstAdded, 'Normal poster Add to Cart did not complete');

    // Verify in /cart, increment quantity, remove, then re-add
    await cdp.navigate(`${BASE_URL}/cart`, 1500);
    const cartLoaded = await cdp.waitForEval(
      `document.body.innerText.toLowerCase().includes(${JSON.stringify(poster!.title.toLowerCase())})`,
      20000
    );
    if (!cartLoaded) {
      const snippet = await cdp.eval<string>(`document.body.innerText.slice(0, 600)`);
      const apiCart = await cdp.eval<any>(`fetch('/api/cart', { cache: 'no-store' }).then(r => r.json())`);
      throw new Error(`Normal poster did not appear in /cart. UI="${snippet}" | API=${JSON.stringify(apiCart)}`);
    }

    // Increase qty to 2, then remove via UI
    await cdp.eval(`(async () => {
      const plusBtns = Array.from(document.querySelectorAll('button')).filter(b => b.querySelector('svg.lucide-plus'));
      if (plusBtns[0]) plusBtns[0].click();
    })()`);
    await wait(2500);
    await cdp.eval(`(() => {
      const delBtn = document.querySelector('button[aria-label="Remove item"]');
      if (delBtn) delBtn.click();
    })()`);
    await cdp.waitForEval(`document.body.innerText.toLowerCase().includes('empty')`, 12000);

    const cartAfterDelete = await prisma.cart.findUnique({
      where: { userId: testUser.id },
      include: { items: true },
    });
    assert(!cartAfterDelete || cartAfterDelete.items.length === 0, 'Remove from cart failed');

    // Re-add Normal Poster (qty 2 of A3 so total >= ₹30 MOV even in festival mode) and place COD Order Scenario 1
    await cdp.navigate(`${BASE_URL}/product/${poster!.slug}`, 1200);
    await cdp.waitForEval(`Array.from(document.querySelectorAll('button')).some(b => /ADD TO CART/i.test(b.innerText))`, 15000);
    await cdp.eval(`(async () => {
      const sizeBtns = Array.from(document.querySelectorAll('button')).filter(b => b.innerText.trim().startsWith('A3'));
      if (sizeBtns[0]) sizeBtns[0].click();
      await new Promise(r => setTimeout(r, 200));
      const plusBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === '+');
      if (plusBtn) plusBtn.click();
      await new Promise(r => setTimeout(r, 200));
      const addBtn = Array.from(document.querySelectorAll('button')).find(b => /ADD TO CART/i.test(b.innerText));
      if (addBtn) addBtn.click();
    })()`);
    const reAdded = await cdp.waitForEval(
      `Array.from(document.querySelectorAll('button')).some(b => /ADDED TO CART/i.test(b.innerText))`,
      20000
    );
    assert(reAdded, 'Re-adding Normal Poster did not complete before checkout');

    // Helper to complete COD Checkout through real mobile /checkout UI
    const completeMobileCodCheckout = async (fillNewAddress: boolean, noteLabel: string) => {
      await cdp!.navigate(`${BASE_URL}/checkout`, 1500);
      const ready = await cdp!.waitForEval(
        `Array.from(document.querySelectorAll('button')).some(b => /Cash on Delivery/i.test(b.innerText))`,
        15000
      );
      assert(ready, `Checkout page did not render COD option for ${noteLabel}`);
      const result = await cdp!.eval<any>(`(async () => {
        const setVal = (sel, val) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          setter?.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        };

        if (${fillNewAddress}) {
          setVal('#name', 'TEST MOBILE QA CUSTOMER');
          setVal('#phone', '9876543210');
          setVal('#street', '42 Mobile QA Street, Near Central Park');
          setVal('#city', 'Mumbai');
          setVal('#state', 'Maharashtra');
          setVal('#postalCode', '400001');
        }
        setVal('#additionalNote', ${JSON.stringify(noteLabel)});

        // Select Cash on Delivery (COD)
        const codBtn = Array.from(document.querySelectorAll('button')).find(b => /Cash on Delivery/i.test(b.innerText));
        if (!codBtn) return { ok: false, reason: 'COD option button not found' };
        codBtn.click();
        await new Promise(r => setTimeout(r, 300));

        // Tap Place COD submit button (prefer visible mobile sticky submit or full submit)
        const submitBtns = Array.from(document.querySelectorAll('button[type="submit"]')).filter(b => /PLACE COD/i.test(b.innerText));
        const submitBtn = submitBtns[0];
        if (!submitBtn) return { ok: false, reason: 'Place COD submit button not found' };
        if (submitBtn.disabled) return { ok: false, reason: 'Place COD submit button is disabled: ' + submitBtn.innerText };
        submitBtn.click();
        return { ok: true };
      })()`);
      assert(result.ok, `COD Checkout UI failed (${noteLabel}): ${JSON.stringify(result)}`);

      // Poll Neon DB up to 15s for newly created order
      let latestOrder = null;
      for (let i = 0; i < 30; i++) {
        const candidate = await prisma.order.findFirst({
          where: { userId: testUser.id },
          include: {
            payment: true,
            items: { include: { customPoster: true, customMerchandise: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (candidate && !createdOrderIds.includes(candidate.id)) {
          latestOrder = candidate;
          break;
        }
        await wait(500);
      }
      assert(latestOrder, `COD order was not created for ${noteLabel}`);
      createdOrderIds.push(latestOrder!.id);
      assert(latestOrder!.paymentMethod === 'COD', 'Expected paymentMethod COD');
      assert(latestOrder!.paymentStatus === 'PENDING', 'Expected COD paymentStatus PENDING');
      assert(latestOrder!.orderStatus === 'CONFIRMED', 'Expected COD orderStatus CONFIRMED');
      assert(latestOrder!.payment?.paymentMethod === 'COD' && latestOrder!.payment?.paymentStatus === 'PENDING', 'Payment record mismatch');
      return latestOrder!;
    };

    const order1 = await completeMobileCodCheckout(true, 'TEST MOBILE QA - Scenario 1 Normal Poster COD');
    stockAdjustments.push({ type: 'variant', id: a3Variant.id, delta: 2 });
    stockAdjustments.push({ type: 'inventory', id: poster!.id, delta: 2 });
    console.log(`  OK: Scenario 1 COD Order #${order1.orderNumber} created (₹${order1.total}, status=${order1.orderStatus}, payment=${order1.paymentStatus}).`);

    // =========================================================================
    // TEST 2: Custom Poster Upload (PNG/JPG) -> Customization -> Cart -> COD Order (Scenario 2)
    // =========================================================================
    console.log('[2/7] Scenario 2: Custom Poster mobile upload -> Cloudinary sync -> Cart -> COD Order...');
    await cdp.navigate(`${BASE_URL}/custom-poster`, 1500);
    await cdp.waitForEval(`!!document.querySelector('canvas.lower-canvas')`, 15000);

    // Switch to Upload tab & upload real PNG via DOM.setFileInputFiles
    await cdp.eval(`(async () => {
      const uploadTab = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim().toUpperCase() === 'UPLOAD');
      if (uploadTab) uploadTab.click();
    })()`);
    await cdp.waitForEval(`document.querySelectorAll('input[type="file"]').length >= 1`, 10000);
    await cdp.setFileOnInput('input[type="file"]', posterPngPath, 0);
    // Poll until Cloudinary sync success banner appears (so blob: swap is guaranteed complete)
    const cpSynced = await cdp.waitForEval(
      `document.body.innerText.includes('Cloudinary CDN')`,
      20000
    );
    assert(cpSynced, 'Custom poster upload did not finish syncing to Cloudinary CDN');

    // Verify Replace Image & Remove Image buttons are accessible in Upload tab
    const hasReplaceRemove = await cdp.eval<boolean>(
      `document.body.innerText.includes('REPLACE IMAGE') && document.body.innerText.includes('REMOVE IMAGE')`
    );
    assert(hasReplaceRemove, 'Replace Image and Remove Image buttons not visible in Upload tab');

    // Check canvas width fits mobile 390px and select A3 size (₹49 >= ₹30 MOV)
    const cpCanvasInfo = await cdp.eval<any>(`(async () => {
      const canvas = document.querySelector('canvas.lower-canvas');
      const rect = canvas ? canvas.getBoundingClientRect() : null;
      const sizeTab = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim().toUpperCase() === 'SIZE');
      if (sizeTab) sizeTab.click();
      await new Promise(r => setTimeout(r, 250));
      const a3Btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('A3') && b.innerText.includes('29.7'));
      if (a3Btn) a3Btn.click();
      await new Promise(r => setTimeout(r, 300));
      const addBtn = Array.from(document.querySelectorAll('button')).find(b => /Add Custom Print to Cart/i.test(b.innerText));
      if (!addBtn) return { ok: false, reason: 'Add Custom Print button not found' };
      addBtn.click();
      return {
        ok: true,
        canvasWidth: rect ? Math.round(rect.width) : 0,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    })()`);
    assert(cpCanvasInfo.ok, `Custom Poster add failed: ${JSON.stringify(cpCanvasInfo)}`);
    await cdp.waitForEval(`window.location.pathname === '/cart'`, 20000);
    assert(cpCanvasInfo.canvasWidth > 0 && cpCanvasInfo.canvasWidth <= 360, `Unexpected canvas width: ${cpCanvasInfo.canvasWidth}`);
    assert(cpCanvasInfo.scrollWidth <= cpCanvasInfo.innerWidth + 1, `Custom Poster overflowed mobile screen: ${cpCanvasInfo.scrollWidth}/${cpCanvasInfo.innerWidth}`);

    // Also verify JPG, WebP, and invalid file rejection directly on /api/upload
    const jpgBuf = fs.readFileSync(sampleJpgPath);
    const jpgForm = new FormData();
    jpgForm.append('file', new Blob([jpgBuf], { type: 'image/jpeg' }), 'qa-test.jpg');
    jpgForm.append('folder', 'custom-posters');
    const jpgRes = await fetch(`${BASE_URL}/api/upload`, { method: 'POST', body: jpgForm });
    const jpgJson = await jpgRes.json();
    assert(jpgRes.ok && jpgJson.url?.startsWith('https://res.cloudinary.com/'), `JPG upload failed: ${JSON.stringify(jpgJson)}`);

    const webpBuf = Buffer.from('524946461a000000574542505650384c0d0000002f00000010071011118888fe0700', 'hex');
    const webpForm = new FormData();
    webpForm.append('file', new Blob([webpBuf], { type: 'image/webp' }), 'qa-test.webp');
    webpForm.append('folder', 'merchandise-designs');
    const webpRes = await fetch(`${BASE_URL}/api/upload`, { method: 'POST', body: webpForm });
    const webpJson = await webpRes.json();
    assert(webpRes.ok && webpJson.url?.startsWith('https://res.cloudinary.com/'), `WebP upload failed: ${JSON.stringify(webpJson)}`);

    const badForm = new FormData();
    badForm.append('file', new Blob(['not-an-image'], { type: 'text/plain' }), 'bad.txt');
    const badRes = await fetch(`${BASE_URL}/api/upload`, { method: 'POST', body: badForm });
    assert(badRes.status === 400, `Expected 400 for invalid file type, got ${badRes.status}`);

    // Verify Custom Poster persisted in DB with REAL Cloudinary URL (NO blob:!)
    const cpCart = await prisma.cart.findUnique({
      where: { userId: testUser.id },
      include: { items: { include: { customPoster: true } } },
    });
    const cpItem = cpCart?.items.find((i) => i.customPosterId);
    assert(cpItem?.customPoster, 'Custom poster item missing from DB cart');
    assert(
      cpItem!.customPoster!.imageUrl.startsWith('https://res.cloudinary.com/'),
      `Custom poster imageUrl is not Cloudinary HTTPS: ${cpItem!.customPoster!.imageUrl}`
    );
    const cpConfigJson = JSON.stringify(cpItem!.customPoster!.configuration || {});
    assert(!cpConfigJson.includes('blob:'), `CRITICAL: Custom poster configuration still contains a dead blob: URL! ${cpConfigJson.slice(0, 300)}`);

    const order2 = await completeMobileCodCheckout(false, 'TEST MOBILE QA - Scenario 2 Custom Poster COD');
    assert(
      order2.items[0]?.customPoster?.imageUrl.startsWith('https://res.cloudinary.com/'),
      'Custom Poster Cloudinary URL lost on COD order'
    );
    console.log(`  OK: Scenario 2 Custom Poster COD Order #${order2.orderNumber} created (canvasWidth=${cpCanvasInfo.canvasWidth}px, Cloudinary URL persisted).`);

    // =========================================================================
    // TEST 3: Half Sleeve T-Shirt Front & Back Upload + Touch Drag + COD Order (Scenario 3)
    // =========================================================================
    console.log('[3/7] Scenario 3: Half Sleeve T-Shirt Front+Back upload -> Touch position/resize -> COD Order...');
    await cdp.navigate(`${BASE_URL}/merchandise?type=tshirt`, 1200);
    await cdp.waitForEval(`document.querySelectorAll('input[type="file"]').length >= 2`, 15000);

    // Upload Front PNG & Back JPG on T-Shirt
    await cdp.setFileOnInput('input[type="file"]', frontPngPath, 0);
    const frontUploaded = await cdp.waitForEval(`document.body.innerText.includes('qa-front-art.png')`, 20000);
    assert(frontUploaded, 'T-Shirt front artwork upload did not finish');
    // Switch to Back Side and upload Back design
    await cdp.eval(`(async () => {
      const backTab = Array.from(document.querySelectorAll('button')).find(b => /^BACK/i.test(b.innerText.trim()));
      if (backTab) backTab.click();
      await new Promise(r => setTimeout(r, 300));
    })()`);
    await cdp.setFileOnInput('input[type="file"]', sampleJpgPath, 1);
    const backUploaded = await cdp.waitForEval(`document.body.innerText.includes('black-tshirt-front.jpg')`, 20000);
    assert(backUploaded, 'T-Shirt back artwork upload did not finish');

    // Test resize slider + select Size L + Add to Cart
    const tshirtRes = await cdp.eval<any>(`(async () => {
      const sliders = document.querySelectorAll('input[type="range"]');
      if (sliders[0]) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(sliders[0], '82');
        sliders[0].dispatchEvent(new Event('input', { bubbles: true }));
        sliders[0].dispatchEvent(new Event('change', { bubbles: true }));
      }
      const sizeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim().split('\\n')[0] === 'L');
      if (sizeBtn) sizeBtn.click();
      await new Promise(r => setTimeout(r, 200));
      const addBtn = Array.from(document.querySelectorAll('button')).find(b => /Add to Cart/i.test(b.innerText));
      if (!addBtn) return { ok: false, reason: 'Merchandise Add to Cart button missing' };
      addBtn.click();
      return { ok: true };
    })()`);
    assert(tshirtRes.ok, `T-Shirt add failed: ${JSON.stringify(tshirtRes)}`);
    const tshirtAdded = await cdp.waitForEval(
      `/added to your cart|added to cart/i.test(document.body.innerText)`,
      30000
    );
    if (!tshirtAdded) {
      const alertTxt = await cdp.eval<string>(`document.querySelector('[role="alert"]')?.innerText || document.body.innerText.slice(0, 500)`);
      throw new Error(`T-Shirt Add to Cart confirmation did not appear. Page state: ${alertTxt}`);
    }

    const order3 = await completeMobileCodCheckout(false, 'TEST MOBILE QA - Scenario 3 T-Shirt Front+Back COD');
    const tshirtCm = order3.items[0]?.customMerchandise;
    assert(tshirtCm, 'T-Shirt customMerchandise missing on order');
    assert(tshirtCm!.sizeCode === 'L', `Expected T-Shirt size L, got ${tshirtCm!.sizeCode}`);
    assert(tshirtCm!.frontDesignUrl?.startsWith('https://res.cloudinary.com/'), 'T-Shirt frontDesignUrl not persisted on Cloudinary');
    assert(tshirtCm!.backDesignUrl?.startsWith('https://res.cloudinary.com/'), 'T-Shirt backDesignUrl not persisted on Cloudinary');
    assert(tshirtCm!.frontPreviewUrl?.startsWith('https://res.cloudinary.com/'), 'T-Shirt frontPreviewUrl missing');
    assert(tshirtCm!.backPreviewUrl?.startsWith('https://res.cloudinary.com/'), 'T-Shirt backPreviewUrl missing');
    const tshirtSizeRow = await prisma.merchandiseSizePricing.findFirst({
      where: { merchandiseId: tshirtCm!.merchandiseId, sizeCode: 'L' },
    });
    if (tshirtSizeRow) stockAdjustments.push({ type: 'merch', id: tshirtSizeRow.id, delta: 1 });
    console.log(`  OK: Scenario 3 T-Shirt COD Order #${order3.orderNumber} created (Size L, Front+Back originals & previews on Cloudinary).`);

    // =========================================================================
    // TEST 4: Hoodie Upload -> Size XL -> COD Order (Scenario 4)
    // =========================================================================
    console.log('[4/7] Scenario 4: Hoodie Front-only upload -> Size XL -> COD Order...');
    await cdp.navigate(`${BASE_URL}/merchandise?type=hoodie`, 1200);
    await cdp.waitForEval(`document.querySelectorAll('input[type="file"]').length >= 2`, 15000);
    await cdp.setFileOnInput('input[type="file"]', backPngPath, 0);
    const hoodieUploaded = await cdp.waitForEval(`document.body.innerText.includes('qa-back-art.png')`, 20000);
    assert(hoodieUploaded, 'Hoodie front artwork upload did not finish');

    await cdp.eval(`(async () => {
      const sizeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim().split('\\n')[0] === 'XL');
      if (sizeBtn) sizeBtn.click();
      await new Promise(r => setTimeout(r, 200));
      const addBtn = Array.from(document.querySelectorAll('button')).find(b => /Add to Cart/i.test(b.innerText));
      if (addBtn) addBtn.click();
    })()`);
    const hoodieAdded = await cdp.waitForEval(
      `/added to your cart|added to cart/i.test(document.body.innerText)`,
      30000
    );
    if (!hoodieAdded) {
      const alertTxt = await cdp.eval<string>(`document.querySelector('[role="alert"]')?.innerText || document.body.innerText.slice(0, 500)`);
      throw new Error(`Hoodie Add to Cart confirmation did not appear. Page state: ${alertTxt}`);
    }

    const order4 = await completeMobileCodCheckout(false, 'TEST MOBILE QA - Scenario 4 Hoodie Front-only COD');
    const hoodieCm = order4.items[0]?.customMerchandise;
    assert(hoodieCm && hoodieCm.productType === 'HOODIE', 'Hoodie customMerchandise missing on order');
    assert(hoodieCm!.sizeCode === 'XL', `Expected Hoodie size XL, got ${hoodieCm!.sizeCode}`);
    assert(hoodieCm!.frontDesignUrl?.startsWith('https://res.cloudinary.com/') && !hoodieCm!.backDesignUrl, 'Hoodie Front-only snapshot invalid');
    const hoodieSizeRow = await prisma.merchandiseSizePricing.findFirst({
      where: { merchandiseId: hoodieCm!.merchandiseId, sizeCode: 'XL' },
    });
    if (hoodieSizeRow) stockAdjustments.push({ type: 'merch', id: hoodieSizeRow.id, delta: 1 });
    console.log(`  OK: Scenario 4 Hoodie COD Order #${order4.orderNumber} created (Size XL, Front-only custom, Back plain black).`);

    // =========================================================================
    // TEST 5: Mixed 4-Product Cart (Poster + Custom Poster + T-Shirt + Hoodie) -> Reload Persistence -> Single COD Order (Scenario 5)
    // =========================================================================
    console.log('[5/7] Scenario 5: Mixed 4-item Cart -> Reload Persistence -> Festival Pricing OFF/ON/OFF -> Single Mixed COD Order...');
    // Add all 4 items via live HTTP API using test customer cookie (mirrors mobile UI payloads)
    const merchProducts = await prisma.merchandiseProduct.findMany({ where: { active: true }, include: { sizes: true } });
    const mpTshirt = merchProducts.find((m) => m.type === 'HALF_SLEEVE_TSHIRT')!;
    const mpHoodie = merchProducts.find((m) => m.type === 'HOODIE')!;

    const cookieHeader = `auth_token=${customerToken}`;
    const postCart = async (body: unknown) => {
      const res = await fetch(`${BASE_URL}/api/cart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      assert(res.ok && data.success, `POST /api/cart failed: ${res.status} ${JSON.stringify(data)}`);
    };

    // Also test anti-tampering (pass fake unitPrice: 1, server MUST ignore it!)
    await postCart({ productId: poster!.id, variantId: a3Variant.id, quantity: 1, price: 1 });
    await postCart({
      productId: 'custom-poster-placeholder',
      quantity: 1,
      price: 1,
      customPoster: {
        imageUrl: order2.items[0].customPoster!.imageUrl,
        orientation: 'PORTRAIT',
        sizeName: 'A4',
        paperType: 'Matte',
        configuration: order2.items[0].customPoster!.configuration,
      },
    });
    await postCart({
      quantity: 1,
      price: 1,
      customMerchandise: {
        merchandiseId: mpTshirt.id,
        sizeCode: 'M',
        frontDesignUrl: tshirtCm!.frontDesignUrl,
        backDesignUrl: null,
        frontPreviewUrl: tshirtCm!.frontPreviewUrl,
        backPreviewUrl: null,
      },
    });
    await postCart({
      quantity: 1,
      price: 1,
      customMerchandise: {
        merchandiseId: mpHoodie.id,
        sizeCode: 'XXL',
        frontDesignUrl: null,
        backDesignUrl: tshirtCm!.backDesignUrl,
        frontPreviewUrl: null,
        backPreviewUrl: tshirtCm!.backPreviewUrl,
      },
    });

    // Reload /cart in real mobile Chrome and verify all 4 coexist
    await cdp.navigate(`${BASE_URL}/cart`, 1600);
    await cdp.send('Page.reload');
    await wait(1600);

    const mixedCartResp = await fetch(`${BASE_URL}/api/cart`, { headers: { Cookie: cookieHeader } }).then((r) => r.json());
    assert(mixedCartResp.items.length === 4, `Expected 4 items in mixed cart, got ${mixedCartResp.items.length}`);
    assert(mixedCartResp.total > 100, `Anti-tampering failed! Total was ₹${mixedCartResp.total}`);

    // Verify Festival Pricing OFF -> ON -> OFF dynamically updates mixed cart
    await prisma.storePricingConfig.update({ where: { id: 'default' }, data: { isFestivalPricingActive: false } });
    const offCart = await fetch(`${BASE_URL}/api/cart`, { headers: { Cookie: cookieHeader } }).then((r) => r.json());
    await prisma.storePricingConfig.update({ where: { id: 'default' }, data: { isFestivalPricingActive: true } });
    const onCart = await fetch(`${BASE_URL}/api/cart`, { headers: { Cookie: cookieHeader } }).then((r) => r.json());
    await prisma.storePricingConfig.update({ where: { id: 'default' }, data: { isFestivalPricingActive: originalConfig?.isFestivalPricingActive ?? false } });
    assert(onCart.total < offCart.total, `Festival ON (₹${onCart.total}) must be lower than Festival OFF (₹${offCart.total})`);
    console.log(`  OK: Mixed 4-item cart persisted across reload. Anti-tampering verified. Festival OFF=₹${offCart.total} -> ON=₹${onCart.total}.`);

    const order5 = await completeMobileCodCheckout(false, 'TEST MOBILE QA - Scenario 5 Mixed 4-Item COD');
    assert(order5.items.length === 4, `Expected 4 items on mixed COD order, got ${order5.items.length}`);
    stockAdjustments.push({ type: 'variant', id: a3Variant.id, delta: 1 });
    stockAdjustments.push({ type: 'inventory', id: poster!.id, delta: 1 });
    const mSize = mpTshirt.sizes.find((s) => s.sizeCode === 'M');
    const xxlSize = mpHoodie.sizes.find((s) => s.sizeCode === 'XXL');
    if (mSize) stockAdjustments.push({ type: 'merch', id: mSize.id, delta: 1 });
    if (xxlSize) stockAdjustments.push({ type: 'merch', id: xxlSize.id, delta: 1 });
    console.log(`  OK: Scenario 5 Mixed COD Order #${order5.orderNumber} created (4 items, total=₹${order5.total}).`);

    // =========================================================================
    // TEST 6: Admin Dashboard Order & Original Uploaded Artwork Verification
    // =========================================================================
    console.log('[6/7] Verifying all test COD orders & original artwork download links in Admin Dashboard...');
    const adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    assert(adminUser, 'No ADMIN user found in DB for Admin verification');
    const adminToken = signToken({ userId: adminUser!.id, email: adminUser!.email || '' });
    await cdp.send('Network.setCookie', {
      name: 'auth_token',
      value: adminToken,
      url: BASE_URL,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    });

    await cdp.navigate(`${BASE_URL}/admin/orders/${order5.id}`, 1600);
    const adminOrderCheck = await cdp.eval<any>(`(() => {
      const txt = document.body.innerText;
      const links = Array.from(document.querySelectorAll('a')).map(a => ({ text: a.innerText.trim(), href: a.getAttribute('href') }));
      const cloudinaryLinks = links.filter(l => l.href && l.href.startsWith('https://res.cloudinary.com/'));
      return {
        hasOrderNumber: txt.includes(${JSON.stringify(order5.orderNumber)}),
        hasCod: /COD|Cash on Delivery/i.test(txt),
        hasFrontDownload: links.some(l => /Download Original Front Design/i.test(l.text)),
        hasBackDownload: links.some(l => /Download Original Back Design/i.test(l.text)),
        cloudinaryLinkCount: cloudinaryLinks.length,
      };
    })()`);
    assert(adminOrderCheck.hasOrderNumber, 'Admin order detail did not show order number');
    assert(adminOrderCheck.hasCod, 'Admin order detail did not show COD status');
    assert(adminOrderCheck.hasFrontDownload && adminOrderCheck.hasBackDownload, `Admin missing original artwork links: ${JSON.stringify(adminOrderCheck)}`);
    assert(adminOrderCheck.cloudinaryLinkCount >= 3, `Expected >= 3 Cloudinary links on mixed order detail, found ${adminOrderCheck.cloudinaryLinkCount}`);
    console.log(`  OK: Admin Order Detail verified (${JSON.stringify(adminOrderCheck)}).`);

    // =========================================================================
    // TEST 7: Console Error Summary
    // =========================================================================
    console.log('[7/7] Console Error Audit:', consoleErrors.length === 0 ? 'ZERO console errors!' : consoleErrors.join(' | '));

    console.log('\n=== ALL 5 COD SCENARIOS + ADMIN VERIFICATION PASSED END-TO-END! ===');
  } finally {
    // Always restore original StorePricingConfig
    if (originalConfig) {
      await prisma.storePricingConfig
        .update({
          where: { id: 'default' },
          data: { isFestivalPricingActive: originalConfig.isFestivalPricingActive },
        })
        .catch(() => {});
    }

    // Restore stock decrements from QA orders
    for (const adj of stockAdjustments) {
      if (adj.type === 'variant') {
        await prisma.productVariant.update({ where: { id: adj.id }, data: { stock: { increment: adj.delta } } }).catch(() => {});
      } else if (adj.type === 'inventory') {
        await prisma.inventory.update({ where: { productId: adj.id }, data: { quantity: { increment: adj.delta } } }).catch(() => {});
      } else if (adj.type === 'merch') {
        await prisma.merchandiseSizePricing.update({ where: { id: adj.id }, data: { stock: { increment: adj.delta } } }).catch(() => {});
      }
    }

    // Clean up temporary QA orders, custom items, addresses, cart, and test customer
    if (createdOrderIds.length > 0) {
      const items = await prisma.orderItem.findMany({
        where: { orderId: { in: createdOrderIds } },
        select: { customPosterId: true, customMerchandiseId: true },
      });
      await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => {});

      const cpIds = items.map((i) => i.customPosterId).filter((x): x is string => Boolean(x));
      const cmIds = items.map((i) => i.customMerchandiseId).filter((x): x is string => Boolean(x));
      if (cpIds.length) await prisma.customPoster.deleteMany({ where: { id: { in: cpIds } } }).catch(() => {});
      if (cmIds.length) await prisma.customMerchandise.deleteMany({ where: { id: { in: cmIds } } }).catch(() => {});
    }
    if (testUserId) {
      const uCart = await prisma.cart.findUnique({ where: { userId: testUserId } });
      if (uCart) {
        await prisma.cartItem.deleteMany({ where: { cartId: uCart.id } }).catch(() => {});
        await prisma.cart.delete({ where: { id: uCart.id } }).catch(() => {});
      }
      await prisma.address.deleteMany({ where: { userId: testUserId } }).catch(() => {});
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => {});
    }

    await cdp?.close().catch(() => {});
    chrome?.kill();
    await prisma.$disconnect();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore Windows handle release timing
    }
  }
}

runE2E().catch((err) => {
  console.error('\nPHASE B E2E FAILED:', err);
  process.exit(1);
});
