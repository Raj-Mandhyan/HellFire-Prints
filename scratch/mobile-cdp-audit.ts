import 'dotenv/config';
import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import prisma from '../lib/prisma';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:3000';
const CDP_PORT = 9229;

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
          const cbs = this.listeners.get(msg.method) || [];
          for (const cb of cbs) cb(msg.params);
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
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol');
}

async function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runAudit() {
  console.log('=== PHASE A: LIVE CHROME MOBILE VIEWPORT & INTERACTION AUDIT ===\n');

  // Grab a real active product slug from DB
  const sampleProduct = await prisma.product.findFirst({
    where: { active: true, NOT: { slug: 'custom-poster' } },
    select: { slug: true, title: true },
  });
  const productSlug = sampleProduct?.slug || '';
  console.log(`Sample product for live test: /product/${productSlug} (${sampleProduct?.title})\n`);

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-chrome-qa-'));
  let chrome: ChildProcess | null = null;
  let cdp: CDPClient | null = null;

  try {
    chrome = spawn(
      CHROME_PATH,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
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

    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const text = (p.args || []).map((a: any) => a.value || a.description || '').join(' ');
        consoleErrors.push(text);
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      consoleErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unhandled exception');
    });
    cdp.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400 && !p.response.url.includes('favicon')) {
        failedRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    const viewports = [
      { name: '320x720 (Small Portrait)', width: 320, height: 720, mobile: true },
      { name: '360x800 (Android Portrait)', width: 360, height: 800, mobile: true },
      { name: '375x812 (iPhone Portrait)', width: 375, height: 812, mobile: true },
      { name: '390x844 (iPhone 14 Portrait)', width: 390, height: 844, mobile: true },
      { name: '414x896 (Large Portrait)', width: 414, height: 896, mobile: true },
      { name: '430x932 (Pro Max Portrait)', width: 430, height: 932, mobile: true },
      { name: '844x390 (Mobile Landscape)', width: 844, height: 390, mobile: true },
      { name: '1440x900 (Desktop Regression)', width: 1440, height: 900, mobile: false },
    ];

    const pages = [
      '/',
      '/search?category=Anime',
      `/product/${productSlug}`,
      '/custom-poster',
      '/merchandise',
      '/cart',
      '/login',
    ];

    const issues: string[] = [];

    for (const vp of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.mobile ? 2 : 1,
        mobile: vp.mobile,
      });
      await cdp.send('Emulation.setTouchEmulationEnabled', vp.mobile
        ? { enabled: true, maxTouchPoints: 5 }
        : { enabled: false }
      );

      console.log(`--- Testing Viewport: ${vp.name} ---`);

      for (const route of pages) {
        const beforeErr = consoleErrors.length;
        const beforeNet = failedRequests.length;

        await cdp.send('Page.navigate', { url: `${BASE_URL}${route}` });
        // Wait for load + React hydration + images
        await wait(1600);

        const metrics = await cdp.eval<{
          scrollWidth: number;
          innerWidth: number;
          scrollHeight: number;
          brokenImages: string[];
          hasMobileNav: boolean;
          hasDesktopNav: boolean;
          hasBottomNav: boolean;
          hasMobileCarousel: boolean;
          hasDesktopCatalog: boolean;
          overflowingElements: string[];
        }>(`(() => {
          const innerWidth = window.innerWidth;
          const scrollWidth = document.documentElement.scrollWidth;
          const scrollHeight = document.documentElement.scrollHeight;

          const imgs = Array.from(document.querySelectorAll('img'));
          const brokenImages = imgs
            .filter(img => {
              const style = window.getComputedStyle(img);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              const rect = img.getBoundingClientRect();
              if (rect.width === 0 && rect.height === 0) return false;
              return img.complete && img.naturalWidth === 0;
            })
            .map(img => img.getAttribute('src') || 'unknown');

          const isVisible = (el) => {
            if (!el) return false;
            const st = window.getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          };

          const mobileMenuBtn = document.querySelector('button[aria-label="Open Navigation Menu"]');
          const desktopNav = document.querySelector('header nav');
          const bottomNav = document.querySelector('nav[aria-label="Mobile Bottom Navigation"]');
          const mobileCatalog = document.querySelector('#mobile-catalog');
          const desktopCatalog = document.querySelector('#catalog');

          // Identify any direct culprits pushing scrollWidth beyond innerWidth
          const overflowingElements = [];
          if (scrollWidth > innerWidth + 1) {
            const all = document.querySelectorAll('*');
            for (const el of all) {
              const r = el.getBoundingClientRect();
              if (r.right > innerWidth + 2 && r.width > 0) {
                const st = window.getComputedStyle(el);
                if (st.position !== 'fixed') {
                  overflowingElements.push(el.tagName + '.' + String(el.className || '').slice(0, 60) + ' (right=' + Math.round(r.right) + ')');
                  if (overflowingElements.length >= 5) break;
                }
              }
            }
          }

          return {
            scrollWidth,
            innerWidth,
            scrollHeight,
            brokenImages,
            hasMobileNav: isVisible(mobileMenuBtn),
            hasDesktopNav: isVisible(desktopNav),
            hasBottomNav: isVisible(bottomNav),
            hasMobileCarousel: isVisible(mobileCatalog),
            hasDesktopCatalog: isVisible(desktopCatalog),
            overflowingElements,
          };
        })()`);

        const newConsoleErrors = consoleErrors.slice(beforeErr);
        const newNetErrors = failedRequests.slice(beforeNet);

        const overflow = metrics.scrollWidth > metrics.innerWidth + 1;
        if (overflow) {
          issues.push(`[OVERFLOW] ${vp.name} ${route}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth} | ${metrics.overflowingElements.join('; ')}`);
        }
        if (metrics.brokenImages.length > 0) {
          issues.push(`[BROKEN IMG] ${vp.name} ${route}: ${metrics.brokenImages.join(', ')}`);
        }
        if (newConsoleErrors.length > 0) {
          issues.push(`[CONSOLE ERR] ${vp.name} ${route}: ${newConsoleErrors.join(' | ')}`);
        }
        if (newNetErrors.length > 0) {
          issues.push(`[NET ERR] ${vp.name} ${route}: ${newNetErrors.join(' | ')}`);
        }

        // Strict mobile vs desktop layout assertions on Homepage
        if (route === '/') {
          if (vp.width < 768) {
            if (!metrics.hasMobileNav || metrics.hasDesktopNav) {
              issues.push(`[NAV MISMATCH] ${vp.name} /: mobileNav=${metrics.hasMobileNav}, desktopNav=${metrics.hasDesktopNav}`);
            }
            if (!metrics.hasBottomNav) {
              issues.push(`[BOTTOM NAV MISSING] ${vp.name} /`);
            }
            if (!metrics.hasMobileCarousel || metrics.hasDesktopCatalog) {
              issues.push(`[CATALOG MISMATCH] ${vp.name} /: mobileCarousel=${metrics.hasMobileCarousel}, desktopCatalog=${metrics.hasDesktopCatalog}`);
            }
          } else {
            if (metrics.hasMobileNav || !metrics.hasDesktopNav) {
              issues.push(`[DESKTOP REGRESSION] ${vp.name} /: mobileNav=${metrics.hasMobileNav}, desktopNav=${metrics.hasDesktopNav}`);
            }
            if (metrics.hasBottomNav) {
              issues.push(`[DESKTOP REGRESSION] ${vp.name} /: MobileBottomNav leaked onto >=768px!`);
            }
            if (metrics.hasMobileCarousel || !metrics.hasDesktopCatalog) {
              issues.push(`[DESKTOP REGRESSION] ${vp.name} /: mobileCarousel=${metrics.hasMobileCarousel}, desktopCatalog=${metrics.hasDesktopCatalog}`);
            }
          }
        }

        const statusTag =
          !overflow && metrics.brokenImages.length === 0 && newConsoleErrors.length === 0 && newNetErrors.length === 0
            ? 'PASS'
            : 'ISSUE';
        console.log(
          `  [${statusTag}] ${route.padEnd(32)} sw=${metrics.scrollWidth}/${metrics.innerWidth} h=${metrics.scrollHeight} brokenImg=${metrics.brokenImages.length} err=${newConsoleErrors.length}/${newNetErrors.length}`
        );
      }
    }

    // Interactive Mobile Tests on 390x844: Drawer, Bottom Nav, Horizontal Carousel Arrows
    console.log('\n--- Interactive Mobile UI Checks (390x844) ---');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send('Page.navigate', { url: `${BASE_URL}/` });
    await wait(1600);

    // 1. Test Carousel Right & Left Arrows
    const carouselResult = await cdp.eval<any>(`(async () => {
      const track = document.querySelector('#mobile-catalog .mobile-carousel-track');
      if (!track) return { ok: false, reason: 'No carousel track found' };
      const initialLeft = track.scrollLeft;
      const initialCards = track.querySelectorAll('a[href^="/product/"]').length;
      const rightBtn = document.querySelector('#mobile-catalog button[aria-label*="right"]');
      if (!rightBtn) return { ok: false, reason: 'No right arrow button found' };
      rightBtn.click();
      await new Promise(r => setTimeout(r, 600));
      const afterRight = track.scrollLeft;
      const afterCards = track.querySelectorAll('a[href^="/product/"]').length;
      const leftBtn = document.querySelector('#mobile-catalog button[aria-label*="left"]');
      if (leftBtn) leftBtn.click();
      await new Promise(r => setTimeout(r, 600));
      const afterLeft = track.scrollLeft;
      return { ok: afterRight > initialLeft, initialLeft, afterRight, afterLeft, initialCards, afterCards };
    })()`);
    console.log('  Carousel Arrow Test:', JSON.stringify(carouselResult));
    if (!carouselResult.ok) issues.push(`[CAROUSEL] Right arrow did not scroll: ${JSON.stringify(carouselResult)}`);

    // 2. Test Hamburger Drawer Open & Categories Expand & Close
    const drawerResult = await cdp.eval<any>(`(async () => {
      const btn = document.querySelector('button[aria-label="Open Navigation Menu"]');
      if (!btn) return { ok: false, reason: 'Hamburger button missing' };
      btn.click();
      await new Promise(r => setTimeout(r, 300));
      const dialog = document.querySelector('aside[aria-label="Mobile Navigation"]');
      if (!dialog) return { ok: false, reason: 'Drawer did not open' };
      const text = dialog.innerText;
      const hasAll = ['HOME', 'POSTERS', 'CUSTOM POSTERS', 'T-SHIRTS & HOODIES', 'CATEGORIES'].every(k => text.toUpperCase().includes(k));
      const closeBtn = document.querySelector('button[aria-label="Close Navigation Menu"]');
      closeBtn?.click();
      await new Promise(r => setTimeout(r, 200));
      const closed = !document.querySelector('aside[aria-label="Mobile Navigation"]');
      return { ok: hasAll && closed, hasAll, closed };
    })()`);
    console.log('  Hamburger Drawer Test:', JSON.stringify(drawerResult));
    if (!drawerResult.ok) issues.push(`[DRAWER] ${JSON.stringify(drawerResult)}`);

    // 3. Test Bottom Nav Custom Sheet
    const bottomSheetResult = await cdp.eval<any>(`(async () => {
      const btns = Array.from(document.querySelectorAll('nav[aria-label="Mobile Bottom Navigation"] button'));
      const customBtn = btns[0];
      if (!customBtn) return { ok: false, reason: 'Custom tab missing' };
      customBtn.click();
      await new Promise(r => setTimeout(r, 250));
      const hasPosterLink = !!document.querySelector('a[href="/custom-poster"]');
      const hasMerchLink = !!document.querySelector('a[href="/merchandise"]');
      const closeBtn = document.querySelector('button[aria-label="Close studio selector"]');
      closeBtn?.click();
      return { ok: hasPosterLink && hasMerchLink, hasPosterLink, hasMerchLink };
    })()`);
    console.log('  Bottom Nav Custom Sheet Test:', JSON.stringify(bottomSheetResult));
    if (!bottomSheetResult.ok) issues.push(`[BOTTOM NAV] ${JSON.stringify(bottomSheetResult)}`);

    console.log('\n=== PHASE A SUMMARY ===');
    if (issues.length === 0) {
      console.log('ZERO ISSUES FOUND ACROSS ALL 8 VIEWPORTS & ALL PAGES!');
    } else {
      console.log(`FOUND ${issues.length} ISSUES:`);
      for (const issue of issues) console.log('  -', issue);
    }
  } finally {
    await cdp?.close().catch(() => {});
    chrome?.kill();
    await prisma.$disconnect();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors on Windows
    }
  }
}

runAudit().catch((err) => {
  console.error('AUDIT FAILED:', err);
  process.exit(1);
});
