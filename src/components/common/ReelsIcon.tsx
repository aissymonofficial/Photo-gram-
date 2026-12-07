import React from 'react';

interface ReelsIconProps {
  active?: boolean;
  size?: number;
  className?: string;
}

/**
 * Instagram-style Reels icon:
 * Rounded clapperboard frame with angled top stripes and centered play triangle.
 * Outline when inactive; solid filled rounded clapperboard with crisp cutout lines when active.
 */
export const ReelsIcon: React.FC<ReelsIconProps> = ({
  active = false,
  size = 21,
  className = '',
}) => {
  if (active) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M7.5 2.5C4.73858 2.5 2.5 4.73858 2.5 7.5V16.5C2.5 19.2614 4.73858 21.5 7.5 21.5H16.5C19.2614 21.5 21.5 19.2614 21.5 16.5V7.5C21.5 4.73858 19.2614 2.5 16.5 2.5H7.5ZM9.65 2.5L11.55 7.2H8.15L6.25 2.65C6.65 2.55 7.07 2.5 7.5 2.5H9.65ZM15.15 2.5L17.05 7.2H13.35L11.45 2.5H15.15ZM20.9 7.2H18.85L16.95 2.53C18.88 2.75 20.47 4.19 20.9 6.08C20.97 6.44 20.96 6.82 20.9 7.2ZM10.1 10.75C9.65 10.48 9.08 10.81 9.08 11.33V16.67C9.08 17.19 9.65 17.52 10.1 17.25L14.85 14.58C15.32 14.32 15.32 13.68 14.85 13.42L10.1 10.75Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.75"
        y="2.75"
        width="18.5"
        height="18.5"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <path
        d="M2.75 8.1H21.25"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path
        d="M8.6 2.9L10.9 8.1"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path
        d="M14.4 2.9L16.7 8.1"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      <path
        d="M10.15 11.65C9.8 11.45 9.35 11.7 9.35 12.11V16.89C9.35 17.3 9.8 17.55 10.15 17.35L14.45 14.96C14.82 14.75 14.82 14.25 14.45 14.04L10.15 11.65Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
    </svg>
  );
};
