import {
  Award,
  Banknote,
  Bike,
  Briefcase,
  Car,
  Coffee,
  Compass,
  Cookie,
  CreditCard,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  MessageCircle,
  MoreHorizontal,
  Pill,
  PlusCircle,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  Train,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';

const ICON_MAP = {
  utensils: Utensils,
  bike: Bike,
  coffee: Coffee,
  cookie: Cookie,
  car: Car,
  train: Train,
  fuel: Fuel,
  'shopping-bag': ShoppingBag,
  'shopping-basket': ShoppingBasket,
  shirt: Shirt,
  laptop: Laptop,
  home: Home,
  zap: Zap,
  wifi: Wifi,
  wrench: Wrench,
  'gamepad-2': Gamepad2,
  film: Film,
  compass: Compass,
  'heart-pulse': HeartPulse,
  pill: Pill,
  gift: Gift,
  'more-horizontal': MoreHorizontal,
  briefcase: Briefcase,
  award: Award,
  sparkles: Sparkles,
  'trending-up': TrendingUp,
  'plus-circle': PlusCircle,
  wallet: Wallet,
  banknote: Banknote,
  landmark: Landmark,
  'credit-card': CreditCard,
  smartphone: Smartphone,
  'message-circle': MessageCircle,
  tag: Tag,
} as const;

interface CategoryBadgeProps {
  icon: string;
  color: string;
  size?: number;
}

export function CategoryBadge({ icon, color, size = 16 }: CategoryBadgeProps) {
  const Icon = ICON_MAP[icon as keyof typeof ICON_MAP] ?? Tag;
  return (
    <span
      className="ledger-icon-badge"
      style={{
        backgroundColor: `${color}1f`,
        color,
      }}
      aria-hidden="true"
    >
      <Icon size={size} />
    </span>
  );
}
