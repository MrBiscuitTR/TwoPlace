"use client";

import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useCall } from "@/context/Callcontext";
import { useLanguage } from "@/context/LanguageContext";
import { db } from "@/lib/firebase";
import { doc, onSnapshot, updateDoc, serverTimestamp } from "firebase/firestore";
import type { CallRecord } from "@/lib/types";

import VideocamIcon from "@mui/icons-material/Videocam";
import VideocamOffIcon from "@mui/icons-material/VideocamOff";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import LightbulbIcon from "@mui/icons-material/Lightbulb";
import LightbulbOutlineIcon from "@mui/icons-material/LightbulbOutline";
import CallEndIcon from "@mui/icons-material/CallEnd";

const RESOLUTION_OPTIONS = [
  { label: "480p", width: 640, height: 480 },
  { label: "720p", width: 1280, height: 720 },
  { label: "1080p", width: 1920, height: 1080 },
];

const FPS_OPTIONS = [15, 30, 60];

// Realistic compressed bitrates (kbps) per resolution/fps combo
function estimatedBitrateKbps(width: number, height: number, fps: number): number {
  const pixels = width * height;
  // Rough VP8/H264 compressed bitrate: ~0.07–0.1 bpp at 30fps
  const bitsPerPixelPerFrame = 0.08;
  return Math.round((pixels * bitsPerPixelPerFrame * fps) / 1000);
}

