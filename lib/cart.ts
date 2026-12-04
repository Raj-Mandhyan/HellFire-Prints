import prisma from '@/lib/prisma';

/**
 * Merge guest cart (identified by sessionToken) with the authenticated user's cart.
 * Executed server-side upon successful registration or login.
 * Preserves custom posters and custom merchandise independently without overwriting
 * or triggering unique constraint collisions on customPosterId / customMerchandiseId.
 */
export async function mergeCarts(sessionToken: string, userId: string): Promise<void> {
  if (!sessionToken || !userId) return;

  try {
    // 1. Fetch guest cart
    const guestCart = await prisma.cart.findUnique({
      where: { sessionToken },
      include: {
        items: {
          include: {
            variant: true,
          },
        },
      },
    });

    // Case C/D: Guest has no cart or guest cart is empty, do nothing
    if (!guestCart || !guestCart.items.length) {
      return;
    }

    // 2. Fetch authenticated user's cart
    const userCart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: true,
      },
    });

    // Case A: Guest has cart, user has no cart -> Transfer guest cart to user
    if (!userCart) {
      await prisma.cart.update({
        where: { id: guestCart.id },
        data: {
          userId: userId,
          sessionToken: null, // Detach guest session token
        },
      });
      return;
    }

    // Case B: Guest has cart, user already has cart -> Merge items safely
    await prisma.$transaction(async (tx) => {
      for (const guestItem of guestCart.items) {
        // Custom Posters & Custom Merchandise are ALWAYS independent items (unique FK).
        // Move ownership directly by updating cartId so designs never collide or get lost.
        if (guestItem.customPosterId || guestItem.customMerchandiseId) {
          await tx.cartItem.update({
            where: { id: guestItem.id },
            data: { cartId: userCart.id },
          });
          continue;
        }

        // Standard catalog posters: match strictly on productId + variantId (both non-custom)
        const matchingUserItem = userCart.items.find(
          (uItem) =>
            !uItem.customPosterId &&
            !uItem.customMerchandiseId &&
            uItem.productId === guestItem.productId &&
            uItem.variantId === guestItem.variantId
        );

        if (matchingUserItem) {
          let mergedQty = matchingUserItem.quantity + guestItem.quantity;
          if (guestItem.variant) {
            mergedQty = Math.min(mergedQty, guestItem.variant.stock);
          }
          if (mergedQty > 0) {
            await tx.cartItem.update({
              where: { id: matchingUserItem.id },
              data: { quantity: mergedQty },
            });
          }
          await tx.cartItem.delete({
            where: { id: guestItem.id },
          });
        } else {
          let transferQty = guestItem.quantity;
          if (guestItem.variant) {
            transferQty = Math.min(transferQty, guestItem.variant.stock);
          }
          if (transferQty > 0) {
            await tx.cartItem.update({
              where: { id: guestItem.id },
              data: {
                cartId: userCart.id,
                quantity: transferQty,
              },
            });
          } else {
            await tx.cartItem.delete({
              where: { id: guestItem.id },
            });
          }
        }
      }

      // Delete the now-empty guest cart container
      await tx.cart.delete({
        where: { id: guestCart.id },
      });
    });
  } catch (error) {
    console.error('Error merging guest cart to user cart:', error);
  }
}
