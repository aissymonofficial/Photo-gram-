import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  PhoneOff, 
  Mic, 
  MicOff, 
  Video as VideoIcon, 
  VideoOff, 
  RefreshCw, 
  Volume2, 
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { useCall } from '../../context/CallContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';

export const ActiveCallModal: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    activeCall,
    callDuration,
    isMuted,
    isVideoOff,
    localStream,
    remoteStream,
    callError,
    clearCallError,
    endCall,
    toggleMute,
    toggleVideo,
    switchCamera,
  } = useCall();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  if (!activeCall) return null;

  const isVideo = activeCall.type === 'video';
  const isConnected = activeCall.status === 'connected';
  const isCaller = currentUser?.uid === activeCall.callerId;
  const peerName = isCaller ? activeCall.receiverName : activeCall.callerName;
  const peerPhoto = isCaller ? activeCall.receiverPhoto : activeCall.callerPhoto;
  const hasRemoteVideo = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

  // Format call duration MM:SS
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-black flex items-center justify-center select-none overflow-hidden max-w-2xl mx-auto">
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div className="w-full h-[100dvh] relative flex flex-col justify-between p-6 text-white overflow-hidden">
          
          {/* Video Background Layer if Video Call */}
          {isVideo && (
            <div className="absolute inset-0 z-0 bg-neutral-950">
              {hasRemoteVideo ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center space-y-4 bg-gradient-to-b from-neutral-900 via-neutral-950 to-black">
                  <Avatar
                    src={peerPhoto}
                    alt={peerName}
                    size="2xl"
                    hasGoldCrown={!isCaller && activeCall.callerHasGoldCrown}
                  />
                  <span className="text-sm font-semibold text-neutral-300">
                    {isConnected ? 'Camera Feed Active' : 'Connecting video stream...'}
                  </span>
                </div>
              )}

              {/* Local Stream Picture-in-Picture */}
              <div className="absolute top-14 right-4 w-28 h-40 bg-neutral-900 rounded-2xl overflow-hidden border-2 border-white/30 shadow-2xl z-20">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${isVideoOff ? 'hidden' : ''}`}
                />
                {isVideoOff && (
                  <div className="w-full h-full flex items-center justify-center bg-neutral-800 text-neutral-400">
                    <VideoOff size={20} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top Status & End-to-End Encryption Notice */}
          <div className="relative z-20 flex flex-col items-center space-y-1 pt-4 text-center">
            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md text-[11px] text-emerald-400 font-medium border border-emerald-500/20">
              <ShieldCheck size={13} />
              <span>Ephemeral Real-Time Call (No storage/recording)</span>
            </div>

            <h2 className="text-xl font-bold tracking-tight pt-2 drop-shadow-md">
              {peerName}
            </h2>

            <p className="text-xs font-semibold text-white/80 drop-shadow-sm">
              {isConnected
                ? formatDuration(callDuration)
                : `${isVideo ? 'Video' : 'Audio'} calling...`}
            </p>
          </div>

          {/* Audio Avatar Visualizer Center (Audio Call Only) */}
          {!isVideo && (
            <div className="relative z-20 flex-1 flex flex-col items-center justify-center space-y-6">
              <div className="relative">
                {/* Audio pulse ring */}
                {isConnected && (
                  <div className="absolute -inset-4 rounded-full bg-amber-400/20 animate-ping -z-10" />
                )}
                <Avatar
                  src={peerPhoto}
                  alt={peerName}
                  size="2xl"
                  hasGoldCrown={!isCaller && activeCall.callerHasGoldCrown}
                />
              </div>

              {isConnected && (
                <div className="flex items-center space-x-1">
                  {[40, 70, 90, 50, 80, 100, 60, 85, 45, 95].map((h, i) => (
                    <div
                      key={i}
                      className="w-1 bg-amber-400 rounded-full animate-pulse"
                      style={{
                        height: `${h * 0.3}px`,
                        animationDelay: `${i * 0.1}s`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Bottom Floating Control Buttons */}
          <div className="relative z-20 flex flex-col items-center space-y-4 pb-6">
            {callError && (
              <div
                onClick={clearCallError}
                className="px-4 py-2 rounded-2xl bg-rose-600/90 text-white text-xs font-semibold text-center max-w-xs shadow-lg cursor-pointer"
              >
                {callError}
              </div>
            )}
            <div className="flex items-center justify-center space-x-5">
              {/* Mute Toggle */}
              <button
                onClick={toggleMute}
                className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-90 ${
                  isMuted ? 'bg-white text-black' : 'bg-white/20 backdrop-blur-md text-white hover:bg-white/30'
                }`}
              >
                {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>

              {/* Video Toggle (for video calls) */}
              {isVideo && (
                <button
                  onClick={toggleVideo}
                  className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-90 ${
                    isVideoOff ? 'bg-white text-black' : 'bg-white/20 backdrop-blur-md text-white hover:bg-white/30'
                  }`}
                >
                  {isVideoOff ? <VideoOff size={24} /> : <VideoIcon size={24} />}
                </button>
              )}

              {/* Camera Flip (for video calls) */}
              {isVideo && (
                <button
                  onClick={switchCamera}
                  className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md text-white hover:bg-white/30 flex items-center justify-center shadow-lg active:scale-90 transition-all"
                >
                  <RefreshCw size={22} />
                </button>
              )}

              {/* End Call (Red button) */}
              <button
                onClick={endCall}
                className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-2xl shadow-rose-600/50 active:scale-90 transition-all"
              >
                <PhoneOff size={28} />
              </button>
            </div>
          </div>

        </div>
      </div>
    </AnimatePresence>
  );
};
