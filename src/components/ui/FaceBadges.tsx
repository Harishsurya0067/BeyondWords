"use client";

import React from "react";

export function HappyFaceIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" fill="rgba(255,255,255,0.22)" />
      <path d="M8.4 10.1a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8ZM15.6 10.1a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" fill="currentColor" />
      <path d="M8.2 13.7c1.05 1.95 2.4 2.75 3.8 2.75s2.75-.8 3.8-2.75" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SadFaceIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" fill="rgba(184,29,96,0.08)" />
      <path d="M8.5 10.2a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7ZM15.5 10.2a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7Z" fill="currentColor" />
      <path d="M8.5 16.3c1.0-1.65 2.25-2.3 3.5-2.3s2.5.65 3.5 2.3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function HappyReactionCat({ active = false }: { active?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      aria-hidden="true"
      className={[
        "w-12 h-11 transition-transform duration-300 ease-out",
        active ? "-translate-y-1.5 scale-110" : "translate-y-0 scale-100",
      ].join(" ")}
    >
      <path d="M13 24 L10 7 L25 16 Z" fill="#FFF7FA" stroke="#FF5D9E" strokeWidth="2" strokeLinejoin="round" />
      <path d="M51 24 L54 7 L39 16 Z" fill="#FFF7FA" stroke="#FF5D9E" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14.5 21 L13 11.5 L22 17 Z" fill="#FFB3D1" />
      <path d="M49.5 21 L51 11.5 L42 17 Z" fill="#FFB3D1" />
      <ellipse cx="32" cy="33" rx="22" ry="18" fill="#FFF7FA" stroke="#FF5D9E" strokeWidth="2" />
      <path d="M19 31 Q22.5 26 26 31" stroke="#241720" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M38 31 Q41.5 26 45 31" stroke="#241720" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="17.5" cy="35.5" rx="3.8" ry="2.2" fill="#FF8AB8" opacity="0.65" />
      <ellipse cx="46.5" cy="35.5" rx="3.8" ry="2.2" fill="#FF8AB8" opacity="0.65" />
      <polygon points="30,34 34,34 32,36.5" fill="#FF4F97" />
      <path d="M27.5 38.5 Q30 41.5 32 37.8 Q34 41.5 36.5 38.5" stroke="#241720" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 32 L15 33.5 M8 37 L15 36.5" stroke="#D998B4" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M56 32 L49 33.5 M56 37 L49 36.5" stroke="#D998B4" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function SadReactionCat({ active = false }: { active?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      aria-hidden="true"
      className={[
        "w-12 h-11 transition-transform duration-300 ease-out",
        active ? "translate-y-0.5 -rotate-6 scale-95" : "translate-y-0 rotate-0 scale-100",
      ].join(" ")}
    >
      <path d="M13 25 L7 13 L24 17 Z" fill="#FFF4F8" stroke="#C95986" strokeWidth="2" strokeLinejoin="round" />
      <path d="M51 25 L57 13 L40 17 Z" fill="#FFF4F8" stroke="#C95986" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 22.5 L10 15.5 L21 18 Z" fill="#FFC8DE" />
      <path d="M50 22.5 L54 15.5 L43 18 Z" fill="#FFC8DE" />
      <ellipse cx="32" cy="33" rx="22" ry="18" fill="#FFF4F8" stroke="#C95986" strokeWidth="2" />
      <path d="M18 26.5 L25.5 24.5" stroke="#8C2A54" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M46 26.5 L38.5 24.5" stroke="#8C2A54" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="22.5" cy="31.5" r="3.4" fill="#241720" />
      <circle cx="41.5" cy="31.5" r="3.4" fill="#241720" />
      <circle cx="21.5" cy="30.2" r="1.3" fill="#FFFFFF" />
      <circle cx="40.5" cy="30.2" r="1.3" fill="#FFFFFF" />
      <ellipse cx="19.8" cy="35.6" rx="1.6" ry="2.1" fill="#8FD6FF" />
      <ellipse cx="44.2" cy="35.6" rx="1.6" ry="2.1" fill="#8FD6FF" />
      <polygon points="30,35.5 34,35.5 32,37.8" fill="#C95986" />
      <path d="M28.5 41.2 Q32 38.2 35.5 41.2" stroke="#5A253C" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M8 33 L15 34 M8 38 L15 37" stroke="#D9A3B8" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M56 33 L49 34 M56 38 L49 37" stroke="#D9A3B8" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
