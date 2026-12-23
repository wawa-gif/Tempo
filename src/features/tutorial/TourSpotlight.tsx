import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { usePreferences } from '@/hooks/useLiveData';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Non-blocking pulsing highlight ring + floating pill label pointing to the live DOM control
 * matching the current tutorial step. Never intercepts clicks.
 */
export function TourSpotlight({
  selector,
  label,
  active,
}: {
  selector?: string;
  label?: string;
  active: boolean;
}) {
  const preferences = usePreferences();
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    if (!active || !selector) {
      setRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(selector);
      if (!(el instanceof HTMLElement)) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(null);
        return;
      }
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };

    measure();
    // Retry briefly for React.lazy() route mounts & layout transitions
    const t1 = window.setTimeout(measure, 180);
    const t2 = window.setTimeout(measure, 480);

    const observer = new MutationObserver(() => measure());
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [active, selector]);

  if (!active || !rect) return null;

  const pad = 6;
  const top = Math.max(4, rect.top - pad);
  const left = Math.max(4, rect.left - pad);
  const width = Math.min(window.innerWidth - left - 4, rect.width + pad * 2);
  const height = Math.min(window.innerHeight - top - 4, rect.height + pad * 2);

  // Place pill cleanly below the target unless near the bottom edge
  const placeBelow = top + height + 40 < window.innerHeight;
  const pillTop = placeBelow ? top + height + 8 : Math.max(8, top - 34);
  const pillLeft = Math.max(8, Math.min(window.innerWidth - 240, left));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[calc(var(--z-floating)-1)] overflow-hidden"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={
          preferences.reducedMotion
            ? { opacity: 1, scale: 1 }
            : { opacity: [0.85, 1, 0.85], scale: [1, 1.01, 1] }
        }
        transition={
          preferences.reducedMotion
            ? { duration: 0.2 }
            : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' }
        }
        style={{ top, left, width, height }}
        className="absolute rounded-[var(--radius-md)] border-2 border-[var(--accent)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_22%,transparent)]"
      />
      {label && (
        <motion.div
          initial={{ opacity: 0, y: placeBelow ? -4 : 4 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ top: pillTop, left: pillLeft }}
          className="absolute max-w-[232px] rounded-full bg-[var(--ink-strong)] px-3 py-1 text-[11px] font-semibold text-[var(--bg)] shadow-[var(--shadow-md)] truncate"
        >
          {label}
        </motion.div>
      )}
    </div>
  );
}
