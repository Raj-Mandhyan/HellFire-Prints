import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { mergeCarts } from '../lib/cart';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  console.log('=== VERIFYING BUG #1 FIX: GUEST-TO-USER CART MERGE WITH CUSTOM MERCHANDISE & CUSTOM POSTERS ===');
  let userId: string | null = null;
  let guestSession: string | null = null;
  const cmIds: string[] = [];
  const cpIds: string[] = [];

  try {
    const merch = await prisma.merchandiseProduct.findMany({ where: { active: true } });
    const tshirt = merch.find((m) => m.type === 'HALF_SLEEVE_TSHIRT')!;
    const hoodie = merch.find((m) => m.type === 'HOODIE')!;
    const baseCustomPoster = await prisma.product.findFirst({ where: { slug: 'custom-poster' } });
    const normalPoster = await prisma.product.findFirst({
      where: { active: true, NOT: { slug: 'custom-poster' } },
      include: { variants: true },
    });
    assert(tshirt && hoodie && normalPoster && normalPoster.variants[0], 'Missing seed catalog items');

    const user = await prisma.user.create({
      data: {
        name: 'QA Merge User',
        email: `qa.merge.${Date.now()}@hellfireprints.test`,
        passwordHash: await bcrypt.hash('Test@1234', 8),
      },
    });
    userId = user.id;

    // Existing user cart has 1 Hoodie (CustomMerchandise) + 1 normal poster
    const userHoodie = await prisma.customMerchandise.create({
      data: {
        merchandiseId: hoodie.id,
        productType: 'HOODIE',
        sizeCode: 'XL',
        color: 'Black',
        frontDesignUrl: 'https://res.cloudinary.com/demo/image/upload/v1/user-hoodie.png',
        retailMrp: 1499,
        baseSellingPrice: 999,
        festivalSellingPrice: 799,
        unitPrice: 999,
      },
    });
    cmIds.push(userHoodie.id);

    const userCart = await prisma.cart.create({
      data: {
        userId: user.id,
        items: {
          create: [
            { productId: normalPoster!.id, variantId: normalPoster!.variants[0].id, quantity: 1 },
            { productId: null, customMerchandiseId: userHoodie.id, quantity: 1 },
          ],
        },
      },
    });

    // Guest cart has 1 T-Shirt (CustomMerchandise) + 1 CustomPoster + 1 same normal poster
    const guestTshirt = await prisma.customMerchandise.create({
      data: {
        merchandiseId: tshirt.id,
        productType: 'HALF_SLEEVE_TSHIRT',
        sizeCode: 'M',
        color: 'Black',
        frontDesignUrl: 'https://res.cloudinary.com/demo/image/upload/v1/guest-tshirt.png',
        retailMrp: 799,
        baseSellingPrice: 499,
        festivalSellingPrice: 399,
        unitPrice: 499,
      },
    });
    cmIds.push(guestTshirt.id);

    const guestCp = await prisma.customPoster.create({
      data: {
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/guest-poster.png',
        orientation: 'PORTRAIT',
        sizeName: 'A4',
        frameName: '',
        paperType: 'Matte',
        price: 29,
      },
    });
    cpIds.push(guestCp.id);

    guestSession = `qa_guest_merge_${Date.now()}`;
    await prisma.cart.create({
      data: {
        sessionToken: guestSession,
        items: {
          create: [
            { productId: normalPoster!.id, variantId: normalPoster!.variants[0].id, quantity: 2 },
            { productId: null, customMerchandiseId: guestTshirt.id, quantity: 1 },
            { productId: baseCustomPoster?.id ?? null, customPosterId: guestCp.id, quantity: 1 },
          ],
        },
      },
    });

    await mergeCarts(guestSession, user.id);

    const merged = await prisma.cart.findUnique({
      where: { id: userCart.id },
      include: { items: true },
    });
    assert(merged && merged.items.length === 4, `Expected 4 items after merge (1 merged poster + user hoodie + guest tshirt + guest custom poster), got ${merged?.items.length}`);
    const mergedNormal = merged!.items.find((i) => i.productId === normalPoster!.id && !i.customPosterId);
    assert(mergedNormal?.quantity === 3, `Expected merged normal poster qty=3, got ${mergedNormal?.quantity}`);
    assert(merged!.items.some((i) => i.customMerchandiseId === userHoodie.id), 'User Hoodie lost!');
    assert(merged!.items.some((i) => i.customMerchandiseId === guestTshirt.id), 'Guest T-Shirt lost or overwritten!');
    assert(merged!.items.some((i) => i.customPosterId === guestCp.id), 'Guest Custom Poster lost!');

    const guestGone = await prisma.cart.findUnique({ where: { sessionToken: guestSession } });
    assert(!guestGone, 'Guest cart was not cleaned up after merge');
    console.log('OK: Guest-to-User cart merge preserved ALL 4 items (Hoodie, T-Shirt, Custom Poster, merged Normal Poster qty=3) with zero collisions!');
  } finally {
    if (userId) {
      const c = await prisma.cart.findUnique({ where: { userId } });
      if (c) {
        await prisma.cartItem.deleteMany({ where: { cartId: c.id } }).catch(() => {});
        await prisma.cart.delete({ where: { id: c.id } }).catch(() => {});
      }
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    if (guestSession) {
      const gc = await prisma.cart.findUnique({ where: { sessionToken: guestSession } });
      if (gc) {
        await prisma.cartItem.deleteMany({ where: { cartId: gc.id } }).catch(() => {});
        await prisma.cart.delete({ where: { id: gc.id } }).catch(() => {});
      }
    }
    if (cmIds.length) await prisma.customMerchandise.deleteMany({ where: { id: { in: cmIds } } }).catch(() => {});
    if (cpIds.length) await prisma.customPoster.deleteMany({ where: { id: { in: cpIds } } }).catch(() => {});
    await prisma.$disconnect();
  }
}

run().catch((e) => {
  console.error('CART MERGE TEST FAILED:', e);
  process.exit(1);
});
