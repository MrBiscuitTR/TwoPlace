"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  doc,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  query,
  where,
} from "firebase/firestore";
import type { CallRecord, UserProfile } from "@/lib/types";
import { useRouter } from "next/navigation";

type CallStatus = "idle" | "calling" | "ringing" | "accepted" | "ended";

type CallContextType = {
  user: UserProfile | null;
  callData: CallRecord | null;
  callStatus: CallStatus;
  liveBytesSent: number;
  liveBytesReceived: number;
  startCall: (calleeUid: string) => Promise<void>;
  acceptCall: (callId: string) => Promise<void>;
  rejectCall: (callId: string) => Promise<void>;
  cancelCall: (callId: string) => Promise<void>;
  endCall: (callId?: string, bytesSent?: number, bytesReceived?: number) => Promise<void>;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  setVideoEnabled: (b: boolean) => void;
  setAudioEnabled: (b: boolean) => void;
  getPeerConnection: () => RTCPeerConnection | null;
};

const CallContext = createContext<CallContextType | undefined>(undefined);

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used inside CallProvider");
  return ctx;
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [callData, setCallData] = useState<CallRecord | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const router = useRouter();

  interface PeerWithCleanup extends RTCPeerConnection {
    _cleanup?: () => void;
  }
  const peerRef = useRef<PeerWithCleanup | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const remoteRef = useRef<MediaStream | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const [liveBytesSent, setLiveBytesSent] = useState(0);
  const [liveBytesReceived, setLiveBytesReceived] = useState(0);

  // Keep refs so snapshot closures always see the latest values.
  const liveBytesSentRef = useRef(0);
  const liveBytesReceivedRef = useRef(0);
  const callStatusRef = useRef<CallStatus>("idle");

  const updateCallStatus = (s: CallStatus) => {
    callStatusRef.current = s;
    setCallStatus(s);
  };

  const getPeerConnection = () => peerRef.current;

  // These just toggle the underlying tracks — no setState, safe to call anywhere.
  const setVideoEnabled = (enabled: boolean) => {
    localRef.current?.getVideoTracks().forEach((t) => { t.enabled = enabled; });
  };

  const setAudioEnabled = (enabled: boolean) => {
    localRef.current?.getAudioTracks().forEach((t) => { t.enabled = enabled; });
  };

  // Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) { setUser(null); return; }
      const ud = await getDoc(doc(db, "users", u.uid));
      if (!ud.exists()) { setUser(null); return; }
      setUser({ ...(ud.data() as UserProfile), uid: u.uid });
    });
    return () => unsub();
  }, []);

  // Keep byte refs in sync
  useEffect(() => { liveBytesSentRef.current = liveBytesSent; }, [liveBytesSent]);
  useEffect(() => { liveBytesReceivedRef.current = liveBytesReceived; }, [liveBytesReceived]);

  function createPeerConnection() {
    // Always start with a fresh remote stream.
    remoteRef.current = new MediaStream();

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    pc.ontrack = (e) => {
      e.streams[0].getTracks().forEach((t) => remoteRef.current!.addTrack(t));
      setRemoteStream(new MediaStream(remoteRef.current!.getTracks()));
    };

    pc.onconnectionstatechange = () => {
      console.log("PeerConnection state:", pc.connectionState);
    };

    pc.oniceconnectionstatechange = () => {
      console.log("ICE state:", pc.iceConnectionState);
    };

    return pc;
  }

  async function getLocalMedia(): Promise<MediaStream> {
    if (localRef.current) {
      localRef.current.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    }
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localRef.current = s;
    setLocalStream(s);
    return s;
  }

  function teardown() {
    peerRef.current?._cleanup?.();
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localRef.current) {
      localRef.current.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    }
    if (remoteRef.current) {
      remoteRef.current.getTracks().forEach((t) => t.stop());
      remoteRef.current = null;
    }
    liveBytesSentRef.current = 0;
    liveBytesReceivedRef.current = 0;
    // Defer state updates so they never fire during a render cycle
    // (snapshot callbacks can be called synchronously during React reconciliation).
    setTimeout(() => {
      setLocalStream(null);
      setRemoteStream(null);
      setLiveBytesSent(0);
      setLiveBytesReceived(0);
    }, 0);
  }

  // ── CALLER FLOW ──────────────────────────────────────────────
  async function startCall(calleeUid: string) {
    if (!user) throw new Error("Not authenticated");
    try {
      const callRef = await addDoc(collection(db, "calls"), {
        callerUid: user.uid,
        calleeUid,
        participants: [user.uid, calleeUid],
        accepted: false,
        startedAt: serverTimestamp() as Timestamp,
      });

      setCallData({ id: callRef.id, callerUid: user.uid, calleeUid, participants: [user.uid, calleeUid], accepted: false } as CallRecord);
      updateCallStatus("calling");

      const pc = createPeerConnection();
      peerRef.current = pc;

      let stream: MediaStream;
      try {
        stream = await getLocalMedia();
      } catch (err) {
        console.error("getUserMedia failed", err);
        await updateDoc(callRef, { endedAt: serverTimestamp(), wasAutoEnded: true }).catch(console.warn);
        updateCallStatus("ended");
        return;
      }
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      const callDocRef = doc(db, "calls", callRef.id);
      const callerCandidates = collection(callDocRef, "callerCandidates");

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        addDoc(callerCandidates, ev.candidate.toJSON()).catch(console.warn);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await updateDoc(callDocRef, { offer: { type: offer.type, sdp: offer.sdp } });

      // Watch for answer + callee ICE candidates.
      const unsubCallee = onSnapshot(collection(callDocRef, "calleeCandidates"), (snap) => {
        snap.docChanges().forEach((chg) => {
          if (chg.type === "added") {
            pc.addIceCandidate(new RTCIceCandidate(chg.doc.data())).catch(console.warn);
          }
        });
      });

      const unsubCall = onSnapshot(callDocRef, (snap) => {
        const data = snap.data();
        if (!data) return;

        if (data.answer && pc.signalingState !== "stable" && !pc.currentRemoteDescription) {
          pc.setRemoteDescription(new RTCSessionDescription(data.answer)).catch(console.warn);
        }

        if (data.accepted && callStatusRef.current !== "accepted") {
          setTimeout(() => updateCallStatus("accepted"), 0);
        }

        if (data.endedAt && callStatusRef.current !== "ended") {
          setTimeout(() => void endCallInternal(callRef.id), 0);
        }
      });

      let prevSent = 0, prevReceived = 0;
      const statsInterval = setInterval(async () => {
        if (pc.connectionState !== "connected") return;
        try {
          const stats = await pc.getStats();
          let s = 0, r = 0;
          stats.forEach((report) => {
            if (report.type === "outbound-rtp" && typeof (report as {bytesSent?: number}).bytesSent === "number") s += (report as {bytesSent: number}).bytesSent;
            if (report.type === "inbound-rtp" && typeof (report as {bytesReceived?: number}).bytesReceived === "number") r += (report as {bytesReceived: number}).bytesReceived;
          });
          // Only accumulate positive deltas (cumulative counters can reset on track restart)
          const ds = Math.max(0, s - prevSent);
          const dr = Math.max(0, r - prevReceived);
          prevSent = s; prevReceived = r;
          if (ds > 0 || dr > 0) {
            setLiveBytesSent(prev => prev + ds);
            setLiveBytesReceived(prev => prev + dr);
          }
        } catch { /* ignore */ }
      }, 2000);

      // Auto-cancel after 30 seconds if callee hasn't accepted.
      const autoCancelTimer = setTimeout(async () => {
        if (callStatusRef.current === "calling") {
          await updateDoc(callDocRef, {
            canceledAt: serverTimestamp(),
            endedAt: serverTimestamp(),
            wasAutoEnded: true,
          }).catch(console.warn);
          teardown();
          updateCallStatus("ended");
          router.push("/dashboard");
        }
      }, 30_000);

      (pc as PeerWithCleanup)._cleanup = () => {
        unsubCall();
        unsubCallee();
        clearInterval(statsInterval);
        clearTimeout(autoCancelTimer);
      };

      router.push(`/call/${callRef.id}`);
    } catch (err) {
      console.error("startCall failed:", err);
    }
  }

  // ── CALLEE FLOW ──────────────────────────────────────────────
  async function acceptCall(callId: string) {
    if (!user) throw new Error("Not authenticated");
    try {
      const callRef = doc(db, "calls", callId);

      // Poll for offer before doing anything else (race condition guard).
      let offerData: { type: RTCSdpType; sdp: string } | undefined;
      for (let i = 0; i < 20; i++) {
        const snap = await getDoc(callRef);
        if (!snap.exists()) throw new Error("Call doc not found");
        // If caller canceled while we were waiting, bail out immediately.
        if (snap.data()?.canceledAt) {
          updateCallStatus("ended");
          setCallData(null);
          router.push("/dashboard");
          return;
        }
        offerData = snap.data()?.offer;
        if (offerData) break;
        await new Promise((r) => setTimeout(r, 400));
      }
      if (!offerData) {
        console.error("Offer never appeared");
        await updateDoc(callRef, { endedAt: serverTimestamp(), wasAutoEnded: true }).catch(console.warn);
        updateCallStatus("ended");
        return;
      }

      // Final check: caller may have canceled in the time it took to get the offer.
      {
        const snap = await getDoc(callRef);
        if (snap.data()?.canceledAt) {
          updateCallStatus("ended");
          setCallData(null);
          router.push("/dashboard");
          return;
        }
      }

      // Mark accepted AFTER we have the offer (prevents the incoming listener from clearing callData prematurely).
      await updateDoc(callRef, { accepted: true, acceptedAt: serverTimestamp() });

      // Update local state immediately so the call page has data.
      updateCallStatus("accepted");

      const pc = createPeerConnection();
      peerRef.current = pc;

      let stream: MediaStream;
      try {
        stream = await getLocalMedia();
      } catch (err) {
        console.error("getUserMedia failed for callee", err);
        await updateDoc(callRef, { endedAt: serverTimestamp(), wasAutoEnded: true }).catch(console.warn);
        updateCallStatus("ended");
        return;
      }
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      const callerCandidates = collection(callRef, "callerCandidates");
      const calleeCandidates = collection(callRef, "calleeCandidates");

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        addDoc(calleeCandidates, ev.candidate.toJSON()).catch(console.warn);
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offerData));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await updateDoc(callRef, { answer: { type: answer.type, sdp: answer.sdp } });

      const unsubCaller = onSnapshot(callerCandidates, (snap) => {
        snap.docChanges().forEach((chg) => {
          if (chg.type === "added") {
            pc.addIceCandidate(new RTCIceCandidate(chg.doc.data())).catch(console.warn);
          }
        });
      });

      const unsubCall = onSnapshot(callRef, (snap) => {
        const data = snap.data();
        if (!data) return;
        if ((data.endedAt || data.canceledAt) && callStatusRef.current !== "ended") {
          setTimeout(() => void endCallInternal(callId), 0);
        }
      });

      let prevSent = 0, prevReceived = 0;
      const statsInterval = setInterval(async () => {
        if (pc.connectionState !== "connected") return;
        try {
          const stats = await pc.getStats();
          let s = 0, r = 0;
          stats.forEach((report) => {
            if (report.type === "outbound-rtp" && typeof (report as {bytesSent?: number}).bytesSent === "number") s += (report as {bytesSent: number}).bytesSent;
            if (report.type === "inbound-rtp" && typeof (report as {bytesReceived?: number}).bytesReceived === "number") r += (report as {bytesReceived: number}).bytesReceived;
          });
          const ds = Math.max(0, s - prevSent);
          const dr = Math.max(0, r - prevReceived);
          prevSent = s; prevReceived = r;
          if (ds > 0 || dr > 0) {
            setLiveBytesSent(prev => prev + ds);
            setLiveBytesReceived(prev => prev + dr);
          }
        } catch { /* ignore */ }
      }, 2000);

      (pc as PeerWithCleanup)._cleanup = () => {
        unsubCaller();
        unsubCall();
        clearInterval(statsInterval);
      };

      router.push(`/call/${callId}`);
    } catch (err) {
      console.error("acceptCall failed:", err);
    }
  }

  // Internal: tears down and writes stats, does NOT navigate.
  async function endCallInternal(callId?: string) {
    const id = callId ?? callData?.id;
    teardown();
    updateCallStatus("ended");
    setCallData(null);

    if (!id) return;
    try {
      const snap = await getDoc(doc(db, "calls", id));
      const existing = (snap.exists() ? snap.data() : {}) as Record<string, unknown>;
      const s = Math.max(Number(existing.bytesSent ?? 0), liveBytesSentRef.current);
      const r = Math.max(Number(existing.bytesReceived ?? 0), liveBytesReceivedRef.current);

      const payload: Record<string, unknown> = {
        endedAt: serverTimestamp(),
        bytesSent: s,
        bytesReceived: r,
        totalBytes: s + r,
      };

      const startedAt = existing.startedAt as { toDate?: () => Date } | undefined;
      if (startedAt?.toDate) {
        payload.durationSeconds = Math.max(0, Math.floor((Date.now() - startedAt.toDate().getTime()) / 1000));
      }

      await updateDoc(doc(db, "calls", id), payload);
    } catch (err) {
      console.warn("endCallInternal Firestore error", err);
    }
  }

  // Public: also navigates away.
  async function endCall(callId?: string, bytesSent?: number, bytesReceived?: number) {
    // Override refs with explicit values if provided (from call page).
    if (bytesSent !== undefined) liveBytesSentRef.current = bytesSent;
    if (bytesReceived !== undefined) liveBytesReceivedRef.current = bytesReceived;
    await endCallInternal(callId);
  }

  async function rejectCall(callId: string) {
    await updateDoc(doc(db, "calls", callId), {
      endedAt: serverTimestamp(),
      wasAutoEnded: false,
      accepted: false,
    }).catch(console.warn);
    updateCallStatus("idle");
    setCallData(null);
  }

  async function cancelCall(callId: string) {
    // Clean up peer/media first so the auto-cancel timer doesn't also fire.
    peerRef.current?._cleanup?.();
    teardown();
    updateCallStatus("ended");
    setCallData(null);
    await updateDoc(doc(db, "calls", callId), {
      canceledAt: serverTimestamp(),
      endedAt: serverTimestamp(),
      wasAutoEnded: false,
    }).catch(console.warn);
  }

  // Watch incoming calls for the callee.
  // IMPORTANT: only update callData/status when NOT already in an active call.
  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, "calls"),
      where("calleeUid", "==", user.uid),
      where("accepted", "==", false)
    );

    const unsub = onSnapshot(q, (snap) => {
      // Ignore incoming call events once we're accepted/calling — don't clobber active call state.
      if (callStatusRef.current === "accepted" || callStatusRef.current === "calling") return;

      const activeCalls = snap.docs.filter((d) => !d.data().endedAt);
      if (activeCalls.length > 0) {
        const docSnap = activeCalls[0];
        setCallData({ ...docSnap.data() as CallRecord, id: docSnap.id });
        updateCallStatus("ringing");
      } else if (callStatusRef.current === "ringing") {
        setCallData(null);
        updateCallStatus("idle");
      }
    }, (err) => {
      console.error("incoming call snapshot error:", err);
    });

    return () => unsub();
  }, [user]);

  // Cleanup on tab close.
  useEffect(() => {
    const handler = () => {
      if (callData?.id && !callData.endedAt) {
        navigator.sendBeacon(`/api/noop`); // keepalive hint
        updateDoc(doc(db, "calls", callData.id), { endedAt: serverTimestamp(), wasAutoEnded: true }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [callData]);

  return (
    <CallContext.Provider
      value={{
        user,
        callData,
        callStatus,
        liveBytesSent,
        liveBytesReceived,
        startCall,
        acceptCall,
        rejectCall,
        cancelCall,
        endCall,
        localStream,
        remoteStream,
        setVideoEnabled,
        setAudioEnabled,
        getPeerConnection,
      }}
    >
      {children}
    </CallContext.Provider>
  );
}
