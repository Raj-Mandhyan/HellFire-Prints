'use client';

import React from 'react';
import { CartProvider } from '@/context/CartContext';
import HellfireBackground from '@/components/HellfireBackground';
import CursorTrail from '@/components/CursorTrail';
import LoadingScreen from '@/components/LoadingScreen';
import MobileBottomNav from '@/components/MobileBottomNav';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <HellfireBackground />
      <CursorTrail />
      <LoadingScreen />
      {children}
      <MobileBottomNav />
    </CartProvider>
  );
}

export default Providers;

