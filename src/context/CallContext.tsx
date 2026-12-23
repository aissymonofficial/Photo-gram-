import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  doc,
  setDoc,
  addDoc,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { CallSession, UserProfile } from '../types';
import { getDefaultAvatar } from '../utils/defaultAvatars';
import {
  requestCallMediaStream,
  requestCameraPreviewStream,
  stopMediaStream,
} from '../utils/mediaPermissions';
import { useAuth } from './AuthContext';

interface CallContextType {
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  callDuration: number;
  isMuted: boolean;
  isVideoOff: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callError: string | null;
  clearCallError: () => void;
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
  const [callError, setCallError] = useState<string | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const clearCallError = () => setCallError(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const candidateUnsubsRef = useRef<Array<() => void>>([]);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteAnswerAppliedRef = useRef<boolean>(false);
  const callSessionSeqRef = useRef<number>(0);

  const clearCandidateListeners = () => {
    candidateUnsubsRef.current.forEach((unsub) => {
      try {
        unsub();
      } catch {}
    });
    candidateUnsubsRef.current = [];
    pendingIceCandidatesRef.current = [];
    remoteAnswerAppliedRef.current = false;
  };

  const flushPendingIceCandidates = async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];
    for (const candidateInit of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch {}
    }
  };

  const cleanupMedia = () => {
    callSessionSeqRef.current += 1;
    clearCandidateListeners();
    if (localStreamRef.current) {
      stopMediaStream(localStreamRef.current);
      localStreamRef.current = null;
      setLocalStream(null);
    }
    if (remoteStreamRef.current) {
      stopMediaStream(remoteStreamRef.current);
      remoteStreamRef.current = null;
      setRemoteStream(null);
    }
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.close();
      } catch {}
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
    if (!currentUser?.uid) {
      setIncomingCall(null);
      return;
    }

    try {
      const callsRef = collection(db, 'calls');
      const q = query(callsRef, where('receiverId', '==', currentUser.uid));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const callingDocs = snapshot.docs
            .map((d) => ({ ...d.data(), id: d.id } as CallSession))
            .filter((c) => c.status === 'calling');

          if (callingDocs.length > 0) {
            setIncomingCall(callingDocs[0]);
          } else {
            setIncomingCall(null);
          }
        },
        (err) => {
          console.warn('Call listener note:', err);
        }
      );

      return () => unsubscribe();
    } catch (err) {
      console.warn('Firestore call listener setup note:', err);
    }
  }, [currentUser?.uid]);

  // Real-time listener on the active call document (status + caller receiving SDP answer)
  useEffect(() => {
    if (!activeCall?.id) return;

    try {
      const callDocRef = doc(db, 'calls', activeCall.id);
      const unsubscribe = onSnapshot(
        callDocRef,
        async (snap) => {
          if (!snap.exists()) {
            setActiveCall(null);
            setIncomingCall(null);
            cleanupMedia();
            return;
          }
          const data = snap.data() as CallSession;
          if (data.status === 'rejected' || data.status === 'ended') {
            setActiveCall(null);
            setIncomingCall(null);
            cleanupMedia();
            return;
          }

          if (data.status === 'connected') {
            setActiveCall((prev) => (prev && prev.status !== 'connected' ? { ...prev, status: 'connected' } : prev));
          }

          const pc = pcRef.current;
          if (
            pc &&
            currentUser?.uid === data.callerId &&
            data.answer &&
            !remoteAnswerAppliedRef.current &&
            !pc.currentRemoteDescription
          ) {
            try {
              remoteAnswerAppliedRef.current = true;
              await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
              await flushPendingIceCandidates(pc);
            } catch (err) {
              remoteAnswerAppliedRef.current = false;
              console.warn('Set remote answer error:', err);
            }
          }
        },
        (err) => {
          console.warn('Active call listener note:', err);
        }
      );

      return () => unsubscribe();
    } catch (e) {
      console.warn(e);
    }
  }, [activeCall?.id, currentUser?.uid]);

  // Duration timer
  useEffect(() => {
    if (activeCall?.status === 'connected') {
      timerRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeCall?.status]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, []);

  const createPeerConnection = (callId: string, localCandidatesCollection: 'callerCandidates' | 'receiverCandidates', remoteCandidatesCollection: 'callerCandidates' | 'receiverCandidates', stream: MediaStream) => {
    const pc = new RTCPeerConnection(rtcConfig);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    const inboundStream = new MediaStream();
    remoteStreamRef.current = inboundStream;
    setRemoteStream(inboundStream);

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((t) => {
          if (!inboundStream.getTracks().some((existing) => existing.id === t.id)) {
            inboundStream.addTrack(t);
          }
        });
      } else if (event.track) {
        if (!inboundStream.getTracks().some((existing) => existing.id === event.track.id)) {
          inboundStream.addTrack(event.track);
        }
      }
      setRemoteStream(new MediaStream(inboundStream.getTracks()));
    };

    const localCandidatesRef = collection(db, 'calls', callId, localCandidatesCollection);
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        addDoc(localCandidatesRef, event.candidate.toJSON()).catch(() => {});
      }
    };

    const remoteCandidatesRef = collection(db, 'calls', callId, remoteCandidatesCollection);
    const unsubRemoteCandidates = onSnapshot(
      remoteCandidatesRef,
      (snapshot) => {
        snapshot.docChanges().forEach(async (change) => {
          if (change.type === 'added') {
            const candidateData = change.doc.data() as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidateData));
              } catch {}
            } else {
              pendingIceCandidatesRef.current.push(candidateData);
            }
          }
        });
      },
      () => {}
    );
    candidateUnsubsRef.current.push(unsubRemoteCandidates);

    return pc;
  };

  const acquireUserMedia = async (type: 'audio' | 'video'): Promise<MediaStream> => {
    const res = await requestCallMediaStream(type, facingMode);
    if (!res.stream) {
      throw new Error(
        res.error ||
          (type === 'audio'
            ? 'কল করতে মাইক্রোফোনের অনুমতি (Allow) দিন।'
            : 'ভিডিও কল করতে ক্যামেরা ও মাইক্রোফোনের অনুমতি (Allow) দিন।')
      );
    }
    return res.stream;
  };

  const startCall = async (targetUser: UserProfile, type: 'audio' | 'video') => {
    if (!currentUser?.uid) return;
    cleanupMedia();
    setCallError(null);

    const callId = `call_${Date.now()}_${currentUser.uid}`;
    const callRef = doc(db, 'calls', callId);
    const baseCall: CallSession = {
      id: callId,
      callerId: currentUser.uid,
      callerName: currentUser.displayName || currentUser.username,
      callerPhoto: currentUser.photoURL || getDefaultAvatar(currentUser.uid),
      callerHasGoldCrown: !!currentUser.hasGoldCrown,
      receiverId: targetUser.uid,
      receiverName: targetUser.displayName || targetUser.username,
      receiverPhoto: targetUser.photoURL || getDefaultAvatar(targetUser.uid),
      type,
      status: 'calling',
      createdAt: serverTimestamp(),
    };

    setActiveCall(baseCall);
    const mySeq = ++callSessionSeqRef.current;

    try {
      const stream = await acquireUserMedia(type);
      // If user hung up while browser permission dialog was open, immediately release tracks
      if (mySeq !== callSessionSeqRef.current) {
        stopMediaStream(stream);
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      // Write base call doc before ICE candidate subcollections
      await setDoc(callRef, baseCall);

      const pc = createPeerConnection(callId, 'callerCandidates', 'receiverCandidates', stream);
      const offerDesc = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: type === 'video',
      });
      await pc.setLocalDescription(offerDesc);

      await updateDoc(callRef, {
        offer: {
          type: offerDesc.type,
          sdp: offerDesc.sdp,
        },
      });
    } catch (err: any) {
      console.warn('Call initiation note:', err);
      setCallError(err?.message || 'কল সংযোগ শুরু করা যায়নি।');
    }
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    setCallError(null);
    const callTarget = incomingCall;
    const callData: CallSession = { ...callTarget, status: 'connected' };
    setActiveCall(callData);
    setIncomingCall(null);
    const mySeq = ++callSessionSeqRef.current;

    try {
      const stream = await acquireUserMedia(callData.type);
      if (mySeq !== callSessionSeqRef.current) {
        stopMediaStream(stream);
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(callData.id, 'receiverCandidates', 'callerCandidates', stream);
      const callDocRef = doc(db, 'calls', callData.id);
      const snap = await getDoc(callDocRef);
      const latestData = snap.exists() ? (snap.data() as CallSession) : callTarget;

      if (latestData.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(latestData.offer));
        await flushPendingIceCandidates(pc);

        const answerDesc = await pc.createAnswer();
        await pc.setLocalDescription(answerDesc);

        await updateDoc(callDocRef, {
          status: 'connected',
          answer: {
            type: answerDesc.type,
            sdp: answerDesc.sdp,
          },
        });
      } else {
        await updateDoc(callDocRef, { status: 'connected' });
      }
    } catch (e: any) {
      console.warn('Accept call stream note:', e);
      setCallError(e?.message || 'কল গ্রহণ করতে সমস্যা হয়েছে।');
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
    const endingCallId = activeCall?.id;
    setActiveCall(null);
    setIncomingCall(null);
    cleanupMedia();

    if (endingCallId) {
      try {
        const callDoc = doc(db, 'calls', endingCallId);
        await updateDoc(callDoc, { status: 'ended' }).catch(() => {});
        const [callerCands, receiverCands] = await Promise.all([
          getDocs(collection(db, 'calls', endingCallId, 'callerCandidates')).catch(() => null),
          getDocs(collection(db, 'calls', endingCallId, 'receiverCandidates')).catch(() => null),
        ]);
        const deletions: Promise<void>[] = [];
        callerCands?.forEach((d) => deletions.push(deleteDoc(d.ref).catch(() => {})));
        receiverCands?.forEach((d) => deletions.push(deleteDoc(d.ref).catch(() => {})));
        await Promise.allSettled(deletions);
        await deleteDoc(callDoc).catch(() => {});
      } catch (e) {
        console.warn(e);
      }
    }
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = isMuted;
      });
    }
    setIsMuted((prev) => !prev);
  };

  const toggleVideo = () => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        track.enabled = isVideoOff;
      });
    }
    setIsVideoOff((prev) => !prev);
  };

  const switchCamera = async () => {
    const stream = localStreamRef.current;
    if (!stream || activeCall?.type !== 'video') return;
    const newFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacing);

    const reqSeq = callSessionSeqRef.current;
    try {
      const existingAudioTracks = stream.getAudioTracks();
      const camRes = await requestCameraPreviewStream(newFacing);
      if (!camRes.stream) {
        if (camRes.error && reqSeq === callSessionSeqRef.current) setCallError(camRes.error);
        return;
      }
      const newVideoStream = camRes.stream;

      const newVideoTrack = newVideoStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        stopMediaStream(newVideoStream);
        return;
      }

      if (reqSeq !== callSessionSeqRef.current || localStreamRef.current !== stream || activeCall?.type !== 'video') {
        stopMediaStream(newVideoStream);
        return;
      }

      stream.getVideoTracks().forEach((t) => t.stop());

      if (pcRef.current) {
        const senders = pcRef.current.getSenders();
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }
      const nextStream = new MediaStream([newVideoTrack, ...existingAudioTracks]);
      localStreamRef.current = nextStream;
      setLocalStream(nextStream);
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
        callError,
        clearCallError,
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
