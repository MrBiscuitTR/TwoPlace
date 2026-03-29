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
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";

const RESOLUTION_OPTIONS = [
  { label: "480p", width: 640, height: 480 },
  { label: "720p", width: 1280, height: 720 },
  { label: "1080p", width: 1920, height: 1080 },
];

const FPS_OPTIONS = [15, 30, 60];

function estimatedBitrateKbps(width: number, height: number, fps: number): number {
  // Realistic VP8/H264 compressed bitrate
  return Math.round((width * height * 0.07 * fps) / 1000);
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
    getPeerConnection,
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
        estimate: "Tahmini",
        resolution: "Çözünürlük",
        timer: "Otomatik kapatma",
        plus1: "+1 dk",
        minus1: "-1 dk",
        left: "Kalan",
        endCall: "Aramayı Bitir",
        ended: "Çağrı Sonlandı",
        glowOn: "Gece ışığını aç",
        glowOff: "Gece ışığını kapat",
        perMin: "/dk",
        noData: "Çağrı bulunamadı",
        swapView: "Görüntü değiştir",
        camOff: "Kamera kapalı",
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
      cancelCall: "Cancel Call",
      canceled: "Call Canceled",
      active: "Active Call",
      duration: "Duration",
      estimate: "Est.",
      resolution: "Resolution",
      timer: "Auto end timer",
      plus1: "+1 min",
      minus1: "-1 min",
      left: "Left",
      endCall: "End Call",
      ended: "Call Ended",
      glowOn: "Night light on",
      glowOff: "Night light off",
      perMin: "/min",
      noData: "Call not found",
      swapView: "Swap view",
      camOff: "Camera off",
    };
  }, [language]);

  const liveBytesSentRef = useRef(liveBytesSent);
  const liveBytesReceivedRef = useRef(liveBytesReceived);
  useEffect(() => { liveBytesSentRef.current = liveBytesSent; }, [liveBytesSent]);
  useEffect(() => { liveBytesReceivedRef.current = liveBytesReceived; }, [liveBytesReceived]);

  // Always subscribe to Firestore for this call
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

  const [videoOn, setVideoOn] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const [glowOn, setGlowOn] = useState(false);
  const [resolution, setResolution] = useState("720p");
  const [fps, setFps] = useState(30);
  const [swapped, setSwapped] = useState(false); // true = remote in PiP, local in main

  // Video refs — named for what they display, not which stream
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);

  const [callDuration, setCallDuration] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Cancel countdown for caller
  const [cancelCountdown, setCancelCountdown] = useState(30);
  useEffect(() => {
    if (callStatus !== "calling") return;
    setCancelCountdown(30);
    const id = setInterval(() => {
      setCancelCountdown((s) => (s <= 1 ? (clearInterval(id), 0) : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [callStatus]);

  // Wire streams to video elements based on swap state
  // main = remote (default), pip = local (default)
  // swapped = main shows local, pip shows remote
  useEffect(() => {
    if (!mainVideoRef.current) return;
    mainVideoRef.current.srcObject = swapped ? (localStream ?? null) : (remoteStream ?? null);
  }, [remoteStream, localStream, swapped]);

  useEffect(() => {
    if (!pipVideoRef.current) return;
    pipVideoRef.current.srcObject = swapped ? (remoteStream ?? null) : (localStream ?? null);
  }, [remoteStream, localStream, swapped]);

  // Also wire on mount via ref callbacks
  const setMainRef = useCallback((el: HTMLVideoElement | null) => {
    mainVideoRef.current = el;
    if (el) {
      el.srcObject = swapped ? (localStream ?? null) : (remoteStream ?? null);
    }
  }, [swapped, localStream, remoteStream]);

  const setPipRef = useCallback((el: HTMLVideoElement | null) => {
    pipVideoRef.current = el;
    if (el) {
      el.srcObject = swapped ? (remoteStream ?? null) : (localStream ?? null);
    }
  }, [swapped, localStream, remoteStream]);

  // Waiting screen video ref (caller preview)
  const waitingVideoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (waitingVideoRef.current) waitingVideoRef.current.srcObject = localStream ?? null;
  }, [localStream]);

  // Call duration — driven by Firestore startedAt
  useEffect(() => {
    const startedAt = activeCallData?.startedAt;
    if (!startedAt) return;
    const startMs = typeof startedAt.toDate === "function" ? startedAt.toDate().getTime() : Date.now();
    const tick = () => setCallDuration(Math.floor((Date.now() - startMs) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeCallData?.startedAt]);

  // Apply resolution/fps to the outgoing sender track (not just the local stream object)
  useEffect(() => {
    if (!videoOn) return;
    const sel = RESOLUTION_OPTIONS.find((r) => r.label === resolution) ?? RESOLUTION_OPTIONS[1];
    const constraints = {
      width: { ideal: sel.width },
      height: { ideal: sel.height },
      frameRate: { ideal: fps, max: fps },
    };
    // Apply to local stream track
    localStream?.getVideoTracks()[0]?.applyConstraints(constraints).catch(console.warn);
    // Apply to the RTCPeerConnection sender track as well
    const pc = getPeerConnection?.();
    if (pc) {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === "video") {
          sender.track.applyConstraints(constraints).catch(console.warn);
        }
      });
    }
  }, [localStream, resolution, fps, videoOn]);

  // Sync timer from Firestore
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
  }, [timerEnabled]);

  // Toggle video — stop track to release camera indicator light, restart on re-enable
  const toggleVideo = useCallback(async () => {
    const next = !videoOn;
    setVideoOn(next);
    if (!next) {
      // Stop the track — this releases the camera hardware
      setVideoEnabled(false);
      localStream?.getVideoTracks().forEach((t) => { t.enabled = false; t.stop(); });
    } else {
      // Re-acquire camera
      try {
        const sel = RESOLUTION_OPTIONS.find((r) => r.label === resolution) ?? RESOLUTION_OPTIONS[1];
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: sel.width }, height: { ideal: sel.height }, frameRate: { ideal: fps } },
          audio: false,
        });
        const newTrack = newStream.getVideoTracks()[0];
        setVideoEnabled(true);
        // Replace track in RTCPeerConnection sender
        const pc = getPeerConnection?.();
        if (pc) {
          const sender = pc.getSenders().find((s) => s.track?.kind === "video");
          if (sender) await sender.replaceTrack(newTrack);
        }
        // Replace track in localStream so the PiP updates
        if (localStream) {
          localStream.getVideoTracks().forEach((t) => localStream.removeTrack(t));
          localStream.addTrack(newTrack);
          // Trigger re-wire
          if (pipVideoRef.current && !swapped) pipVideoRef.current.srcObject = localStream;
          if (mainVideoRef.current && swapped) mainVideoRef.current.srcObject = localStream;
        }
      } catch (err) {
        console.error("Failed to re-acquire camera", err);
        setVideoOn(false);
      }
    }
  }, [videoOn, localStream, resolution, fps, setVideoEnabled, getPeerConnection, swapped]);

  // Toggle audio
  const toggleAudio = useCallback(() => {
    const next = !audioOn;
    setAudioOn(next);
    setAudioEnabled(next);
    localStream?.getAudioTracks().forEach((t) => { t.enabled = next; });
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

  const adjustTimer = async (deltaSecs: number) => {
    if (!activeCallData?.id) return;
    const clamped = Math.max(0, timerSeconds + deltaSecs);
    const endsAt = Date.now() + clamped * 1000;
    setTimerSeconds(clamped);
    if (!timerEnabled) setTimerEnabled(true);
    await updateDoc(doc(db, "calls", activeCallData.id), { timerEndsAt: endsAt }).catch(console.warn);
  };

  const totalMB = (liveBytesSent + liveBytesReceived) / (1024 * 1024);
  const sel = RESOLUTION_OPTIONS.find((r) => r.label === resolution) ?? RESOLUTION_OPTIONS[1];
  const estKbps = estimatedBitrateKbps(sel.width, sel.height, fps);
  const estMBPerMin = (estKbps * 60) / (8 * 1024);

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
        <div className="cp-card"><p style={{ color: "#a7b4ce", margin: 0 }}>{text.loading}</p></div>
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
          <video ref={waitingVideoRef} autoPlay muted playsInline className="cp-waiting-video" />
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

          {/* Header */}
          <div className="cp-header">
            <span className="cp-header-title">{text.active}</span>
            <div className="cp-header-pills">
              <span className="cp-pill">{fmt(callDuration)}</span>
              <span className="cp-pill">{totalMB.toFixed(2)} MB</span>
              <span className="cp-pill">{text.estimate} ~{estKbps}k · {estMBPerMin.toFixed(1)}{text.perMin}</span>
            </div>
            <button
              className={`cp-icon-btn ${glowOn ? "cp-icon-btn--active" : ""}`}
              onClick={() => setGlowOn((v) => !v)}
              title={glowOn ? text.glowOff : text.glowOn}
            >
              {glowOn ? <LightbulbIcon fontSize="small" /> : <LightbulbOutlineIcon fontSize="small" />}
            </button>
          </div>

          {/* Video stage */}
          <div className={`cp-video-stage ${glowOn ? "cp-video-stage--glow" : ""}`}>
            {/* Main video — remote by default */}
            <video
              ref={setMainRef}
              autoPlay
              playsInline
              muted={swapped} // mute self when self is in main
              className="cp-main-video"
            />

            {/* PiP — local by default. Click to swap. */}
            <button
              className="cp-pip-wrap"
              onClick={() => setSwapped((v) => !v)}
              title={text.swapView}
            >
              {(!swapped && !videoOn) ? (
                <div className="cp-pip-off">{text.camOff}</div>
              ) : (
                <video
                  ref={setPipRef}
                  autoPlay
                  playsInline
                  muted={!swapped} // always mute local in pip
                  className="cp-pip-video"
                />
              )}
              <div className="cp-pip-swap-hint">
                <SwapHorizIcon fontSize="inherit" />
              </div>
            </button>
          </div>

          {/* Controls bar */}
          <div className="cp-bottom">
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
                <span className="cp-ctrl-label">{text.endCall}</span>
              </button>
            </div>

            {/* Settings */}
            <div className="cp-settings">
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
              </div>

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
        .cp-row { display: flex; gap: 10px; flex-wrap: wrap; }
        .cp-row--center { justify-content: center; }

        /* ── Active call ── */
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
          gap: 8px;
          padding: 8px 12px;
          background: #0d1117;
          border-bottom: 1px solid #26344f;
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .cp-header-title {
          font-weight: 700;
          font-size: 0.85rem;
          color: #e5eefc;
          margin-right: auto;
          white-space: nowrap;
        }
        .cp-header-pills {
          display: flex;
          gap: 5px;
          flex-wrap: wrap;
          align-items: center;
        }
        .cp-pill {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 999px;
          padding: 2px 9px;
          font-size: 0.72rem;
          color: #a7b4ce;
          white-space: nowrap;
        }
        .cp-icon-btn {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: 1px solid #26344f;
          background: #1e293b;
          color: #a7b4ce;
          display: grid;
          place-items: center;
          cursor: pointer;
          flex-shrink: 0;
        }
        .cp-icon-btn--active {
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
        .cp-main-video {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        /* PiP */
        .cp-pip-wrap {
          position: absolute;
          bottom: 12px;
          right: 12px;
          width: clamp(90px, 20%, 180px);
          aspect-ratio: 4 / 3;
          border-radius: 10px;
          border: 2px solid #00ff99;
          overflow: hidden;
          background: #1e293b;
          cursor: pointer;
          padding: 0;
          display: block;
        }
        .cp-pip-wrap:hover .cp-pip-swap-hint { opacity: 1; }
        .cp-pip-video {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .cp-pip-off {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.65rem;
          color: #64748b;
        }
        .cp-pip-swap-hint {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0,0,0,0.45);
          color: #fff;
          font-size: 1.4rem;
          opacity: 0;
          transition: opacity 0.15s;
        }

        /* Bottom panel */
        .cp-bottom {
          flex-shrink: 0;
          background: #0d1117;
          border-top: 1px solid #26344f;
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .cp-controls {
          display: flex;
          align-items: center;
          gap: 8px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .cp-ctrl-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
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
        .cp-ctrl-label { display: inline; }

        /* Settings */
        .cp-settings {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
        }
        .cp-setting-group {
          display: flex;
          flex-direction: column;
          gap: 5px;
          flex: 1;
          min-width: 140px;
        }
        .cp-setting-label {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 0.78rem;
          color: #a7b4ce;
          font-weight: 600;
        }
        .cp-select {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 6px;
          color: #e5eefc;
          padding: 3px 6px;
          font-size: 0.78rem;
          flex: 1;
        }
        .cp-timer-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: #a7b4ce;
          cursor: pointer;
        }
        .cp-timer-display {
          font-size: 0.95rem;
          font-weight: 700;
          color: #e5eefc;
        }
        .cp-adj-btn {
          background: #1e293b;
          border: 1px solid #26344f;
          border-radius: 6px;
          color: #e5eefc;
          padding: 3px 9px;
          font-size: 0.78rem;
          cursor: pointer;
        }
        .cp-adj-btn:disabled { opacity: 0.35; cursor: not-allowed; }

        @media (max-width: 480px) {
          .cp-settings { flex-direction: column; }
          .cp-ctrl-label { display: none; }
          .cp-pip-wrap { width: 28vw; }
        }
      `}</style>
    </div>
  );
}
