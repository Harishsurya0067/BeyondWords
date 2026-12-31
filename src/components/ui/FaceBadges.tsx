"use client";

import React from "react";

export function HappyFaceIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" fill="rgba(255,255,255,0.22)" />
      <path d="M8.4 10.1a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8ZM15.6 10.1a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" fill="currentColor" />
      <path
        d="M8.2 13.7c1.05 1.95 2.4 2.75 3.8 2.75s2.75-.8 3.8-2.75"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SadFaceIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" fill="rgba(184,29,96,0.08)" />
      <path d="M8.5 10.2a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7ZM15.5 10.2a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7Z" fill="currentColor" />
      <path
        d="M8.5 16.3c1.0-1.65 2.25-2.3 3.5-2.3s2.5.65 3.5 2.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
