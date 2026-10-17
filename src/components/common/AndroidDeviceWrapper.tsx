import React, { useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface AndroidDeviceWrapperProps {
  children: React.ReactNode;
}

export const AndroidDeviceWrapper: React.FC<AndroidDeviceWrapperProps> = ({ children }) => {
  const { theme } = useTheme();
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
    }
    return false;
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  React.useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    const check = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsStandalone(e.matches || (window.navigator as any).standalone === true);
    };
    check(mq);
    if (mq.addEventListener) {
      mq.addEventListener('change', check);
      return () => mq.removeEventListener('change', check);
    }
  }, []);

  const shouldBeFullscreen = isFullscreen || isStandalone;

  return (
    <div className="min-h-[100dvh] w-full bg-neutral-100 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex items-center justify-center p-0 md:py-2 md:px-0 transition-colors font-sans antialiased select-none">
      
      {/* Mobile App Viewport Container (Seamlessly blended, zero top gap) */}
      <div
        className={`w-full transition-all duration-300 relative flex flex-col bg-white dark:bg-black ${
          shouldBeFullscreen
            ? 'max-w-none h-[100dvh] rounded-none shadow-none border-0'
            : 'max-w-[430px] h-[100dvh] md:h-[920px] md:max-h-[98vh] md:rounded-[32px] md:shadow-2xl md:border md:border-neutral-200/80 md:dark:border-neutral-800/80 overflow-hidden'
        }`}
      >
        {/* Main App Screen Container */}
        <div className="flex-1 w-full h-full overflow-hidden flex flex-col relative bg-white dark:bg-black text-neutral-900 dark:text-neutral-100">
          {children}
        </div>

        {/* Desktop Fullscreen / Viewport Toggle Button */}
        <div className="hidden md:block absolute bottom-6 -right-16 z-50">
          <button
            onClick={() => setIsFullscreen(prev => !prev)}
            title={isFullscreen ? 'Exit Full Screen' : 'Toggle Full Screen Phone Mode'}
            className="p-3 rounded-full bg-neutral-800 text-white shadow-xl hover:bg-neutral-700 transition-all border border-neutral-700 flex items-center justify-center"
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
};
