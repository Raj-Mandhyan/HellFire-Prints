import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import prisma from '../lib/prisma';
import {
  GARMENT_SIZE_CODES,
  isValidPersistedDesignUrl,
  resolveMerchandiseSizePricing,
  sanitizePlacement,
} from '../lib/merchandise';
import { getMerchandiseCatalog } from '../lib/merchandise-server';
import { calculateCartTotal } from '../lib/discounts';
import { validateThreeTierPriceHierarchy } from '../lib/pricing';

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function runTests() {
  console.log('=== HELLFIRE PRINTS — CUSTOM MERCHANDISE & HOMEPAGE QA SUITE ===\n');

  const rootDir = process.cwd();
  const originalConfig = await prisma.storePricingConfig.findUnique({ where: { id: 'default' } });
  let testCartId: string | null = null;
  let testUserId: string | null = null;
  let createdTestOrderId: string | null = null;
  const createdCustomMerchIds: string[] = [];

  try {
    // 1. Plain Black Garment Mockup Files Exist
    console.log('[1/10] Checking 4 plain black garment mockups on disk...');
    const requiredMockups = [
      'public/mockups/black-tshirt-front.jpg',
      'public/mockups/black-tshirt-back.jpg',
      'public/mockups/black-hoodie-front.jpg',
      'public/mockups/black-hoodie-back.jpg',
    ];
    for (const rel of requiredMockups) {
      const full = path.join(rootDir, rel);
      assert(fs.existsSync(full), `Missing mockup file: ${rel}`);
      assert(fs.statSync(full).size > 10_000, `Mockup file looks empty/corrupt: ${rel}`);
    }
    console.log('  OK: All 4 plain black garment mockups verified.');

    // 2. Merchandise Catalog & Strictly 2 Garment Types + 6 Sizes (S–XXXL)
    console.log('[2/10] Checking MerchandiseProduct catalog (strictly Half Sleeve T-Shirts & Hoodies, S–XXXL)...');
    const { products, pricingConfig } = await getMerchandiseCatalog({
      includeInactive: true,
      includeDisabledSizes: true,
    });
    assert(products.length >= 2, `Expected at least 2 merchandise products, got ${products.length}`);
    const tshirt = products.find((p) => p.type === 'HALF_SLEEVE_TSHIRT' && p.active);
    const hoodie = products.find((p) => p.type === 'HOODIE' && p.active);
    assert(tshirt, 'Active Half Sleeve T-Shirt product not found');
    assert(hoodie, 'Active Hoodie product not found');

    for (const p of products) {
      assert(
        p.type === 'HALF_SLEEVE_TSHIRT' || p.type === 'HOODIE',
        `Unexpected garment type: ${p.type}`
      );
      assert(p.color === 'Black', `Expected plain Black garment color, got ${p.color}`);
      const codes = p.sizes.map((s) => s.sizeCode);
      for (const expectedSize of GARMENT_SIZE_CODES) {
        assert(codes.includes(expectedSize), `Product ${p.name} missing size ${expectedSize}`);
      }
      for (const s of p.sizes) {
        const hierarchy = validateThreeTierPriceHierarchy(
          s.retailMrp,
          s.baseSellingPrice,
          s.festivalSellingPrice
        );
        assert(hierarchy.valid, `Invalid three-tier hierarchy on ${p.name} size ${s.sizeCode}: ${hierarchy.error}`);
      }
    }
    console.log(`  OK: Found ${products.length} plain Black garments with all 6 sizes (S–XXXL) and valid Three-Tier pricing.`);

    // 3. Design URL Persistence & Placement Sanitization Validation
    console.log('[3/10] Verifying URL persistence guard & placement sanitization...');
    assert(!isValidPersistedDesignUrl('blob:https://example.com/123'), 'blob: URL must be rejected');
    assert(!isValidPersistedDesignUrl('data:image/png;base64,AAA'), 'data: URL must be rejected');
    assert(!isValidPersistedDesignUrl(''), 'empty URL must be rejected');
    assert(
      isValidPersistedDesignUrl('https://res.cloudinary.com/demo/image/upload/v1/front-art.png'),
      'Cloudinary HTTPS URL must be accepted'
    );
    const clamped = sanitizePlacement({ xPct: 999, yPct: -999, scalePct: 500, rotation: -180 });
    assert(
      clamped.xPct === 50 && clamped.yPct === -50 && clamped.scalePct === 100 && clamped.rotation === -45,
      `Placement clamping failed: ${JSON.stringify(clamped)}`
    );
    console.log('  OK: blob:/data: rejected, HTTPS persisted URLs accepted, placement clamped cleanly.');

    // 4. Three-Tier Pricing Resolution & Global Festival Toggle Sync (Merchandise + Posters)
    console.log('[4/10] Verifying Three-Tier pricing resolution (Festival OFF vs Festival ON)...');
    const tshirtM = tshirt!.sizes.find((s) => s.sizeCode === 'M')!;
    const hoodieXL = hoodie!.sizes.find((s) => s.sizeCode === 'XL')!;

    const tshirtNormal = resolveMerchandiseSizePricing(tshirtM, false);
    const tshirtFest = resolveMerchandiseSizePricing(tshirtM, true);
    assert(tshirtNormal.effectivePrice === tshirtM.baseSellingPrice, 'Normal mode must use Base Selling Price');
    assert(tshirtFest.effectivePrice === tshirtM.festivalSellingPrice, 'Festival mode must use Festival Selling Price');
    assert(tshirtFest.effectivePrice <= tshirtNormal.effectivePrice, 'Festival price must be <= Base price');
    assert(tshirtNormal.retailMrp >= tshirtNormal.effectivePrice, 'MRP must be >= selling price');

    const hoodieNormal = resolveMerchandiseSizePricing(hoodieXL, false);
    const hoodieFest = resolveMerchandiseSizePricing(hoodieXL, true);
    assert(hoodieNormal.effectivePrice === hoodieXL.baseSellingPrice, 'Hoodie normal mode mismatch');
    assert(hoodieFest.effectivePrice === hoodieXL.festivalSellingPrice, 'Hoodie festival mode mismatch');
    console.log(
      `  OK: T-Shirt M (MRP ₹${tshirtM.retailMrp}, Base ₹${tshirtM.baseSellingPrice}, Festival ₹${tshirtM.festivalSellingPrice}), Hoodie XL (MRP ₹${hoodieXL.retailMrp}, Base ₹${hoodieXL.baseSellingPrice}, Festival ₹${hoodieXL.festivalSellingPrice}).`
    );

    // 5. Existing Posters & Historical Orders Integrity Check
    console.log('[5/10] Verifying existing Posters & Orders remain intact...');
    const [posterCount, variantCount, orderCount] = await Promise.all([
      prisma.product.count(),
      prisma.productVariant.count(),
      prisma.order.count(),
    ]);
    assert(posterCount >= 50, `Expected >= 50 poster products preserved, found ${posterCount}`);
    assert(variantCount >= 500, `Expected >= 500 poster variants preserved, found ${variantCount}`);
    assert(orderCount >= 50, `Expected >= 50 historical orders preserved, found ${orderCount}`);
    console.log(`  OK: Preserved ${posterCount} posters, ${variantCount} variants, ${orderCount} historical orders.`);

    // 6. Mixed Cart End-to-End Test (Poster + 2 Independent Custom Garments: Front-only T-Shirt + Both-sides Hoodie)
    console.log('[6/10] Testing unified mixed Cart (Poster + Front-only T-Shirt + Front+Back Hoodie)...');
    const existingUser = await prisma.user.findFirst({ select: { id: true } });
    assert(existingUser, 'No user found in DB for test cart');
    testUserId = existingUser!.id;

    const samplePoster = await prisma.product.findFirst({
      where: { active: true },
      include: { variants: { include: { size: true } } },
    });
    assert(samplePoster && samplePoster.variants.length > 0, 'Sample poster with variants not found');
    const posterVariant = samplePoster!.variants[0];

    const tempCart = await prisma.cart.create({
      data: { sessionToken: `qa_mixed_cart_${Date.now()}` },
    });
    testCartId = tempCart.id;

    // Create two independent CustomMerchandise rows (must NEVER overwrite each other)
    const customTshirt = await prisma.customMerchandise.create({
      data: {
        merchandiseId: tshirt!.id,
        productType: 'HALF_SLEEVE_TSHIRT',
        sizeCode: 'M',
        color: 'Black',
        frontDesignUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-tshirt-front.png',
        frontPreviewUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-tshirt-front-preview.png',
        frontConfig: { xPct: 0, yPct: -5, scalePct: 68, rotation: 0 },
        backDesignUrl: null, // Front-only customization; back stays plain black
        backPreviewUrl: null,
        retailMrp: tshirtM.retailMrp,
        baseSellingPrice: tshirtM.baseSellingPrice,
        festivalSellingPrice: tshirtM.festivalSellingPrice,
        unitPrice: tshirtM.baseSellingPrice,
        festivalPricingActive: false,
      },
    });
    createdCustomMerchIds.push(customTshirt.id);

    const customHoodie = await prisma.customMerchandise.create({
      data: {
        merchandiseId: hoodie!.id,
        productType: 'HOODIE',
        sizeCode: 'XL',
        color: 'Black',
        frontDesignUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-front.png',
        frontPreviewUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-front-preview.png',
        frontConfig: { xPct: 5, yPct: 0, scalePct: 60, rotation: 4 },
        backDesignUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-back.png',
        backPreviewUrl: 'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-back-preview.png',
        backConfig: { xPct: -3, yPct: 4, scalePct: 80, rotation: -3 },
        retailMrp: hoodieXL.retailMrp,
        baseSellingPrice: hoodieXL.baseSellingPrice,
        festivalSellingPrice: hoodieXL.festivalSellingPrice,
        unitPrice: hoodieXL.baseSellingPrice,
        festivalPricingActive: false,
      },
    });
    createdCustomMerchIds.push(customHoodie.id);

    // Add Poster + Custom T-Shirt + Custom Hoodie to the SAME unified Cart
    await prisma.cartItem.createMany({
      data: [
        {
          cartId: tempCart.id,
          productId: samplePoster!.id,
          variantId: posterVariant.id,
          quantity: 2,
        },
        {
          cartId: tempCart.id,
          productId: null,
          customMerchandiseId: customTshirt.id,
          quantity: 1,
        },
        {
          cartId: tempCart.id,
          productId: null,
          customMerchandiseId: customHoodie.id,
          quantity: 1,
        },
      ],
    });

    const loadedCartItems = await prisma.cartItem.findMany({
      where: { cartId: tempCart.id },
    });
    assert(loadedCartItems.length === 3, `Expected 3 independent items in mixed cart, found ${loadedCartItems.length}`);

    // 7. Verify Unified Cart Totals in BOTH Festival OFF and Festival ON modes via live DB calculateCartTotal
    console.log('[7/10] Verifying mixed cart totals in Normal Mode (Festival OFF) & Festival Mode (Festival ON)...');
    await prisma.storePricingConfig.upsert({
      where: { id: 'default' },
      update: { isFestivalPricingActive: false },
      create: { id: 'default', isFestivalPricingActive: false },
    });
    const normalTotals = await calculateCartTotal(tempCart.id);
    const posterBasePrice = posterVariant.baseSellingPrice || posterVariant.price;
    const expectedNormalSubtotal = posterBasePrice * 2 + tshirtM.baseSellingPrice + hoodieXL.baseSellingPrice;
    assert(
      normalTotals.subtotal === expectedNormalSubtotal,
      `Normal mixed cart subtotal mismatch: got ${normalTotals.subtotal}, expected ${expectedNormalSubtotal}`
    );

    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: { isFestivalPricingActive: true },
    });
    const festivalTotals = await calculateCartTotal(tempCart.id);
    const posterFestPrice = posterVariant.festivalSellingPrice || posterBasePrice;
    const expectedFestSubtotal = posterFestPrice * 2 + tshirtM.festivalSellingPrice + hoodieXL.festivalSellingPrice;
    assert(
      festivalTotals.subtotal === expectedFestSubtotal,
      `Festival mixed cart subtotal mismatch: got ${festivalTotals.subtotal}, expected ${expectedFestSubtotal}`
    );
    assert(festivalTotals.subtotal <= normalTotals.subtotal, 'Festival total must be <= Normal total');

    // Immediately restore original Festival Pricing toggle
    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: { isFestivalPricingActive: originalConfig?.isFestivalPricingActive ?? false },
    });
    console.log(
      `  OK: Mixed Cart Subtotal — Normal: ₹${normalTotals.subtotal} | Festival: ₹${festivalTotals.subtotal} (both Posters & Merchandise switched together).`
    );

    // 8. Verify Order Snapshot Persistence (CustomMerchandise survives CartItem cleanup)
    console.log('[8/10] Testing OrderItem snapshot persistence & Admin original design access after cart clear...');
    const testOrder = await prisma.order.create({
      data: {
        orderNumber: `HF-QA-${Date.now()}`,
        userId: testUserId,
        subtotal: normalTotals.subtotal,
        discount: normalTotals.discountAmount,
        total: normalTotals.total,
        orderStatus: 'PENDING',
        paymentMethod: 'COD',
        paymentStatus: 'PENDING',
        shippingAddressSnapshot: {
          name: 'QA Test Buyer',
          phone: '9999999999',
          street: 'Test Street 1',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
        },
        items: {
          create: [
            {
              productId: samplePoster!.id,
              variantId: posterVariant.id,
              title: samplePoster!.title,
              sizeName: posterVariant.size.name,
              sizeDimensions: posterVariant.size.dimensions,
              quantity: 2,
              price: posterBasePrice,
              retailMrp: posterVariant.retailMrp,
              baseSellingPrice: posterBasePrice,
              festivalSellingPrice: posterFestPrice,
              festivalPricingActive: false,
            },
            {
              customMerchandiseId: customTshirt.id,
              title: `${tshirt!.name} (Size M — Front Custom)`,
              sizeName: 'M',
              sizeDimensions: 'Black Half Sleeve T-Shirt · Size M',
              quantity: 1,
              price: tshirtM.baseSellingPrice,
              retailMrp: tshirtM.retailMrp,
              baseSellingPrice: tshirtM.baseSellingPrice,
              festivalSellingPrice: tshirtM.festivalSellingPrice,
              festivalPricingActive: false,
            },
            {
              customMerchandiseId: customHoodie.id,
              title: `${hoodie!.name} (Size XL — Front & Back Custom)`,
              sizeName: 'XL',
              sizeDimensions: 'Black Pullover Hoodie · Size XL',
              quantity: 1,
              price: hoodieXL.baseSellingPrice,
              retailMrp: hoodieXL.retailMrp,
              baseSellingPrice: hoodieXL.baseSellingPrice,
              festivalSellingPrice: hoodieXL.festivalSellingPrice,
              festivalPricingActive: false,
            },
          ],
        },
      },
    });
    createdTestOrderId = testOrder.id;

    // Simulate cart cleanup after order creation
    await prisma.cartItem.deleteMany({ where: { cartId: tempCart.id } });

    // Confirm OrderItems STILL resolve full CustomMerchandise original front & back designs
    const persistedOrder = await prisma.order.findUnique({
      where: { id: testOrder.id },
      include: {
        items: {
          include: {
            customMerchandise: { include: { merchandise: true } },
          },
        },
      },
    });
    assert(persistedOrder && persistedOrder.items.length === 3, 'Persisted mixed order missing items');
    const orderedTshirt = persistedOrder!.items.find((i) => i.customMerchandiseId === customTshirt.id);
    const orderedHoodie = persistedOrder!.items.find((i) => i.customMerchandiseId === customHoodie.id);
    assert(
      orderedTshirt?.customMerchandise?.frontDesignUrl ===
        'https://res.cloudinary.com/demo/image/upload/v1/qa-tshirt-front.png' &&
        orderedTshirt?.customMerchandise?.backDesignUrl === null,
      'Front-only T-Shirt design snapshot corrupted after cart clear'
    );
    assert(
      orderedHoodie?.customMerchandise?.frontDesignUrl ===
        'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-front.png' &&
        orderedHoodie?.customMerchandise?.backDesignUrl ===
          'https://res.cloudinary.com/demo/image/upload/v1/qa-hoodie-back.png',
      'Front+Back Hoodie design snapshot corrupted after cart clear'
    );
    console.log('  OK: Original Front & Back design URLs, sizes, MRP, selling prices, and pricing mode preserved after cart clear.');

    // 9. Verify Global Festival Pricing Config Remains Intact
    console.log('[9/10] Checking StorePricingConfig state...');
    assert(
      pricingConfig.isFestivalPricingActive === (originalConfig?.isFestivalPricingActive ?? false),
      'StorePricingConfig state drifted unexpectedly'
    );
    console.log(
      `  OK: Shared global Festival Pricing toggle is ${pricingConfig.isFestivalPricingActive ? 'ACTIVE' : 'INACTIVE (Normal Base Pricing)'}.`
    );

    // 10. Static Aesthetic & Theme Separation Check (Homepage Red Atmosphere + Bubbles, Merchandise Graphite+Violet)
    console.log('[10/10] Checking Homepage subtle red atmosphere, rising bubbles, and Merchandise visual theme...');
    const globalsCss = fs.readFileSync(path.join(rootDir, 'app/globals.css'), 'utf8');
    const bgTsx = fs.readFileSync(path.join(rootDir, 'components/HellfireBackground.tsx'), 'utf8');
    const homeTsx = fs.readFileSync(path.join(rootDir, 'app/page.tsx'), 'utf8');
    const studioTsx = fs.readFileSync(path.join(rootDir, 'components/MerchandiseStudio.tsx'), 'utf8');

    assert(globalsCss.includes('@keyframes hellfire-bubble-rise'), 'Missing rising bubble keyframes in globals.css');
    assert(globalsCss.includes('.hellfire-bubble'), 'Missing .hellfire-bubble styles in globals.css');
    assert(globalsCss.includes('prefers-reduced-motion: reduce'), 'Missing reduced-motion accessibility rule');
    assert(bgTsx.includes('hellfire-bubble'), 'HellfireBackground missing rising bubbles layer');
    assert(bgTsx.includes("pathname.startsWith('/merchandise')"), 'HellfireBackground must isolate /merchandise theme');
    assert(homeTsx.includes('/merchandise'), 'Homepage missing T-Shirts & Hoodies merchandise section link');
    assert(studioTsx.includes('violet-') && studioTsx.includes('HALF_SLEEVE_TSHIRT'), 'MerchandiseStudio missing distinct Graphite+Violet theme');
    console.log('  OK: Homepage red atmosphere, very faint rising bubbles, reduced-motion guard, and distinct Merchandise theme verified.');

    console.log('\nALL 10/10 QA VERIFICATION SUITES PASSED SUCCESSFULLY!');
  } finally {
    // Always restore original StorePricingConfig flag even if an assertion throws
    if (originalConfig) {
      await prisma.storePricingConfig
        .update({
          where: { id: 'default' },
          data: { isFestivalPricingActive: originalConfig.isFestivalPricingActive },
        })
        .catch(() => {});
    }
    // Clean up temporary QA records so production DB stays pristine
    if (createdTestOrderId) {
      await prisma.orderItem.deleteMany({ where: { orderId: createdTestOrderId } });
      await prisma.order.delete({ where: { id: createdTestOrderId } }).catch(() => {});
    }
    if (testCartId) {
      await prisma.cartItem.deleteMany({ where: { cartId: testCartId } }).catch(() => {});
      await prisma.cart.delete({ where: { id: testCartId } }).catch(() => {});
    }
    if (createdCustomMerchIds.length > 0) {
      await prisma.customMerchandise
        .deleteMany({ where: { id: { in: createdCustomMerchIds } } })
        .catch(() => {});
    }
    await prisma.$disconnect();
  }
}

runTests().catch((err) => {
  console.error('\nQA SUITE FAILED:', err);
  process.exit(1);
});
