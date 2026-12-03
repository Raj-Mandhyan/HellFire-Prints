'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';

interface BubbleSpec {
  id: number;
  style: React.CSSProperties;
}

export default function HellfireBackground() {
  const pathname = usePathname() || '/';
  const isHome = pathname === '/';
  const isMerchandise = pathname.startsWith('/merchandise');

  // Determine intensity based on path (0.0 to 1.0)
  const intensity = useMemo(() => {
    if (pathname === '/') return 0.95;
    if (pathname.startsWith('/merchandise')) return 0;
    if (pathname.startsWith('/admin')) return 0.25;
    if (pathname.startsWith('/checkout')) return 0.35;
    if (pathname.startsWith('/custom-poster')) return 0.35;
    if (pathname.startsWith('/product/')) return 0.55;
    if (pathname.startsWith('/cart')) return 0.45;
    if (pathname.startsWith('/search')) return 0.65;
    if (pathname.startsWith('/account')) return 0.45;
    return 0.45;
  }, [pathname]);

  const [particles, setParticles] = useState<{ id: number; style: React.CSSProperties }[]>([]);
  const [bubbles, setBubbles] = useState<BubbleSpec[]>([]);

  // Generate subtle floating embers + very faint rising homepage bubbles client-side to avoid hydration mismatch
  useEffect(() => {
    const emberList = Array.from({ length: 14 }).map((_, i) => {
      const left = `${Math.random() * 92 + 4}%`;
      const size = `${Math.random() * 2.5 + 1.8}px`;
      const delay = `${Math.random() * 9}s`;
      const duration = `${Math.random() * 7 + 8}s`;
      const colors = ['#A51C0A', '#C1121F', '#E85D04', '#F26A1B', '#FF6B4A'];
      const color = colors[i % colors.length];

      return {
        id: i,
        style: {
          left,
          width: size,
          height: size,
          animationDelay: delay,
          animationDuration: duration,
          backgroundColor: color,
          boxShadow: `0 0 8px ${color}`,
        } as React.CSSProperties,
      };
    });

    // 22 very faint, soft translucent bubbles slowly rising from bottom to top on the Homepage
    const bubbleList: BubbleSpec[] = Array.from({ length: 22 }).map((_, i) => {
      // Spread evenly across viewport with slight organic randomness
      const band = (i / 22) * 94 + 3;
      const jitter = (Math.random() - 0.5) * 4;
      const left = `${Math.min(97, Math.max(2, band + jitter)).toFixed(2)}%`;
      const diameter = Math.round(7 + Math.random() * 17); // 7px to 24px
      const duration = (15 + Math.random() * 15).toFixed(1); // 15s to 30s slow rise
      // Negative delay ensures some bubbles are already gently mid-rise on initial view
      const delay = `${(-Math.random() * 22).toFixed(1)}s`;
      const opacity = (0.07 + Math.random() * 0.1).toFixed(3); // Very faint: 0.07 to 0.17
      const blurPx = (0.4 + Math.random() * 1.1).toFixed(1);
      const swayPx = `${Math.round((Math.random() - 0.5) * 44)}px`;

      return {
        id: i,
        style: {
          left,
          width: `${diameter}px`,
          height: `${diameter}px`,
          animationDuration: `${duration}s`,
          animationDelay: delay,
          filter: `blur(${blurPx}px)`,
          '--bubble-opacity': opacity,
          '--bubble-sway': swayPx,
        } as React.CSSProperties,
      };
    });

    const frameId = requestAnimationFrame(() => {
      setParticles(emberList);
      setBubbles(bubbleList);
    });
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Merchandise section uses its own distinct Dark Graphite + Electric Violet theme without crimson bleed
  if (isMerchandise) {
    return (
      <div
        className="fixed inset-0 overflow-hidden pointer-events-none z-[-50] select-none bg-[#0a0a0f]"
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="fixed inset-0 overflow-hidden pointer-events-none z-[-50] select-none bg-[#090304]"
      style={
        {
          '--hellfire-intensity': intensity,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {/* Layer 1: Refined Subtle Red-Tinted Obsidian Base Gradient */}
      <div
        className={`absolute inset-0 transition-colors duration-1000 ${
          isHome
            ? 'bg-gradient-to-b from-[#160508] via-[#0e0406] to-[#170609]'
            : 'bg-gradient-to-tr from-[#080304] via-[#100506] to-[#160607]'
        }`}
      />

      {/* Layer 1B: Homepage Soft Red Atmospheric Radial Lighting (subtle, never harsh or flat red) */}
      {isHome && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,rgba(193,18,31,0.16),transparent_70%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_100%,rgba(155,15,28,0.14),transparent_72%)]" />
        </>
      )}

      {/* Layer 2 & 3: Large Blurred Crimson & Warm Ember Ambient Glows */}
      <div
        className="absolute top-[8%] left-[-10%] w-[60vw] h-[60vw] max-w-[820px] max-h-[820px] rounded-full bg-[#6A0A12] blur-[155px] mix-blend-screen transition-all duration-1000 ease-in-out"
        style={{
          opacity: isHome ? 0.24 : 'calc(var(--hellfire-intensity) * 0.22)',
          animation: 'float-glow-1 22s ease-in-out infinite',
        }}
      />

      <div
        className="absolute bottom-[4%] right-[-10%] w-[56vw] h-[56vw] max-w-[740px] max-h-[740px] rounded-full bg-[#7A0E15] blur-[150px] mix-blend-screen transition-all duration-1000 ease-in-out"
        style={{
          opacity: isHome ? 0.2 : 'calc(var(--hellfire-intensity) * 0.18)',
          animation: 'float-glow-2 26s ease-in-out infinite',
        }}
      />

      <div
        className="absolute top-[42%] left-[28%] w-[48vw] h-[34vh] max-w-[620px] rounded-full bg-[#C1121F] blur-[185px] mix-blend-screen transition-all duration-1000 ease-in-out"
        style={{
          opacity: isHome ? 0.1 : 'calc(var(--hellfire-intensity) * 0.07)',
          animation: 'float-glow-1 30s ease-in-out infinite',
        }}
      />

      {/* Layer 4: Subtle Dot Grid Overlay for structure depth */}
      <div
        className="absolute inset-0 bg-[radial-gradient(rgba(193,18,31,0.03)_1px,transparent_1px)] bg-[size:32px_32px] transition-all duration-1000"
        style={{
          opacity: 'var(--hellfire-intensity)',
        }}
      />

      {/* Layer 5: Slow-moving crimson-amber atmospheric shimmer */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-[#C1121F]/5 to-transparent mix-blend-screen transition-all duration-1000"
        style={{
          opacity: 'calc(var(--hellfire-intensity) * 0.45)',
          backgroundSize: '200% 100%',
          animation: 'slow-pan 28s linear infinite',
        }}
      />

      {/* Layer 6: Homepage Very Faint Rising Bubbles (lightweight CSS, reduced-motion aware) */}
      {isHome && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none hide-on-reduced-motion">
          {bubbles.map((b) => (
            <div key={b.id} className="hellfire-bubble" style={b.style} />
          ))}
        </div>
      )}

      {/* Layer 7: Sparse CSS floating embers */}
      <div
        className="absolute inset-x-0 bottom-0 top-0 transition-opacity duration-1000 overflow-hidden hide-on-reduced-motion"
        style={{
          opacity: 'calc(var(--hellfire-intensity) * 0.72)',
        }}
      >
        {particles.map((p) => (
          <div
            key={p.id}
            className="absolute bottom-[-10px] rounded-full animate-float-ember opacity-0"
            style={p.style}
          />
        ))}
      </div>
    </div>
  );
}
