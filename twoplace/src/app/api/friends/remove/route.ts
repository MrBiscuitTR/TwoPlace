import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(req: NextRequest) {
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

  const { friendUid } = await req.json();
  if (!friendUid || typeof friendUid !== "string") {
    return NextResponse.json({ error: "Missing friendUid" }, { status: 400 });
  }

  if (callerUid === friendUid) {
    return NextResponse.json({ error: "Cannot remove yourself" }, { status: 400 });
  }

  // Verify both users exist and are actually friends.
  const callerSnap = await adminDb.collection("users").doc(callerUid).get();
  if (!callerSnap.exists) {
    return NextResponse.json({ error: "Caller not found" }, { status: 404 });
  }
  const callerData = callerSnap.data()!;
  if (!callerData.friends?.[friendUid]) {
    return NextResponse.json({ error: "Not friends" }, { status: 409 });
  }

  // Atomic batch: remove friendship from both sides + clean up request docs.
  const batch = adminDb.batch();
  batch.update(adminDb.collection("users").doc(callerUid), {
    [`friends.${friendUid}`]: FieldValue.delete(),
  });
  batch.update(adminDb.collection("users").doc(friendUid), {
    [`friends.${callerUid}`]: FieldValue.delete(),
  });

  // Clean up stale request documents (both directions, best-effort).
  const req1Ref = adminDb.collection("friendRequests").doc(`${callerUid}_${friendUid}`);
  const req2Ref = adminDb.collection("friendRequests").doc(`${friendUid}_${callerUid}`);
  const [r1, r2] = await Promise.all([req1Ref.get(), req2Ref.get()]);
  if (r1.exists) batch.delete(req1Ref);
  if (r2.exists) batch.delete(req2Ref);

  await batch.commit();

  return NextResponse.json({ ok: true });
}
