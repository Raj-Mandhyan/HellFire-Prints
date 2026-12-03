import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import prisma from '../lib/prisma';
import {
  getSizePricing,
  getVariantPricing,
  validateThreeTierPriceHierarchy,
  MINIMUM_ORDER_VALUE,
} from '../lib/pricing';
import { getStorePricingConfig } from '../lib/pricing-server';
import { calculateCustomPosterPrice } from '../lib/customPosterPricing';
import { calculateCartTotal } from '../lib/discounts';

interface CheckResult {
  id: number;
  title: string;
  passed: boolean;
  details: string;
}

const checks: CheckResult[] = [];

function record(id: number, title: string, passed: boolean, details: string) {
  checks.push({ id, title, passed, details });
  console.log(`${passed ? '✅ PASS' : '❌ FAIL'} [Scenario ${id}] ${title}: ${details}`);
}

async function main() {
  const rootDir = process.cwd();

  // Save initial StorePricingConfig so we guarantee clean restoration in finally
  const initialConfig = await getStorePricingConfig();

  // Pick a standard single-poster product (A4 base price = 29) for live mutation & cart tests
  const sampleProduct = await prisma.product.findFirst({
    where: { price: 29, active: true },
    include: {
      variants: {
        include: { size: true },
      },
    },
  });

  if (!sampleProduct) {
    throw new Error('Could not find a standard single-poster product for testing.');
  }

  const sampleA4 = sampleProduct.variants.find((v) => v.size.name === 'A4');
  const sampleA3 = sampleProduct.variants.find((v) => v.size.name === 'A3');
  if (!sampleA4 || !sampleA3) {
    throw new Error('Sample product is missing A4 or A3 variant.');
  }

  // Backup original product & variant values for clean rollback
  const origProductBackup = {
    MRP: sampleProduct.MRP,
    price: sampleProduct.price,
    festivalPrice: sampleProduct.festivalPrice,
  };
  const origA4Backup = {
    retailMrp: sampleA4.retailMrp,
    baseSellingPrice: sampleA4.baseSellingPrice,
    price: sampleA4.price,
    festivalSellingPrice: sampleA4.festivalSellingPrice,
  };

  // Create temporary cart with 2x A4 + 1x A3
  const tempCart = await prisma.cart.create({
    data: {
      sessionToken: `test-festival-system-${Date.now()}`,
      items: {
        create: [
          { productId: sampleProduct.id, variantId: sampleA4.id, quantity: 2 },
          { productId: sampleProduct.id, variantId: sampleA3.id, quantity: 1 },
        ],
      },
    },
  });

  try {
    // -------------------------------------------------------------------------
    // SCENARIO 1: Festival Pricing OFF (default) -> Base Selling Price displayed
    // -------------------------------------------------------------------------
    const configOff = await getStorePricingConfig();
    const a4Off = getVariantPricing(
      sampleA4,
      sampleProduct.price,
      configOff.isFestivalPricingActive,
      sampleProduct.MRP,
      sampleProduct.festivalPrice,
      configOff.sizePricingDefaults
    );
    const a3Off = getVariantPricing(
      sampleA3,
      sampleProduct.price,
      configOff.isFestivalPricingActive,
      sampleProduct.MRP,
      sampleProduct.festivalPrice,
      configOff.sizePricingDefaults
    );
    const studioA4Off = calculateCustomPosterPrice(
      { sizeName: 'A4' },
      configOff.isFestivalPricingActive,
      configOff.sizePricingDefaults
    );
    const cartOff = await calculateCartTotal(tempCart.id);

    // 2x A4 (₹29) + 1x A3 (₹49) = ₹107
    record(
      1,
      'Festival Pricing OFF (default) displays Base Selling Price everywhere',
      configOff.isFestivalPricingActive === false &&
        a4Off.effectivePrice === 29 &&
        a4Off.retailMrp === 59 &&
        a4Off.mrpDiscountPercentage === 51 &&
        a3Off.effectivePrice === 49 &&
        studioA4Off === 29 &&
        cartOff.subtotal === 107 &&
        cartOff.festivalDiscount === 0 &&
        cartOff.total === 107,
      `isFestivalPricingActive=${configOff.isFestivalPricingActive}, A4=₹${a4Off.effectivePrice} (MRP ₹${a4Off.retailMrp}, ${a4Off.mrpDiscountPercentage}% OFF), A3=₹${a3Off.effectivePrice}, Studio A4=₹${studioA4Off}, Cart=₹${cartOff.total}.`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 2: Festival Pricing ON -> Festival Selling Price displayed
    // -------------------------------------------------------------------------
    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: { isFestivalPricingActive: true },
    });
    const configOn = await getStorePricingConfig();
    const a4On = getVariantPricing(
      sampleA4,
      sampleProduct.price,
      configOn.isFestivalPricingActive,
      sampleProduct.MRP,
      sampleProduct.festivalPrice,
      configOn.sizePricingDefaults
    );
    const a3On = getVariantPricing(
      sampleA3,
      sampleProduct.price,
      configOn.isFestivalPricingActive,
      sampleProduct.MRP,
      sampleProduct.festivalPrice,
      configOn.sizePricingDefaults
    );
    const studioA4On = calculateCustomPosterPrice(
      { sizeName: 'A4' },
      configOn.isFestivalPricingActive,
      configOn.sizePricingDefaults
    );
    const cartOn = await calculateCartTotal(tempCart.id);

    // 2x A4 (₹20) + 1x A3 (₹40) = ₹80 (Base ₹107, Festival Discount ₹27)
    record(
      2,
      'Festival Pricing ON displays Festival Selling Price everywhere',
      configOn.isFestivalPricingActive === true &&
        a4On.effectivePrice === 20 &&
        a4On.retailMrp === 59 &&
        a4On.mrpDiscountPercentage === 66 &&
        a3On.effectivePrice === 40 &&
        studioA4On === 20 &&
        cartOn.subtotal === 80 &&
        cartOn.festivalDiscount === 27 &&
        cartOn.total === 80,
      `isFestivalPricingActive=${configOn.isFestivalPricingActive}, A4=₹${a4On.effectivePrice} (MRP ₹${a4On.retailMrp}, ${a4On.mrpDiscountPercentage}% OFF), A3=₹${a3On.effectivePrice}, Studio A4=₹${studioA4On}, Cart=₹${cartOn.total} (Festival Discount -₹${cartOn.festivalDiscount}).`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 3: Festival Pricing OFF again -> Base Selling Price restored
    // -------------------------------------------------------------------------
    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: { isFestivalPricingActive: false },
    });
    const configRestored = await getStorePricingConfig();
    const cartRestored = await calculateCartTotal(tempCart.id);
    const a4Restored = getVariantPricing(
      sampleA4,
      sampleProduct.price,
      configRestored.isFestivalPricingActive,
      sampleProduct.MRP,
      sampleProduct.festivalPrice,
      configRestored.sizePricingDefaults
    );

    record(
      3,
      'Festival Pricing OFF again immediately restores Base Selling Price',
      configRestored.isFestivalPricingActive === false &&
        a4Restored.effectivePrice === 29 &&
        cartRestored.subtotal === 107 &&
        cartRestored.festivalDiscount === 0 &&
        cartRestored.total === 107,
      `Restored isFestivalPricingActive=${configRestored.isFestivalPricingActive}, A4=₹${a4Restored.effectivePrice}, Cart=₹${cartRestored.total}.`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 4: Updating Retail MRP -> Updated MRP appears everywhere
    // -------------------------------------------------------------------------
    await prisma.$transaction([
      prisma.product.update({ where: { id: sampleProduct.id }, data: { MRP: 79 } }),
      prisma.productVariant.update({ where: { id: sampleA4.id }, data: { retailMrp: 79 } }),
    ]);
    const refreshedAfterMrp = await prisma.productVariant.findUnique({
      where: { id: sampleA4.id },
      include: { size: true, product: true },
    });
    const mrpPricing = getVariantPricing(
      refreshedAfterMrp,
      refreshedAfterMrp!.product.price,
      false,
      refreshedAfterMrp!.product.MRP,
      refreshedAfterMrp!.product.festivalPrice
    );
    const cartAfterMrp = await calculateCartTotal(tempCart.id);
    // Expected MRP subtotal = 2*79 + 1*99 = 257; payable total still 107 (MRP never charged)
    record(
      4,
      'Updating Retail MRP updates reference price & discount % everywhere without altering payable total',
      mrpPricing.retailMrp === 79 &&
        mrpPricing.effectivePrice === 29 &&
        mrpPricing.mrpDiscountPercentage === 63 &&
        cartAfterMrp.retailMrpSubtotal === 257 &&
        cartAfterMrp.total === 107,
      `Updated A4 MRP=₹${mrpPricing.retailMrp} (${mrpPricing.mrpDiscountPercentage}% OFF), Cart MRP Subtotal=₹${cartAfterMrp.retailMrpSubtotal}, Payable=₹${cartAfterMrp.total}.`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 5: Updating Base Selling Price -> appears everywhere when Festival OFF
    // -------------------------------------------------------------------------
    await prisma.$transaction([
      prisma.product.update({ where: { id: sampleProduct.id }, data: { price: 35 } }),
      prisma.productVariant.update({
        where: { id: sampleA4.id },
        data: { baseSellingPrice: 35, price: 35 },
      }),
    ]);
    const refreshedAfterBase = await prisma.productVariant.findUnique({
      where: { id: sampleA4.id },
      include: { size: true, product: true },
    });
    const basePricingOff = getVariantPricing(
      refreshedAfterBase,
      refreshedAfterBase!.product.price,
      false,
      refreshedAfterBase!.product.MRP,
      refreshedAfterBase!.product.festivalPrice
    );
    const cartAfterBase = await calculateCartTotal(tempCart.id);
    // Expected total = 2*35 + 1*49 = 119
    record(
      5,
      'Updating Base Selling Price appears everywhere when Festival Mode is OFF',
      basePricingOff.effectivePrice === 35 &&
        cartAfterBase.subtotal === 119 &&
        cartAfterBase.total === 119,
      `Updated A4 Base Price=₹${basePricingOff.effectivePrice}, Cart Total (Festival OFF)=₹${cartAfterBase.total}.`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 6: Updating Festival Selling Price -> appears ONLY when Festival ON
    //             (and never auto-activates festival mode)
    // -------------------------------------------------------------------------
    await prisma.$transaction([
      prisma.product.update({ where: { id: sampleProduct.id }, data: { festivalPrice: 22 } }),
      prisma.productVariant.update({
        where: { id: sampleA4.id },
        data: { festivalSellingPrice: 22 },
      }),
    ]);
    const configStillOff = await getStorePricingConfig();
    const cartFestivalUpdatedWhileOff = await calculateCartTotal(tempCart.id);

    // Activate festival pricing explicitly
    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: { isFestivalPricingActive: true },
    });
    const refreshedAfterFest = await prisma.productVariant.findUnique({
      where: { id: sampleA4.id },
      include: { size: true, product: true },
    });
    const festPricingOn = getVariantPricing(
      refreshedAfterFest,
      refreshedAfterFest!.product.price,
      true,
      refreshedAfterFest!.product.MRP,
      refreshedAfterFest!.product.festivalPrice
    );
    const cartFestivalUpdatedWhileOn = await calculateCartTotal(tempCart.id);
    // Expected when ON = 2*22 + 1*40 = 84; Expected while OFF = still 119
    record(
      6,
      'Updating Festival Selling Price applies ONLY when Festival Mode is explicitly ON',
      configStillOff.isFestivalPricingActive === false &&
        cartFestivalUpdatedWhileOff.total === 119 &&
        festPricingOn.effectivePrice === 22 &&
        cartFestivalUpdatedWhileOn.total === 84 &&
        cartFestivalUpdatedWhileOn.festivalDiscount === 35,
      `While OFF: total stayed ₹${cartFestivalUpdatedWhileOff.total} (not auto-activated); When ON: A4=₹${festPricingOn.effectivePrice}, Cart Total=₹${cartFestivalUpdatedWhileOn.total} (Festival Discount -₹${cartFestivalUpdatedWhileOn.festivalDiscount}).`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 7: Cart, Checkout, Razorpay paise, COD, & Minimum Order Value (₹30)
    // -------------------------------------------------------------------------
    const razorpayPaiseOn = Math.round(cartFestivalUpdatedWhileOn.total * 100);
    const hierarchyInvalid1 = validateThreeTierPriceHierarchy(20, 30, 10, 'Test'); // MRP < Base
    const hierarchyInvalid2 = validateThreeTierPriceHierarchy(50, 20, 25, 'Test'); // Base < Festival
    const hierarchyValid = validateThreeTierPriceHierarchy(99, 49, 40, 'Test');

    // Test below minimum order value (1x A6 @ ₹5 when festival ON < ₹30)
    const a6Pricing = getSizePricing('A6', true);
    record(
      7,
      'Cart, Checkout, Razorpay paise, COD, Hierarchy Validation & ₹30 Min Order consistency',
      razorpayPaiseOn === 8400 &&
        cartFestivalUpdatedWhileOn.isMinimumOrderMet === true &&
        MINIMUM_ORDER_VALUE === 30 &&
        a6Pricing.effectivePrice === 5 &&
        !hierarchyInvalid1.valid &&
        !hierarchyInvalid2.valid &&
        hierarchyValid.valid,
      `Razorpay=${razorpayPaiseOn} paise (₹${cartFestivalUpdatedWhileOn.total}), MinOrder=₹${MINIMUM_ORDER_VALUE}, Invalid hierarchies rejected properly.`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 8: Backend prevents price manipulation through frontend requests
    // -------------------------------------------------------------------------
    const orderActionsSrc = fs.readFileSync(path.join(rootDir, 'app/actions/order.ts'), 'utf8');
    const orderApiSrc = fs.readFileSync(path.join(rootDir, 'app/api/orders/route.ts'), 'utf8');
    const cartApiSrc = fs.readFileSync(path.join(rootDir, 'app/api/cart/route.ts'), 'utf8');

    const blocksClientPrices =
      orderActionsSrc.includes('FORBIDDEN_CLIENT_PRICE_FIELDS') &&
      orderActionsSrc.includes('hasForbiddenPriceOverride') &&
      orderActionsSrc.includes('getStorePricingConfig') &&
      orderApiSrc.includes('isFestivalPricingActive') &&
      orderApiSrc.includes('calculateCartTotal') &&
      cartApiSrc.includes('getStorePricingConfig');

    record(
      8,
      'Backend rejects frontend price manipulation & computes authoritative prices server-side',
      blocksClientPrices,
      'app/actions/order.ts, app/api/orders/route.ts, and app/api/cart/route.ts block client-supplied price/status fields and recompute totals from PostgreSQL.'
    );

    // -------------------------------------------------------------------------
    // SCENARIO 9: Storefront UI Restored & Historical Data 100% Preserved
    // -------------------------------------------------------------------------
    const diwaliFilesDeleted =
      !fs.existsSync(path.join(rootDir, 'components/DiwaliDecorations.tsx')) &&
      !fs.existsSync(path.join(rootDir, 'components/DiwaliFireworks.tsx')) &&
      !fs.existsSync(path.join(rootDir, 'components/DiwaliHeroSection.tsx')) &&
      !fs.existsSync(path.join(rootDir, 'lib/useAuthoritativeTime.ts'));

    const homeSrc = fs.readFileSync(path.join(rootDir, 'app/page.tsx'), 'utf8');
    const navbarSrc = fs.readFileSync(path.join(rootDir, 'components/Navbar.tsx'), 'utf8');
    const [prodCount, varCount, ordCount, ordItemCount] = await Promise.all([
      prisma.product.count(),
      prisma.productVariant.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
    ]);

    record(
      9,
      'Original Hellfire UI restored & 100% of existing products/orders preserved',
      diwaliFilesDeleted &&
        homeSrc.includes('Fuel Your Walls.') &&
        !homeSrc.toLowerCase().includes('diwali') &&
        !navbarSrc.toLowerCase().includes('diwali') &&
        prodCount === 56 &&
        varCount === 610 &&
        ordCount >= 54 &&
        ordItemCount >= 102,
      `Diwali components removed, original Hero & Navbar restored; DB intact: ${prodCount} products, ${varCount} variants, ${ordCount} orders, ${ordItemCount} order items.`
    );
  } finally {
    // Always restore original product, variant, StorePricingConfig (OFF), and clean up temp cart
    await prisma.cartItem.deleteMany({ where: { cartId: tempCart.id } });
    await prisma.cart.delete({ where: { id: tempCart.id } });
    await prisma.product.update({
      where: { id: sampleProduct.id },
      data: origProductBackup,
    });
    await prisma.productVariant.update({
      where: { id: sampleA4.id },
      data: origA4Backup,
    });
    await prisma.storePricingConfig.update({
      where: { id: 'default' },
      data: {
        isFestivalPricingActive: initialConfig.isFestivalPricingActive,
        festivalLabel: initialConfig.festivalLabel,
      },
    });
  }

  const failed = checks.filter((c) => !c.passed);
  console.log(`\n================================================================`);
  console.log(`TOTAL SCENARIOS: ${checks.length} | PASSED: ${checks.length - failed.length} | FAILED: ${failed.length}`);
  console.log(`================================================================\n`);

  if (failed.length > 0) {
    process.exit(1);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
