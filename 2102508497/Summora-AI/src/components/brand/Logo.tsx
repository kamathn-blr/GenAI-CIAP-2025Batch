'use client';

import * as React from 'react';
import Link from 'next/link';

interface LogoProps {
  variant?: 'full' | 'icon' | 'wordmark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  href?: string;
  className?: string;
  animated?: boolean;
}

export function LogoIcon({
  size = 36,
  animated = false,
  className = '',
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const id = React.useId();
  const gradId = `logo-grad-${id}`;
  const starGrad = `star-grad-${id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 transition-transform duration-300 ${animated ? 'hover:scale-105' : ''} ${className}`}
      aria-label="Summora AI Logo"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333ea" />
          <stop offset="45%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>

        <linearGradient id={starGrad} x1="24" y1="6" x2="36" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {/* Rounded squircle backdrop container */}
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${gradId})`} />

      {/* Glass reflection */}
      <path
        d="M2 15C2 7.8203 7.8203 2 15 2H33C40.1797 2 46 7.8203 46 15V22C34 20 14 21 2 26V15Z"
        fill="white"
        fillOpacity="0.14"
      />

      {/* Open Knowledge Book / Document */}
      <path
        d="M13 18C16.8 17 21 17.8 23 19.5V34C21 32.5 16.8 31.8 13 32.8C12.4 32.9 12 33.4 12 34V18.8C12 18.3 12.5 17.9 13 18Z"
        fill="white"
        fillOpacity="0.95"
      />
      <path
        d="M35 18C31.2 17 27 17.8 25 19.5V34C27 32.5 31.2 31.8 35 32.8C35.6 32.9 36 33.4 36 34V18.8C36 18.3 35.5 17.9 35 18Z"
        fill="white"
        fillOpacity="0.82"
      />
      <line
        x1="24"
        y1="19.5"
        x2="24"
        y2="34"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.6"
      />

      {/* Sparkle star */}
      <path
        d="M31 8C31 11.2 33.8 14 37 14C33.8 14 31 16.8 31 20C31 16.8 28.2 14 25 14C28.2 14 31 11.2 31 8Z"
        fill={`url(#${starGrad})`}
      />
      <circle cx="21" cy="11" r="1.25" fill="#fef08a" />
    </svg>
  );
}

export function Logo({
  variant = 'full',
  size = 'md',
  href,
  className = '',
  animated = true,
}: LogoProps) {
  const pixelSize = {
    sm: 32,
    md: 36,
    lg: 42,
    xl: 48,
  }[size];

  const textSize = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
    xl: 'text-3xl',
  }[size];

  const content = (
    <div className={`inline-flex items-center gap-2.5 select-none min-w-0 ${className}`}>
      {variant !== 'wordmark' && <LogoIcon size={pixelSize} animated={animated} />}
      {variant !== 'icon' && (
        <div className="flex flex-col min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className={`font-black tracking-tight ${textSize} text-foreground`}>
              Summora
            </span>
            <span className={`font-black tracking-wider ${textSize} bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-400 bg-clip-text text-transparent`}>
              AI
            </span>
          </div>
          <span className="text-[9px] sm:text-[10px] font-bold text-muted-foreground tracking-widest uppercase truncate">
            AI TEXT SUMMARIZER
          </span>
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        prefetch={true}
        className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-xl"
      >
        {content}
      </Link>
    );
  }

  return content;
}
