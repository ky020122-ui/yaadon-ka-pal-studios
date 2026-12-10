const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const crypto = require("crypto");

initializeApp();
const db = getFirestore();
const bucket = getStorage().bucket();

// Is email ko apne Firebase Authentication admin account ke email se badlein.
const ADMIN_EMAIL = "ky020122@gmail.com";
const REGION = "asia-south1";

function requireAdmin(request) {
  const email = request.auth && request.auth.token && request.auth.token.email;
  if (!email || email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    throw new HttpsError("permission-denied", "Admin access required.");
  }
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function validCode(code) {
  return typeof code === "string" && /^[A-Z0-9-]{4,20}$/.test(code.toUpperCase());
}

// Guest gets a random session token. The raw token is returned only to that guest;
// only its SHA-256 hash is stored in Firestore.
exports.verifyEventCode = onCall({ region: REGION, maxInstances: 10 }, async request => {
  const { name, phone, code } = request.data || {};
  if (typeof name !== "string" || name.trim().length < 2 ||
      typeof phone !== "string" || !/^[6-9][0-9]{9}$/.test(phone) ||
      !validCode(code)) {
    throw new HttpsError("invalid-argument", "Naam, mobile aur event code sahi bharein.");
  }

  const normalizedCode = code.toUpperCase();
  const projectQuery = await db.collection("projects")
    .where("code", "==", normalizedCode).limit(1).get();
  if (projectQuery.empty) {
    throw new HttpsError("not-found", "Event code galat hai. Studio se sahi code lein.");
  }

  const projectDoc = projectQuery.docs[0];
  const project = projectDoc.data();
  const photosSnap = await projectDoc.ref.collection("photos").get();
  const guestRef = db.collection("guests").doc();
  const sessionToken = crypto.randomBytes(32).toString("hex");

  await guestRef.set({
    name: name.trim(),
    phone,
    code: normalizedCode,
    projectId: projectDoc.id,
    tokenHash: hashToken(sessionToken),
    selectedPhotos: [],
    joinedAt: FieldValue.serverTimestamp(),
    tokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  });

  return {
    projectId: projectDoc.id,
    title: project.title || "Client Gallery",
    sessionToken,
    selectedPhotos: [],
    photos: photosSnap.docs.map(photo => ({
      id: photo.id,
      url: photo.data().url
    }))
  };
});

// Saves a selection to that individual guest's record, not the shared project document.
exports.saveSelections = onCall({ region: REGION, maxInstances: 10 }, async request => {
  const { code, sessionToken, selectedPhotos } = request.data || {};
  if (!validCode(code) || typeof sessionToken !== "string" ||
      !/^[a-f0-9]{64}$/.test(sessionToken) ||
      !Array.isArray(selectedPhotos) || selectedPhotos.length > 1000 ||
      !selectedPhotos.every(id => typeof id === "string" && id.length <= 150)) {
    throw new HttpsError("invalid-argument", "Selection data valid nahi hai.");
  }

  // Token hash is unique, so a single-field query avoids a composite-index requirement.
  const guestQuery = await db.collection("guests")
    .where("tokenHash", "==", hashToken(sessionToken)).limit(1).get();
  if (guestQuery.empty) throw new HttpsError("permission-denied", "Guest session valid nahi hai. Gallery dobara open karein.");

  const guestDoc = guestQuery.docs[0];
  const guest = guestDoc.data();
  if (guest.code !== code.toUpperCase()) {
    throw new HttpsError("permission-denied", "Event code session se match nahi karta.");
  }
  const expires = guest.tokenExpiresAt && guest.tokenExpiresAt.toDate
    ? guest.tokenExpiresAt.toDate()
    : guest.tokenExpiresAt;
  if (!expires || expires.getTime() < Date.now()) {
    throw new HttpsError("permission-denied", "Session expire ho gaya. Gallery dobara open karein.");
  }

  const projectRef = db.collection("projects").doc(guest.projectId);
  const projectSnap = await projectRef.get();
  if (!projectSnap.exists || projectSnap.data().code !== code.toUpperCase()) {
    throw new HttpsError("not-found", "Project nahi mila.");
  }
  const photosSnap = await projectRef.collection("photos").get();
  const validIds = new Set(photosSnap.docs.map(photo => photo.id));
  if (selectedPhotos.some(id => !validIds.has(id))) {
    throw new HttpsError("invalid-argument", "Selection mein invalid photo hai.");
  }

  await guestDoc.ref.update({
    selectedPhotos: [...new Set(selectedPhotos)],
    lastSelectedAt: FieldValue.serverTimestamp()
  });
  return { ok: true };
});

// Admin-only project deletion also removes photo files and nested Firestore documents.
exports.deleteProject = onCall({ region: REGION, maxInstances: 5, timeoutSeconds: 540 }, async request => {
  requireAdmin(request);
  const projectId = request.data && request.data.projectId;
  if (typeof projectId !== "string" || !/^[A-Za-z0-9_-]{10,150}$/.test(projectId)) {
    throw new HttpsError("invalid-argument", "Project ID invalid hai.");
  }

  const projectRef = db.collection("projects").doc(projectId);
  const projectSnap = await projectRef.get();
  if (!projectSnap.exists) throw new HttpsError("not-found", "Project nahi mila.");

  const photos = await projectRef.collection("photos").get();
  const paths = photos.docs.map(doc => doc.data().storagePath).filter(path =>
    typeof path === "string" && path.startsWith(`projects/${projectId}/`)
  );

  // Delete project photos in Storage (best effort for files that still exist).
  for (const path of paths) {
    await bucket.file(path).delete({ ignoreNotFound: true });
  }

  // Remove guest records for this project, then the project and its nested collection.
  const guests = await db.collection("guests").where("projectId", "==", projectId).get();
  const batch = db.batch();
  guests.docs.forEach(guest => batch.delete(guest.ref));
  await batch.commit();
  await db.recursiveDelete(projectRef);
  return { ok: true, deletedPhotos: paths.length };
});
