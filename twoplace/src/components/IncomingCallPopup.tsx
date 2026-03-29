// src/components/IncomingCallPopup.tsx
import React, {useState, useEffect} from "react";
import { useCall } from "@/context/Callcontext";
import { useLanguage } from "@/context/LanguageContext";
import { getUserDisplayNameOrUserNameFromUid } from "@/lib/user";
export default function IncomingCallPopup() {
  const { callStatus, callData, acceptCall, rejectCall, user } = useCall();
  const { language } = useLanguage();
  const [callerName, setCallerName] = useState<string>("");

  const text = language === "tr"
    ? {
        unknown: "Bilinmeyen Kullanici",
        isCalling: "seni ariyor",
        accept: "Kabul Et",
        reject: "Reddet",
      }
    : {
        unknown: "Unknown User",
        isCalling: "is calling you",
        accept: "Accept",
        reject: "Decline",
      };

  // Resolve caller display name for the modal title.
  useEffect(() => {
    if (callData?.callerUid) {
      getUserDisplayNameOrUserNameFromUid(callData.callerUid)
        .then(setCallerName)
        .catch(() => setCallerName(text.unknown));
    }
  }, [callData?.callerUid, text.unknown]);

  if (callStatus !== "ringing" || !callData) return null;
  // Show popup only for the callee.
  if (user?.uid !== callData.calleeUid) return null;

  

  return (
    <div className="incoming-call-overlay">
      <div className="incoming-call-modal">
        <h3>{callerName} {text.isCalling}</h3>
        <div className="incoming-call-buttons" style={{ display: "flex", gap: 8 }}>
          <button className="accept-button" onClick={() => acceptCall(callData.id)}>{text.accept}</button>
          <button className="reject-button" onClick={() => rejectCall(callData.id)}>{text.reject}</button>
        </div>
      </div>
    </div>
  );
}
