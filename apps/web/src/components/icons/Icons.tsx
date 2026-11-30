import type { CardType } from '@acg/engine';
import type { SVGProps } from 'react';

/** Stroke-based 24×24 glyphs. They inherit `currentColor`, so CSS decides their colour. */
type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const CoinIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5.5" />
    <path d="M12 9.5 14.5 12 12 14.5 9.5 12z" />
  </Svg>
);

export const BoltIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z" />
  </Svg>
);

export const CrownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 17.5 2.5 7l5 4 4.5-6.5 4.5 6.5 5-4-1 10.5z" />
    <path d="M4 20.5h16" />
  </Svg>
);

export const SwordIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 4.5 9 15" />
    <path d="M19.5 4.5v4l-9.5 9.5" />
    <path d="M19.5 4.5h-4L6 14" />
    <path d="m7 12.5 4.5 4.5" />
    <path d="m4 20 3.5-3.5" />
  </Svg>
);

export const ShieldIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2.8 19.5 5.5v6.2c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V5.5z" />
  </Svg>
);

export const BannerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 21V3" />
    <path d="M6 4h12l-3 4.5 3 4.5H6" />
  </Svg>
);

export const HeartIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  </Svg>
);

const TYPE_ICONS: Record<CardType, (p: IconProps) => React.JSX.Element> = {
  currency: CoinIcon,
  action: BoltIcon,
  leader: CrownIcon,
  creature: SwordIcon,
  support: BannerIcon,
};

export function TypeIcon({ type, ...props }: IconProps & { type: CardType }) {
  const Icon = TYPE_ICONS[type];
  return <Icon {...props} />;
}
