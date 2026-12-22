import React from "react";

export type ShopIllustrationVariant =
  | "general"
  | "grocery"
  | "cafe"
  | "medical"
  | "fashion"
  | "electronics"
  | "services";

interface LocalShopIllustrationProps {
  variant?: ShopIllustrationVariant;
  className?: string;
}

const VARIANT_PALETTES: Record<
  ShopIllustrationVariant,
  { awningA: string; awningB: string; wall: string; sideWall: string; badge: string }
> = {
  general: { awningA: "#FAC114", awningB: "#F5A623", wall: "#FFFFFF", sideWall: "#FFE8A3", badge: "#F5A623" },
  grocery: { awningA: "#269B58", awningB: "#FAC114", wall: "#FFFFFF", sideWall: "#DCFCE7", badge: "#269B58" },
  cafe: { awningA: "#F5A623", awningB: "#FAC114", wall: "#FFFFFF", sideWall: "#FEF3C7", badge: "#F5A623" },
  medical: { awningA: "#E11D48", awningB: "#FFFFFF", wall: "#FFFFFF", sideWall: "#FFE4E6", badge: "#E11D48" },
  fashion: { awningA: "#EC4899", awningB: "#FAC114", wall: "#FFFFFF", sideWall: "#FCE7F3", badge: "#EC4899" },
  electronics: { awningA: "#2563EB", awningB: "#FAC114", wall: "#FFFFFF", sideWall: "#DBEAFE", badge: "#2563EB" },
  services: { awningA: "#7C3AED", awningB: "#FAC114", wall: "#FFFFFF", sideWall: "#EDE9FE", badge: "#7C3AED" },
};

/**
 * Crisp 3D isometric miniature storefront SVG with high-contrast walls, awnings, and pins.
 */
export function LocalShopIllustration({
  variant = "general",
  className = "w-24 h-20",
}: LocalShopIllustrationProps) {
  const pal = VARIANT_PALETTES[variant];

  if (variant === "general") {
    return (
      <img
        src="/assets/illustrations/ethye-mini-shop.png"
        alt="Miniature 3D isometric neighbourhood shop"
        loading="lazy"
        decoding="async"
        className={`${className} object-contain select-none`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 120 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ground shadow & warm base */}
      <ellipse cx="60" cy="84" rx="46" ry="8" fill="#E6D5B8" />
      {/* Warm yellow backdrop glow */}
      <circle cx="86" cy="28" r="20" fill="#FFE8A3" opacity="0.75" />

      {/* Left isometric side wall */}
      <path d="M22 44L56 30V74L22 82V44Z" fill={pal.sideWall} stroke="#202B42" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Front storefront wall */}
      <path d="M56 30L96 42V80L56 74V30Z" fill={pal.wall} stroke="#202B42" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Roof */}
      <path d="M19 42L56 25L99 39L60 54L19 42Z" fill="#FAC114" stroke="#202B42" strokeWidth="1.6" strokeLinejoin="round" />

      {/* Striped Awning */}
      <path d="M54 44L98 56L94 64L51 52L54 44Z" fill={pal.awningA} stroke="#202B42" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M62 46.2L70 48.5L67 56L59 53.7L62 46.2Z" fill={pal.awningB} />
      <path d="M78 50.8L86 53.1L83 60.6L75 58.3L78 50.8Z" fill={pal.awningB} />

      {/* Storefront Window & Door */}
      <rect x="61" y="57" width="14" height="14" rx="2" fill="#BAE6FD" stroke="#202B42" strokeWidth="1.5" />
      <path d="M64 62L70 59.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="80" y="59" width="10" height="19" rx="1.5" fill="#202B42" />
      <circle cx="88" cy="68.5" r="1.2" fill="#FAC114" />

      {/* Side window */}
      <rect x="30" y="52" width="14" height="12" rx="2" fill="#E0F2FE" stroke="#202B42" strokeWidth="1.4" />

      {/* Little potted tree */}
      <rect x="15" y="70" width="8" height="8" rx="1.5" fill="#F5A623" stroke="#202B42" strokeWidth="1.2" />
      <circle cx="19" cy="62" r="7" fill="#269B58" stroke="#202B42" strokeWidth="1.3" />
      <circle cx="23" cy="64" r="4.5" fill="#34D399" />

      {/* Floating Location Pin */}
      <path
        d="M88 9C82.477 9 78 13.477 78 19C78 26.5 88 36 88 36C88 36 98 26.5 98 19C98 13.477 93.523 9 88 9Z"
        fill={pal.badge}
        stroke="#202B42"
        strokeWidth="1.6"
      />
      <circle cx="88" cy="19" r="3.5" fill="#FFFFFF" />
    </svg>
  );
}
