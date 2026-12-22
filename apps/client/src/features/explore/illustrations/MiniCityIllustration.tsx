import React from "react";

interface MiniCityIllustrationProps {
  className?: string;
}

/**
 * Miniature 3D isometric neighbourhood scene for empty states and discovery highlights.
 */
export function MiniCityIllustration({ className = "w-48 h-32" }: MiniCityIllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Warm cream base & road */}
      <ellipse cx="110" cy="126" rx="92" ry="18" fill="#FFE8A3" opacity="0.7" />
      <path d="M34 118L110 86L186 118L110 140L34 118Z" fill="#E6D5B8" stroke="#D4C3A1" strokeWidth="1.2" />
      <path d="M56 117L110 95L164 117" stroke="#FFFFFF" strokeWidth="2.2" strokeDasharray="5 4" />

      {/* Left pastel building */}
      <path d="M40 62L68 50V96L40 105V62Z" fill="#FFE8A3" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M68 50L94 60V104L68 96V50Z" fill="#FFFFFF" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M38 60L68 46L96 58L66 70L38 60Z" fill="#FAC114" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="74" y="68" width="7" height="7" rx="1" fill="#BAE6FD" stroke="#202B42" strokeWidth="1" />
      <rect x="83" y="71" width="7" height="7" rx="1" fill="#BAE6FD" stroke="#202B42" strokeWidth="1" />

      {/* Center taller building / Healthcare */}
      <path d="M96 42L122 30V88L96 96V42Z" fill="#FFF3D6" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M122 30L148 40V95L122 88V30Z" fill="#FFFFFF" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M94 40L122 26L150 38L122 50L94 40Z" fill="#202B42" stroke="#202B42" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="128" y="48" width="12" height="12" rx="3" fill="#FFE4E6" stroke="#E11D48" strokeWidth="1" />
      <path d="M134 51V57M131 54H137" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" />

      {/* Right green park & trees */}
      <circle cx="164" cy="94" r="11" fill="#269B58" stroke="#202B42" strokeWidth="1.4" />
      <rect x="162.5" y="104" width="3" height="8" fill="#92400E" />
      <circle cx="179" cy="101" r="7.5" fill="#34D399" stroke="#202B42" strokeWidth="1.2" />

      {/* Decorative clouds */}
      <rect x="24" y="20" width="30" height="11" rx="5.5" fill="#FFFFFF" stroke="#EEE4D1" strokeWidth="1.2" />
      <rect x="162" y="18" width="34" height="11" rx="5.5" fill="#FFFFFF" stroke="#EEE4D1" strokeWidth="1.2" />

      {/* Floating location pin */}
      <path
        d="M112 7C105.373 7 100 12.373 100 19C100 28 112 39 112 39C112 39 124 28 124 19C124 12.373 118.627 7 112 7Z"
        fill="#FAC114"
        stroke="#202B42"
        strokeWidth="1.8"
      />
      <circle cx="112" cy="19" r="4" fill="#202B42" />
    </svg>
  );
}
