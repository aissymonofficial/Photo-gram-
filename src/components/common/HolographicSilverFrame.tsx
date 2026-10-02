import React from 'react';
import { HolographicFrame, HolographicFrameProps } from './HolographicFrame';
import { HologramRingStyle } from '../../types';

export interface HolographicSilverFrameProps extends Omit<HolographicFrameProps, 'style'> {
  style?: HologramRingStyle;
}

export const HolographicSilverFrame: React.FC<HolographicSilverFrameProps> = ({
  size = 'md',
  style = 'silver_celestial',
  children,
  className = '',
  hasGlow = true,
}) => {
  return (
    <HolographicFrame
      size={size}
      style={style}
      className={className}
      hasGlow={hasGlow}
    >
      {children}
    </HolographicFrame>
  );
};
