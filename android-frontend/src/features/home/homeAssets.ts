import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ImageSourcePropType } from 'react-native';

import type { ThemeColors } from '@/ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const HERO_POSTER: ImageSourcePropType = require('../../../assets/home/hero-poster.jpg');

export const STEP_IMAGES: ImageSourcePropType[] = [
  require('../../../assets/home/step-search.jpg'),
  require('../../../assets/home/step-chat.jpg'),
  require('../../../assets/home/step-pay.jpg'),
  require('../../../assets/home/step-review.jpg'),
];

const CATEGORY_IMAGES_BY_SLUG: Record<string, ImageSourcePropType> = {
  'on-site': require('../../../assets/home/cat-onsite.jpg'),
  'tai-nha': require('../../../assets/home/cat-onsite.jpg'),
  digital: require('../../../assets/home/cat-digital.jpg'),
  online: require('../../../assets/home/cat-digital.jpg'),
  'truc-tuyen': require('../../../assets/home/cat-digital.jpg'),
  'thiet-ke-do-hoa': require('../../../assets/home/cat-design.jpg'),
  'graphics-design': require('../../../assets/home/cat-design.jpg'),
  'lap-trinh-it': require('../../../assets/home/cat-it.jpg'),
  'programming-tech': require('../../../assets/home/cat-it.jpg'),
  'viet-lach-dich-thuat': require('../../../assets/home/cat-writing.jpg'),
  'writing-translation': require('../../../assets/home/cat-writing.jpg'),
  'marketing-quang-cao': require('../../../assets/home/cat-marketing.jpg'),
  'digital-marketing': require('../../../assets/home/cat-marketing.jpg'),
  'sua-chua-bao-tri': require('../../../assets/home/cat-repair.jpg'),
  'home-services': require('../../../assets/home/cat-repair.jpg'),
  've-sinh-don-dep': require('../../../assets/home/cat-cleaning.jpg'),
  cleaning: require('../../../assets/home/cat-cleaning.jpg'),
  'van-chuyen-giao-hang': require('../../../assets/home/cat-delivery.jpg'),
  delivery: require('../../../assets/home/cat-delivery.jpg'),
  'giao-duc-gia-su': require('../../../assets/home/cat-tutoring.jpg'),
  'lessons-tutoring': require('../../../assets/home/cat-tutoring.jpg'),
};

const CATEGORY_IMAGES_BY_NAME: Record<string, ImageSourcePropType> = {
  'ON SITE': require('../../../assets/home/cat-onsite.jpg'),
  DIGITAL: require('../../../assets/home/cat-digital.jpg'),
};

const CATEGORY_ICONS: Record<string, IconName> = {
  'thiet-ke-do-hoa': 'color-palette-outline',
  'graphics-design': 'color-palette-outline',
  'lap-trinh-it': 'code-slash-outline',
  'programming-tech': 'code-slash-outline',
  'viet-lach-dich-thuat': 'create-outline',
  'writing-translation': 'create-outline',
  'marketing-quang-cao': 'megaphone-outline',
  'digital-marketing': 'megaphone-outline',
  'sua-chua-bao-tri': 'construct-outline',
  'home-services': 'construct-outline',
  've-sinh-don-dep': 'sparkles-outline',
  cleaning: 'sparkles-outline',
  'van-chuyen-giao-hang': 'car-outline',
  delivery: 'car-outline',
  'giao-duc-gia-su': 'school-outline',
  'lessons-tutoring': 'school-outline',
  'on-site': 'location-outline',
  'tai-nha': 'location-outline',
  digital: 'grid-outline',
  online: 'grid-outline',
  'truc-tuyen': 'grid-outline',
};

export function homeCategoryImage(cat: { slug?: string | null; name: string }): ImageSourcePropType | undefined {
  return (cat.slug ? CATEGORY_IMAGES_BY_SLUG[cat.slug] : undefined) ?? CATEGORY_IMAGES_BY_NAME[cat.name];
}

export function homeCategoryIcon(cat: { slug?: string | null; name: string }): IconName {
  if (cat.slug && CATEGORY_ICONS[cat.slug]) return CATEGORY_ICONS[cat.slug];
  return cat.name === 'ON SITE' ? 'location-outline' : 'grid-outline';
}

export function homeTint(colors: ThemeColors, index: number): string {
  const tints = [colors.tintSand, colors.tintBlue, colors.tintRose, colors.tintGreen, colors.tintSage];
  return tints[index % tints.length];
}
