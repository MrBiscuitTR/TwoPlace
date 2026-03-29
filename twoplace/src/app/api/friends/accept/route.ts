import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";

export async function POST(req: NextRequest) {
  // Verify the caller's identity from the Authorization header.
  const idToken = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!idToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let callerUid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    callerUid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const { requestId } = await req.json();
  if (!requestId || typeof requestId !== "string") {
    return NextResponse.json({ error: "Missing requestId" }, { status: 400 });
  }

  const requestRef = adminDb.collection("friendRequests").doc(requestId);
  const requestSnap = await requestRef.get();

  if (!requestSnap.exists) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const data = requestSnap.data()!;

  // Only the recipient (toUid) may accept.
  if (data.toUid !== callerUid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (data.status !== "pending") {
    return NextResponse.json({ error: "Request is not pending" }, { status: 409 });
  }

  const fromUid: string = data.fromUid;
  const toUid: string = data.toUid;

  // Verify both user documents exist.
  const [fromSnap, toSnap] = await Promise.all([
    adminDb.collection("users").doc(fromUid).get(),
    adminDb.collection("users").doc(toUid).get(),
  ]);
  if (!fromSnap.exists || !toSnap.exists) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Atomic batch: update request status + add both friendship entries.
  const batch = adminDb.batch();
  batch.update(requestRef, { status: "accepted" });
  batch.update(adminDb.collection("users").doc(fromUid), {
    [`friends.${toUid}`]: true,
  });
  batch.update(adminDb.collection("users").doc(toUid), {
    [`friends.${fromUid}`]: true,
  });
  await batch.commit();

  return NextResponse.json({ ok: true });
}
