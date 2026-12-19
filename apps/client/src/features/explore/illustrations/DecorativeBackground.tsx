import React from "react";

interface DecorativeBackgroundProps {
  variant?: "header" | "sidebar";
}

/**
 * Subtle warm yellow dotted patterns and organic shapes for header/sidebar surfaces.
 * Always pointer-events-none so it never interferes with clicks or scrolling.
 */
export function DecorativeBackground({ variant = "header" }: DecorativeBackgroundProps) {
  if (variant === "sidebar") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#FAC114]/20" />
        <svg
          className="absolute top-2 right-2 w-24 h-16 text-[#F5A623]/45"
          viewBox="0 0 80 60"
          fill="currentColor"
        >
          {[0, 16, 32, 48, 64].map((x) =>
            [8, 24, 40].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />)
          )}
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute -left-10 -top-10 w-44 h-44 rounded-full bg-[#FFE8A3]/55" />
      <div className="hidden md:block absolute right-12 -bottom-14 w-48 h-24 rounded-full bg-[#FAC114]/15" />
      <svg
        className="hidden sm:block absolute left-36 top-2 w-24 h-12 text-[#F5A623]/35"
        viewBox="0 0 96 48"
        fill="currentColor"
      >
        {[6, 22, 38, 54, 70, 86].map((x) =>
          [8, 24, 40].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" />)
        )}
      </svg>
    </div>
  );
}
