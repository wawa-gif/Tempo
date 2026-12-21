import { cn } from '@/lib/utils';
import { PROVIDER_META } from '@/services/integrations/types';
import type { ExternalProvider } from '@/types/domain';

export function SourceBadge({
  provider,
  courseName,
  className,
}: {
  provider: ExternalProvider;
  courseName?: string;
  className?: string;
}) {
  const meta = PROVIDER_META[provider];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-3.5 whitespace-nowrap',
        className,
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${meta.color} 15%, transparent)`,
        color: `color-mix(in srgb, ${meta.color} 85%, var(--ink-strong))`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.color }}
      />
      <span>{meta.shortLabel}</span>
      {courseName && <span className="opacity-75 truncate max-w-[90px]">· {courseName}</span>}
    </span>
  );
}
