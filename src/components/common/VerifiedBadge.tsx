import React from 'react';

interface VerifiedBadgeProps {
  size?: number;
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ size = 14, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 text-sky-500 ${className}`}
      aria-label="Verified Account"
    >
      <path
        d="M9 12L11 14L15 10M12 2L14.7 4.2L18.1 4L18.9 7.4L21.8 9.2L20.8 12.5L22.2 15.6L19.5 17.8L19.1 21.2L15.7 21.6L13.5 24.2L10.5 22.8L7.5 24.2L5.3 21.6L1.9 21.2L1.5 17.8L-1.2 15.6L0.2 12.5L-0.8 9.2L2.1 7.4L2.9 4L6.3 4.2L9 2Z"
        fill="#0095F6"
      />
      <path
        d="M10.2 15.8L6.8 12.4L8.2 11L10.2 13L15.8 7.4L17.2 8.8L10.2 15.8Z"
        fill="white"
      />
    </svg>
  );
};
