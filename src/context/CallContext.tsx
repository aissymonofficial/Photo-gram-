import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { doc, setDoc, onSnapshot, updateDoc, deleteDoc, serverTimestamp, collection, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { CallSession, UserProfile } from '../types';
import { useAuth } from './AuthContext';

interface CallContextType {
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  callDuration: number;
  isMuted: boolean;
  isVideoOff: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startCall: (targetUser: UserProfile, type: 'audio' | 'video') => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => Promise<void>;
  endCall: () => Promise<void>;
  toggleMute: () => void;
  toggleVideo: () => void;
  switchCamera: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isVideoOff, setIsVideoOff] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const timerRef = useRef<any>(null);

  // Clean local media tracks
  const cleanupMedia = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => {
        try { track.stop(); } catch (e) {}
      });
      setLocalStream(null);
    }
    if (remoteStream) {
      remoteStream.getTracks().forEach(track => {
        try { track.stop(); } catch (e) {}
      });
      setRemoteStream(null);
    }
    if (pcRef.current) {
      try { pcRef.current.close(); } catch (e) {}
      pcRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCallDuration(0);
    setIsMuted(false);
    setIsVideoOff(false);
  };

  // Real-time listener for incoming calls for the logged-in user
  useEffect(() => {
    if (!currentUser?.uid) return;

    try {
      const callsRef = collection(db, 'calls');
      const q = query(
        callsRef,
        where('receiverId', '==', currentUser.uid)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const callingDocs = snapshot.docs
          .map(d => ({ ...d.data(), id: d.id } as CallSession))
          .filter(c => c.status === 'calling');

        if (callingDocs.length > 0) {
          setIncomingCall(callingDocs[0]);
        } else {
          setIncomingCall(null);
        }
      }, (err) => {
        console.warn('Call listener note:', err);
      });

      return () => unsubscribe();
    } catch (err) {
      console.warn('Firestore call listener setup note:', err);
    }
  }, [currentUser?.uid]);

  // Real-time listener on the active call document
  useEffect(() => {
    if (!activeCall?.id) return;

    try {
      const callDocRef = doc(db, 'calls', activeCall.id);
      const unsubscribe = onSnapshot(callDocRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data() as CallSession;
          if (data.status === 'rejected' || data.status === 'ended') {
            setActiveCall(null);
            setIncomingCall(null);
            cleanupMedia();
          } else if (data.status === 'connected' && activeCall.status !== 'connected') {
            setActiveCall(prev => prev ? { ...prev, status: 'connected' } : null);
          }
        }
      }, (err) => {
        console.warn('Active call listener note:', err);
      });

      return () => unsubscribe();
    } catch (e) {
      console.warn(e);
    }
  }, [activeCall?.id, activeCall?.status]);

  // Duration timer
  useEffect(() => {
    if (activeCall?.status === 'connected') {
      timerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeCall?.status]);

  const startCall = async (targetUser: UserProfile, type: 'audio' | 'video') => {
    if (!currentUser) return;

    const callId = `call_${Date.now()}_${currentUser.uid}`;
    const newCall: CallSession = {
      id: callId,
      callerId: currentUser.uid,
      callerName: currentUser.displayName || currentUser.username,
      callerPhoto: currentUser.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80',
      callerHasGoldCrown: !!currentUser.hasGoldCrown,
      receiverId: targetUser.uid,
      receiverName: targetUser.displayName || targetUser.username,
      receiverPhoto: targetUser.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80',
      type: type,
      status: 'calling',
      createdAt: serverTimestamp(),
    };

    setActiveCall(newCall);

    try {
      // 1. Write call session to Firestore for real-time signaling
      const callRef = doc(db, 'calls', callId);
      await setDoc(callRef, {
        ...newCall,
        createdAt: serverTimestamp(),
      });

      // 2. Request user media with crystal-clear HD audio and video constraints
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: type === 'video' ? {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 }
          } : false,
        }).catch((err) => {
          console.warn('Microphone/Camera permission prompt note:', err);
          return new MediaStream();
        });

        setLocalStream(stream);

        const pc = new RTCPeerConnection(rtcConfig);
        pcRef.current = pc;

        stream.getTracks().forEach(track => {
          pc.addTrack(track, stream);
        });

        pc.ontrack = (event) => {
          if (event.streams && event.streams[0]) {
            setRemoteStream(event.streams[0]);
          }
        };
      }
    } catch (err) {
      console.warn('Call initiation note:', err);
    }
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    const callData = { ...incomingCall, status: 'connected' as const };
    setActiveCall(callData);
    setIncomingCall(null);

    try {
      // Update Firestore document to notify caller in real-time
      const callDoc = doc(db, 'calls', incomingCall.id);
      await updateDoc(callDoc, { status: 'connected' }).catch(() => {});

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: callData.type === 'video' ? {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 }
          } : false,
        }).catch(() => new MediaStream());

        setLocalStream(stream);
      }
    } catch (e) {
      console.warn('Accept call stream note:', e);
    }
  };

  const rejectCall = async () => {
    if (incomingCall) {
      try {
        const callDoc = doc(db, 'calls', incomingCall.id);
        await updateDoc(callDoc, { status: 'rejected' }).catch(() => {});
      } catch (e) {
        console.warn(e);
      }
    }
    setIncomingCall(null);
  };

  const endCall = async () => {
    if (activeCall) {
      try {
        const callDoc = doc(db, 'calls', activeCall.id);
        await updateDoc(callDoc, { status: 'ended' }).catch(() => {});
        await deleteDoc(callDoc).catch(() => {});
      } catch (e) {
        console.warn(e);
      }
    }
    setActiveCall(null);
    setIncomingCall(null);
    cleanupMedia();
  };

  const toggleMute = () => {
    if (localStream) {
      const audioTracks = localStream.getAudioTracks();
      audioTracks.forEach(track => {
        track.enabled = isMuted;
      });
    }
    setIsMuted(prev => !prev);
  };

  const toggleVideo = () => {
    if (localStream) {
      const videoTracks = localStream.getVideoTracks();
      videoTracks.forEach(track => {
        track.enabled = isVideoOff;
      });
    }
    setIsVideoOff(prev => !prev);
  };

  const switchCamera = async () => {
    if (!localStream || activeCall?.type !== 'video') return;
    const newFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacing);

    try {
      localStream.getVideoTracks().forEach(t => t.stop());
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: newFacing },
        audio: !isMuted,
      });

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (pcRef.current && newVideoTrack) {
        const senders = pcRef.current.getSenders();
        const videoSender = senders.find(s => s.track?.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(newVideoTrack);
        }
      }
      setLocalStream(newStream);
    } catch (e) {
      console.warn('Switch camera error:', e);
    }
  };

  return (
    <CallContext.Provider
      value={{
        activeCall,
        incomingCall,
        callDuration,
        isMuted,
        isVideoOff,
        localStream,
        remoteStream,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMute,
        toggleVideo,
        switchCamera,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

export const useCall = () => {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
};
