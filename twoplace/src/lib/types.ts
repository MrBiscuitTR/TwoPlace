import { Timestamp } from "firebase/firestore"
// lib/types.ts
export type UserProfile = {
  uid: string
  username: string
  email: string | null
  displayName?: string
  photoURL?: string
  createdAt: Timestamp
  friends?: { [uid: string]: true } // Map of friend uid -> true
}

export type FriendRequest = {
  id: string
  fromUid: string
  fromName: string 
  toUid: string
  toName: string
  status: "pending" | "accepted" | "rejected"
  sentAt: Timestamp
}

export type CallRecord = {
  id: string
  callerUid: string
  calleeUid: string
  startedAt: Timestamp
  accepted: boolean
  acceptedAt?: Timestamp
  participants: string[] // array of UIDs
  offer?: RTCSessionDescriptionInit
  answer?: RTCSessionDescriptionInit
  bytesSent?: number
  bytesReceived?: number
  totalBytes?: number
  durationSeconds?: number
  endedAt?: Timestamp
  canceledAt?: Timestamp
  wasAutoEnded?: boolean
  sleepTimerMinutes?: number
  timerEndsAt?: number // Unix ms timestamp when the shared timer fires
}

export type SearchResult = {
  uid: string
  username: string
  displayName?: string
  photoURL?: string
  isAlreadyFriend: boolean
  requestPending: boolean
}

// export type Friend = {
//   uid: string;
//   displayName: string;
//   status: "pending" | "accepted";
// };