export default function CallPage() {
  const params = useParams();
  const router = useRouter();
  const { language } = useLanguage();
  const callId = Array.isArray(params.id) ? params.id[0] : String(params.id || "");

  const {
    user,
    callData,
    callStatus,
    localStream,
    remoteStream,
    acceptCall,
    rejectCall,
    cancelCall,
    endCall,
    setVideoEnabled,
    setAudioEnabled,
    liveBytesSent,
    liveBytesReceived,
  } = useCall();

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        back: "Geri Dön",
        loading: "Bağlanıyor...",
        incoming: "Gelen Çağrı",
        incomingFrom: "sizi arıyor",
        accept: "Kabul Et",
        reject: "Reddet",
        calling: "Aranıyor...",
        waiting: "Karşı tarafın kabul etmesi bekleniyor.",
        cancelCall: "Aramayı İptal Et",
        canceled: "Çağrı İptal Edildi",
        active: "Aktif Çağrı",
        duration: "Süre",
        totalUsage: "Toplam Veri",
        estimate: "Tahmini Bant Genişliği",
        resolution: "Çözünürlük",
        fps: "FPS",
        timer: "Otomatik kapatma",
        plus1: "+1 dk",
        minus1: "-1 dk",
        left: "Kalan",
        controls: "Kontroller",
        endCall: "Aramayı Bitir",
        ended: "Çağrı Sonlandı",
        glowOn: "Gece ışığını aç",
        glowOff: "Gece ışığını kapat",
        perMin: "/dk",
        perHour: "/saat",
        noData: "Çağrı bulunamadı",
        noDataBody: "Arkadaş listesinden çağrı başlatın.",
      };
    }
    return {
      back: "Go Back",
      loading: "Connecting...",
      incoming: "Incoming Call",
      incomingFrom: "is calling you",
      accept: "Accept",
      reject: "Decline",
      calling: "Calling...",
      waiting: "Waiting for the other person to accept.",
      active: "Active Call",
      duration: "Duration",
      totalUsage: "Data Used",
      estimate: "Est. Bandwidth",
      resolution: "Resolution",
      fps: "FPS",
      timer: "Auto end timer",
      plus1: "+1 min",
      minus1: "-1 min",
      left: "Remaining",
      controls: "Controls",
      endCall: "End Call",
      ended: "Call Ended",
      glowOn: "Night light on",
      glowOff: "Night light off",
      perMin: "/min",
      perHour: "/hr",
      noData: "Call not found",
      noDataBody: "Start a call from the friends list.",
      cancelCall: "Cancel Call",
      canceled: "Call Canceled",
    };
  }, [language]);

  const liveBytesSentRef = useRef(liveBytesSent);
  const liveBytesReceivedRef = useRef(liveBytesReceived);
  useEffect(() => { liveBytesSentRef.current = liveBytesSent; }, [liveBytesSent]);
  useEffect(() => { liveBytesReceivedRef.current = liveBytesReceived; }, [liveBytesReceived]);

  // Always subscribe to Firestore for this call so we have live data even on direct navigation
  const [firestoreCallData, setFirestoreCallData] = useState<CallRecord | null>(null);
  const [callWasCanceled, setCallWasCanceled] = useState(false);
  useEffect(() => {
    if (!callId) return;
    return onSnapshot(doc(db, "calls", callId), (snap) => {
      if (!snap.exists()) return;
      const data = { ...snap.data() as CallRecord, id: snap.id };
      setFirestoreCallData(data);
      if (data.canceledAt) setCallWasCanceled(true);
    });
  }, [callId]);

  const activeCallData = callData ?? firestoreCallData;

  // Video/audio state — separate from track enabled (toggle stops/restarts track)
  const [videoOn, setVideoOn] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const [glowOn, setGlowOn] = useState(false);
  const [resolution, setResolution] = useState("720p");
  const [fps, setFps] = useState(30);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const [callDuration, setCallDuration] = useState(0);

  // Timer state synced via Firestore so both sides see the same countdown
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Cancel countdown shown to caller while waiting (mirrors the 30s server-side auto-cancel)
  const [cancelCountdown, setCancelCountdown] = useState(30);
  useEffect(() => {
    if (callStatus !== "calling") return;
    setCancelCountdown(30);
    const id = setInterval(() => {
      setCancelCountdown((s) => (s <= 1 ? (clearInterval(id), 0) : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [callStatus]);

  // Wire video elements to streams
  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream ?? null;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream ?? null;
  }, [remoteStream]);

  // Call duration timer — driven by Firestore startedAt so both sides agree
  useEffect(() => {
    const startedAt = activeCallData?.startedAt;
    if (!startedAt) return;
    const startMs = typeof startedAt.toDate === "function" ? startedAt.toDate().getTime() : Date.now();
    const tick = () => setCallDuration(Math.floor((Date.now() - startMs) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeCallData?.startedAt]);

  // Apply resolution/fps constraints to local video track
  useEffect(() => {
    const track = localStream?.getVideoTracks()[0];
    if (!track || !videoOn) return;
    const sel = RESOLUTION_OPTIONS.find((r) => r.label === resolution) ?? RESOLUTION_OPTIONS[1];
    track.applyConstraints({
      width: { ideal: sel.width },
      height: { ideal: sel.height },
      frameRate: { ideal: fps, max: fps },
    }).catch(console.warn);
  }, [localStream, resolution, fps, videoOn]);

  // Sync timer from Firestore (so both peers see the same countdown)
  useEffect(() => {
    const timerEnd = firestoreCallData?.timerEndsAt;
    if (!timerEnd) return;
    const remaining = Math.floor((timerEnd - Date.now()) / 1000);
    if (remaining > 0) {
      setTimerEnabled(true);
      setTimerSeconds(remaining);
    }
  }, [firestoreCallData?.timerEndsAt]);

  // Countdown tick
  useEffect(() => {
    if (!timerEnabled || timerSeconds <= 0) return;
    const id = setInterval(() => {
      setTimerSeconds((s) => {
        if (s <= 1) {
          clearInterval(id);
          void endCall(activeCallData?.id, liveBytesSentRef.current, liveBytesReceivedRef.current);
          router.push("/dashboard");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerEnabled]); // only restart when enabled changes, not every tick

  // Toggle video — actually stop/restart the track to free the camera indicator
  const toggleVideo = useCallback(() => {
    const next = !videoOn;
    setVideoOn(next);
    setVideoEnabled(next);
    if (localStream) {
      localStream.getVideoTracks().forEach((t) => { t.enabled = next; });
    }
  }, [videoOn, localStream, setVideoEnabled]);

  // Toggle audio — mute/unmute
  const toggleAudio = useCallback(() => {
    const next = !audioOn;
    setAudioOn(next);
    setAudioEnabled(next);
    if (localStream) {
      localStream.getAudioTracks().forEach((t) => { t.enabled = next; });
    }
  }, [audioOn, localStream, setAudioEnabled]);

  const handleCancel = async () => {
    if (!activeCallData) return;
    await cancelCall(activeCallData.id);
    router.push("/dashboard");
  };

  const handleAccept = async () => {
    if (!activeCallData) return;
    await acceptCall(activeCallData.id);
  };

  const handleReject = async () => {
    if (!activeCallData) return;
    await rejectCall(activeCallData.id);
    router.push("/dashboard");
  };

  const handleEnd = useCallback(async () => {
    if (!activeCallData) return;
    await endCall(activeCallData.id, liveBytesSentRef.current, liveBytesReceivedRef.current);
    router.push("/dashboard");
  }, [activeCallData, endCall, router]);

  // Add minutes to shared timer and persist to Firestore
  const adjustTimer = async (deltaSecs: number) => {
    if (!activeCallData?.id) return;
    const current = timerSeconds + deltaSecs;
    const clamped = Math.max(0, current);
    const endsAt = Date.now() + clamped * 1000;
    setTimerSeconds(clamped);
    if (!timerEnabled) setTimerEnabled(true);
    await updateDoc(doc(db, "calls", activeCallData.id), { timerEndsAt: endsAt }).catch(console.warn);
  };

  // Stats
  const totalMB = (liveBytesSent + liveBytesReceived) / (1024 * 1024);
  const mbPerMin = callDuration > 60 ? totalMB / (callDuration / 60) : 0;

  const sel = RESOLUTION_OPTIONS.find((r) => r.label === resolution) ?? RESOLUTION_OPTIONS[1];
  const estKbps = estimatedBitrateKbps(sel.width, sel.height, fps);
  const estMBPerMin = (estKbps * 60) / (8 * 1024);

  // Format seconds as HH:MM:SS or MM:SS
  const fmt = (s: number) => new Date(s * 1000).toISOString().substring(s >= 3600 ? 11 : 14, 19);

  // Guards
  if (callWasCanceled && callStatus !== "accepted") {
    return (
      <div className="cp-shell">
        <div className="cp-card">
          <h2 className="cp-card-title">{text.canceled}</h2>
          <button className="cp-btn cp-btn--secondary" onClick={() => router.push("/dashboard")}>{text.back}</button>
        </div>
      </div>
    );
  }

  if (!activeCallData) {
    if (callStatus === "ended") {
      return (
        <div className="cp-shell">
          <div className="cp-card">
            <h2 className="cp-card-title">{text.ended}</h2>
            <button className="cp-btn cp-btn--secondary" onClick={() => router.push("/dashboard")}>{text.back}</button>
          </div>
        </div>
      );
    }
    return (
      <div className="cp-shell">
        <div className="cp-card"><p>{text.loading}</p></div>
      </div>
    );
  }

  const amICallee = user?.uid === activeCallData.calleeUid;

  return (
    <div className="cp-shell">
      {/* Ringing — callee sees accept/decline */}
      {callStatus === "ringing" && amICallee && (
        <div className="cp-card">
          <h2 className="cp-card-title">{text.incoming}</h2>
          <p className="cp-card-sub">{activeCallData.callerUid} {text.incomingFrom}</p>
          <div className="cp-row cp-row--center" style={{ marginTop: 16 }}>
            <button className="cp-btn cp-btn--accept" onClick={handleAccept}>{text.accept}</button>
            <button className="cp-btn cp-btn--reject" onClick={handleReject}>{text.reject}</button>
          </div>
        </div>
      )}

      {/* Caller waiting */}
      {callStatus === "calling" && (
        <div className="cp-card">
          <h2 className="cp-card-title">{text.calling}</h2>
          <p className="cp-card-sub">{text.waiting}</p>
          <video ref={localVideoRef} autoPlay muted playsInline className="cp-waiting-video" />
          <div className="cp-row cp-row--center" style={{ marginTop: 16 }}>
            <button className="cp-btn cp-btn--reject" onClick={handleCancel}>
              {text.cancelCall} ({cancelCountdown}s)
            </button>
          </div>
        </div>
      )}

      {/* Active call */}
      {callStatus === "accepted" && (
        <div className="cp-active">

          {/* Header bar */}
          <div className="cp-header">
            <span className="cp-header-title">{text.active}</span>
            <div className="cp-header-meta">
              <span className="cp-pill">{text.duration}: {fmt(callDuration)}</span>
              <span className="cp-pill">{totalMB.toFixed(2)} MB</span>
            </div>
            <button
              className={`cp-glow-btn ${glowOn ? "cp-glow-btn--on" : ""}`}
              onClick={() => setGlowOn((v) => !v)}
              title={glowOn ? text.glowOff : text.glowOn}
            >
              {glowOn ? <LightbulbIcon fontSize="small" /> : <LightbulbOutlineIcon fontSize="small" />}
            </button>
          </div>

          {/* Video stage */}
          <div className={`cp-video-stage ${glowOn ? "cp-video-stage--glow" : ""}`}>
            <video ref={remoteVideoRef} autoPlay playsInline className="cp-remote" />
            <video ref={localVideoRef} autoPlay muted playsInline className={`cp-local ${!videoOn ? "cp-local--off" : ""}`} />
          </div>

          {/* Bottom panel */}
          <div className="cp-bottom">

            {/* Controls row */}
            <div className="cp-controls">
              <button
                className={`cp-ctrl-btn ${!videoOn ? "cp-ctrl-btn--off" : ""}`}
                onClick={toggleVideo}
                title={videoOn ? "Turn off camera" : "Turn on camera"}
              >
                {videoOn ? <VideocamIcon /> : <VideocamOffIcon />}
              </button>
              <button
                className={`cp-ctrl-btn ${!audioOn ? "cp-ctrl-btn--off" : ""}`}
                onClick={toggleAudio}
                title={audioOn ? "Mute" : "Unmute"}
              >
                {audioOn ? <MicIcon /> : <MicOffIcon />}
              </button>
              <button className="cp-ctrl-btn cp-ctrl-btn--end" onClick={handleEnd}>
                <CallEndIcon />
                <span>{text.endCall}</span>
              </button>
            </div>

            {/* Settings row */}
            <div className="cp-settings">

              {/* Resolution + FPS */}
              <div className="cp-setting-group">
                <label className="cp-setting-label">{text.resolution}
                  <select className="cp-select" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                    {RESOLUTION_OPTIONS.map((r) => <option key={r.label} value={r.label}>{r.label}</option>)}
                  </select>
                </label>
                <label className="cp-setting-label">FPS
                  <select className="cp-select" value={fps} onChange={(e) => setFps(parseInt(e.target.value, 10))}>
                    {FPS_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
                <p className="cp-est-bandwidth">
                  {text.estimate}: ~{estKbps} kbps · {estMBPerMin.toFixed(1)} MB{text.perMin}
                </p>
              </div>

              {/* Timer */}
              <div className="cp-setting-group">
                <label className="cp-timer-toggle">
                  <input type="checkbox" checked={timerEnabled} onChange={(e) => setTimerEnabled(e.target.checked)} />
                  <span>{text.timer}</span>
                </label>
                {timerEnabled && (
                  <>
                    <div className="cp-timer-display">{text.left}: {fmt(timerSeconds)}</div>
                    <div className="cp-row">
                      <button className="cp-adj-btn" onClick={() => adjustTimer(60)}>{text.plus1}</button>
                      <button className="cp-adj-btn" onClick={() => adjustTimer(-60)} disabled={timerSeconds < 60}>{text.minus1}</button>
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {callStatus === "ended" && (
        <div className="cp-card">
          <h2 className="cp-card-title">{text.ended}</h2>
          <button className="cp-btn cp-btn--secondary" onClick={() => router.push("/dashboard")}>{text.back}</button>
        </div>
      )}

      <style jsx>{`
        .cp-shell {
          position: fixed;
          inset: 0;
          background: #0d1117;
          color: #e5eefc;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: "Plus Jakarta Sans", "Segoe UI", sans-serif;
          z-index: 2000;
        }

        .cp-card {
          background: #161b27;
          border: 1px solid #26344f;
          border-radius: 16px;
          padding: 28px 32px;
          text-align: center;
          max-width: 480px;
          width: 90%;
        }

        .cp-card-title {
          margin: 0 0 8px;
          font-size: 1.35rem;
          font-weight: 700;
          color: #e5eefc;
        }

        .cp-card-sub {
          margin: 0;
          color: #a7b4ce;
          font-size: 0.95rem;
        }

        .cp-waiting-video {
          margin-top: 14px;
          width: 100%;
          max-width: 380px;
          border-radius: 10px;
          background: #000;
        }

        /* Accept / Reject */
        .cp-btn {
          border: none;
          border-radius: 10px;
          padding: 10px 22px;
          font-size: 0.95rem;
          font-weight: 700;
          cursor: pointer;
        }
        .cp-btn--accept { background: #16a34a; color: #fff; }
        .cp-btn--reject { background: #dc2626; color: #fff; }
        .cp-btn--secondary { background: #1e293b; color: #e5eefc; margin-top: 14px; }

        .cp-row {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }
        .cp-row--center { justify-content: center; }

        /* Active call layout — must fill the fixed shell entirely */
        .cp-active {
          display: flex;
          flex-direction: column;
          align-self: stretch;
          width: 100%;
          overflow: hidden;
        }

        /* Header */
        .cp-header {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 16px;
          background: #0d1117;
          border-bottom: 1px solid #26344f;
          flex-shrink: 0;
        }

        .cp-header-title {
          font-weight: 700;
          font-size: 0.9rem;
          color: #e5eefc;
          margin-right: auto;
        }

        .cp-header-meta {
          display: flex;
          gap: 6px;
        }

        .cp-pill {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 0.78rem;
          color: #a7b4ce;
          white-space: nowrap;
        }

        .cp-glow-btn {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid #26344f;
          background: #1e293b;
          color: #a7b4ce;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .cp-glow-btn--on {
          background: #facc15;
          border-color: #facc15;
          color: #0d1117;
        }

        /* Video stage */
        .cp-video-stage {
          position: relative;
          flex: 1 1 0;
          background: #000;
          min-height: 0;
          overflow: hidden;
        }

        .cp-video-stage--glow {
          box-shadow: inset 0 0 0 4px #00ff99, 0 0 20px 6px #00ff99;
        }

        .cp-remote {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .cp-local {
          position: absolute;
          bottom: 12px;
          right: 12px;
          width: clamp(100px, 22%, 200px);
          aspect-ratio: 16 / 9;
          border-radius: 10px;
          border: 2px solid #00ff99;
          object-fit: cover;
          background: #1e293b;
        }

        .cp-local--off {
          display: none;
        }

        /* Bottom panel */
        .cp-bottom {
          flex-shrink: 0;
          background: #0d1117;
          border-top: 1px solid #26344f;
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        /* Controls row */
        .cp-controls {
          display: flex;
          align-items: center;
          gap: 10px;
          justify-content: center;
        }

        .cp-ctrl-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border: 1px solid #26344f;
          border-radius: 10px;
          background: #1e293b;
          color: #e5eefc;
          padding: 8px 12px;
          cursor: pointer;
          font-size: 0.88rem;
          font-weight: 600;
          transition: background 0.15s;
        }

        .cp-ctrl-btn:hover { background: #293548; }

        .cp-ctrl-btn--off {
          background: #3b1f1f;
          border-color: #7f1d1d;
          color: #fca5a5;
        }

        .cp-ctrl-btn--end {
          background: #dc2626;
          border-color: #dc2626;
          color: #fff;
          padding: 8px 18px;
        }
        .cp-ctrl-btn--end:hover { background: #b91c1c; }

        /* Settings row */
        .cp-settings {
          display: flex;
          gap: 16px;
          flex-wrap: wrap;
        }

        .cp-setting-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          flex: 1;
          min-width: 160px;
        }

        .cp-setting-label {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.8rem;
          color: #a7b4ce;
          font-weight: 600;
        }

        .cp-select {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 6px;
          color: #e5eefc;
          padding: 4px 8px;
          font-size: 0.82rem;
          flex: 1;
        }

        .cp-est-bandwidth {
          margin: 0;
          font-size: 0.75rem;
          color: #64748b;
        }

        .cp-timer-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.82rem;
          color: #a7b4ce;
          cursor: pointer;
        }

        .cp-timer-display {
          font-size: 1rem;
          font-weight: 700;
          color: #e5eefc;
          letter-spacing: 0.05em;
        }

        .cp-adj-btn {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 6px;
          color: #e5eefc;
          padding: 4px 10px;
          font-size: 0.8rem;
          cursor: pointer;
        }
        .cp-adj-btn:disabled { opacity: 0.35; cursor: not-allowed; }

        @media (max-width: 600px) {
          .cp-settings { flex-direction: column; }
          .cp-header-meta { display: none; }
        }
      `}</style>
    </div>
  );
}
