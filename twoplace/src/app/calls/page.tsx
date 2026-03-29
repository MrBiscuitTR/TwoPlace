"use client";

import { useEffect, useMemo, useState } from "react";
import { auth, db } from "@/lib/firebase";
import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy,
  getDoc,
  doc,
  Timestamp,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { formatDistanceToNowStrict } from "date-fns";
import { enUS, tr } from "date-fns/locale";
import { useLanguage } from "@/context/LanguageContext";

interface CallData {
  id: string;
  callerUid: string;
  calleeUid: string;
  bytesSent?: number;
  bytesReceived?: number;
  totalBytes?: number;
  durationSeconds?: number;
  startedAt?: Timestamp;
  endedAt?: Timestamp;
}

interface UserProfile {
  username: string;
  displayName: string;
}

export default function CallsPage() {
  const { language } = useLanguage();
  const distanceLocale = language === "tr" ? tr : enUS;
  const [calls, setCalls] = useState<CallData[]>([]);
  const [loading, setLoading] = useState(true);
  const [userUid, setUserUid] = useState<string | null>(null);
  const [callPartners, setCallPartners] = useState<Record<string, UserProfile>>({});

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        loginNeeded: "Cagri gecmisini gormek icin giris yapin.",
        loading: "Yukleniyor...",
        title: "Cagri Gecmisi",
        direction: "Yon",
        partner: "Karsi Taraf",
        duration: "Sure",
        totalData: "Toplam Veri (MB)",
        startedAt: "Baslangic",
        outgoing: "Giden",
        incoming: "Gelen",
        unknown: "Bilinmeyen",
        ongoing: "Devam ediyor",
      };
    }

    return {
      loginNeeded: "Sign in to view call history.",
      loading: "Loading...",
      title: "Call History",
      direction: "Direction",
      partner: "Partner",
      duration: "Duration",
      totalData: "Total Data (MB)",
      startedAt: "Started",
      outgoing: "Outgoing",
      incoming: "Incoming",
      unknown: "Unknown",
      ongoing: "Ongoing",
    };
  }, [language]);

  useEffect(() => {
    let unsubCalls: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        setUserUid(null);
        setCalls([]);
        if (unsubCalls) {
          unsubCalls();
          unsubCalls = undefined;
        }
        setLoading(false);
        return;
      }

      setUserUid(firebaseUser.uid);

      const callsRef = collection(db, "calls");
      const callsQuery = query(
        callsRef,
        where("participants", "array-contains", firebaseUser.uid),
        orderBy("startedAt", "desc")
      );

      unsubCalls = onSnapshot(callsQuery, async (snapshot) => {
        const callList: CallData[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as Partial<CallData>;
          return {
            id: docSnap.id,
            callerUid: data.callerUid ?? "",
            calleeUid: data.calleeUid ?? "",
            bytesSent: data.bytesSent,
            bytesReceived: data.bytesReceived,
            totalBytes: data.totalBytes,
            durationSeconds: data.durationSeconds,
            startedAt: data.startedAt,
            endedAt: data.endedAt,
          };
        });

        setCalls(callList);
        setLoading(false);

        const partnerIds = Array.from(
          new Set(
            callList
              .map((call) => (call.callerUid === firebaseUser.uid ? call.calleeUid : call.callerUid))
              .filter(Boolean)
          )
        );

        const profiles = await Promise.all(
          partnerIds.map(async (partnerUid) => {
            const userDoc = await getDoc(doc(db, "users", partnerUid));
            if (!userDoc.exists()) return null;
            return { uid: partnerUid, profile: userDoc.data() as UserProfile };
          })
        );

        const partnerMap: Record<string, UserProfile> = {};
        profiles.forEach((entry) => {
          if (entry) partnerMap[entry.uid] = entry.profile;
        });

        setCallPartners(partnerMap);
      });
    });

    return () => {
      if (unsubCalls) {
        unsubCalls();
      }
      unsubAuth();
    };
  }, []);

  const formatDuration = (call: CallData) => {
    if (typeof call.durationSeconds === "number" && call.durationSeconds >= 0) {
      const seconds = Math.floor(call.durationSeconds);
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      const hours = Math.floor(mins / 60);
      return hours > 0
        ? `${hours}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
        : `${mins}:${String(secs).padStart(2, "0")}`;
    }

    if (call.startedAt?.toDate && call.endedAt?.toDate) {
      const diffMs = call.endedAt.toDate().getTime() - call.startedAt.toDate().getTime();
      const seconds = Math.max(0, Math.floor(diffMs / 1000));
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      const hours = Math.floor(mins / 60);
      return hours > 0
        ? `${hours}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
        : `${mins}:${String(secs).padStart(2, "0")}`;
    }

    return text.ongoing;
  };

  if (!userUid) {
    return <div>{text.loginNeeded}</div>;
  }

  if (loading) {
    return <div>{text.loading}</div>;
  }

  return (
    <div className="calls" style={{ padding: 20 }}>
      <h1>{text.title}</h1>
      <table>
        <thead>
          <tr>
            <th>{text.direction}</th>
            <th>{text.partner}</th>
            <th>{text.duration}</th>
            <th>{text.totalData}</th>
            <th>{text.startedAt}</th>
          </tr>
        </thead>
        <tbody>
          {calls.map((call) => {
            const isOutgoing = call.callerUid === userUid;
            const partnerUid = isOutgoing ? call.calleeUid : call.callerUid;
            const partner = callPartners[partnerUid] ?? {
              username: partnerUid,
              displayName: text.unknown,
            };

            const fallbackTotalBytes = (call.bytesSent || 0) + (call.bytesReceived || 0);
            const totalBytes = typeof call.totalBytes === "number" ? call.totalBytes : fallbackTotalBytes;
            const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);

            return (
              <tr key={call.id}>
                <td data-label={text.direction}>{isOutgoing ? text.outgoing : text.incoming}</td>
                <td data-label={text.partner}>
                  {partner.displayName} ({partner.username})
                </td>
                <td data-label={text.duration}>{formatDuration(call)}</td>
                <td data-label={text.totalData}>{totalMB}</td>
                <td data-label={text.startedAt}>
                  {call.startedAt?.toDate
                    ? formatDistanceToNowStrict(call.startedAt.toDate(), {
                        addSuffix: true,
                        locale: distanceLocale,
                      })
                    : "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
