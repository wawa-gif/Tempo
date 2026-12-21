import {
  BookOpen,
  Briefcase,
  Calendar,
  Code2,
  Coffee,
  Compass,
  Dumbbell,
  Flame,
  GraduationCap,
  Heart,
  Home,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Music,
  Palette,
  Rocket,
  Sparkles,
  Star,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';

export const SPACE_ICON_MAP: Record<string, LucideIcon> = {
  GraduationCap,
  Code2,
  Leaf,
  Users,
  BookOpen,
  Briefcase,
  Calendar,
  Coffee,
  Compass,
  Dumbbell,
  Flame,
  Heart,
  Home,
  LayoutGrid,
  Lightbulb,
  Music,
  Palette,
  Rocket,
  Sparkles,
  Star,
  Target,
};

export const SPACE_ICON_OPTIONS = Object.keys(SPACE_ICON_MAP);

export function SpaceIcon({
  name,
  className = 'h-4 w-4',
  style,
}: {
  name?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = (name && SPACE_ICON_MAP[name]) || Compass;
  return <Icon className={className} style={style} />;
}
