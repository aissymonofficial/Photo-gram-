import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { UserProfile } from '../../types';

interface OwnerBadgeProps {
  user?: UserProfile | { role?: string; isMandatoryFollow?: boolean } | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  showIcon?: boolean;
}

export const OwnerBadge: React.FC<OwnerBadgeProps> = ({
  user,
  size = 'sm',
  className = '',
  showIcon = true,
}) => {
  // If user prop is passed, only show if account has admin or mandatory authority
  if (user) {
    const role = (user.role || '').toLowerCase().trim();
    const isAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role) || Boolean(user.isMandatoryFollow);
    if (!isAdmin) return null;
  }

  // Size scale
  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[8px] tracking-wider gap-0.5',
    sm: 'px-2 py-0.5 text-[9px] tracking-widest gap-1',
    md: 'px-2.5 py-1 text-[10px] tracking-widest gap-1.5',
    lg: 'px-3 py-1.5 text-[11px] tracking-widest gap-1.5',
  };

  const iconSizes = {
    xs: 8,
    sm: 9,
    md: 11,
    lg: 13,
  };

  return (
    <div
      id="platform-owner-badge"
      title="Social City Official Platform Owner 👑"
      className={`inline-flex items-center select-none relative group cursor-default shrink-0 ${className}`}
    >
      {/* Outer Radiant Gold Luminous Glow Aura */}
      <div className="relative rounded-full p-[1.5px] bg-gradient-to-r from-amber-400 via-yellow-200 via-amber-300 via-yellow-400 to-amber-500 animate-owner-shimmer shadow-[0_0_12px_rgba(251,191,36,0.8),0_0_22px_rgba(245,158,11,0.5)]">
        {/* Radiant Glistening 24K Gold Badge Body with Gloss Light Sweep */}
        <div
          className={`relative rounded-full overflow-hidden bg-gradient-to-r from-amber-500 via-yellow-300 via-amber-200 to-amber-400 flex items-center font-black uppercase text-amber-950 shadow-inner border border-yellow-100/90 ${sizeClasses[size]}`}
        >
          {/* Animated 24K Specular Gold Light Sweep ("চকচক/ঝলমল") */}
          <div className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden rounded-full">
            <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/85 to-transparent animate-gold-sweep" />
          </div>

          {showIcon && (
            <Crown
              size={iconSizes[size]}
              className="text-amber-950 fill-amber-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] shrink-0"
            />
          )}

          {/* High-Contrast Embossed Crystal-Clear OWNER Text */}
          <span className="relative z-10 text-amber-950 drop-shadow-[0_1px_0px_rgba(255,255,255,0.7)] font-black tracking-wider">
            OWNER
          </span>

          <Sparkles
            size={iconSizes[size] - 1}
            className="text-amber-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] shrink-0 opacity-95 animate-pulse"
          />
        </div>
      </div>
    </div>
  );
};
