YAADON KE PAL STUDIOS — GITHUB + FIREBASE FILES
================================================

Is folder mein aapki website ka normal editable code hai:
- public/index.html       Website ka main page
- functions/index.js      Secure guest selection aur project delete functions
- firestore.rules         Firestore security rules
- storage.rules           Storage security rules
- firebase.json           Firebase Hosting/Functions/Rules configuration

IMPORTANT: Website ko live rakhne ke liye
-----------------------------------------
Aapka current hosting Firebase hai to GitHub par code edit/upload karne se Firebase
website automatically update nahi hoti. GitHub par code save hoga; Firebase par
naya version bhejne ke liye `firebase deploy` karna hoga.

Agar aapka current live hosting GitHub Pages hai, to public/index.html ke saath
assets ko bhi GitHub repository mein rakhna hoga. Firebase backend phir bhi
Firebase Console par configured rehna chahiye.

SETUP — PEHLE YE PLACEHOLDERS BADLEIN
-------------------------------------
1) public/index.html kholein.
   - firebaseConfig mein Firebase Console > Project settings > Your apps > Web app
     se poora config paste karein.
   - STUDIO_WHATSAPP ko apne WhatsApp number se badlein (India: 91 + 10 digit).

2) functions/index.js, firestore.rules aur storage.rules mein
   ky020122@gmail.com ko apne Firebase Authentication admin email se badlein.
   Teenon jagah same email hona chahiye.

3) Firebase Authentication mein Email/Password provider enable karein aur admin user
   banayein. Admin password kabhi HTML/GitHub code mein mat likhein.

DEPLOY — Firebase CLI
---------------------
Project ke root folder mein terminal kholein:

  npm install -g firebase-tools
  firebase login
  firebase use --add

`firebase use --add` mein apna existing Firebase project select karein.
Phir:

  cd functions
  npm install
  cd ..
  firebase deploy

Agar sirf website update karni hai:
  firebase deploy --only hosting

Agar rules/functions bhi update karni hain:
  firebase deploy --only firestore:rules,storage,functions

GITHUB PAR UPLOAD
-----------------
GitHub repository mein root ke andar ye structure rakhein:
  public/index.html
  functions/index.js
  functions/package.json
  firebase.json
  firestore.rules
  storage.rules

Aapki repository pehle se Firebase project ki hai to existing `.firebaserc` ko
delete/replace mat karein. Naya `.firebaserc` banane ki zaroorat nahi; `firebase use --add`
aapke local project mein set kar dega.

SECURITY / IMPORTANT NOTES
--------------------------
- Guest event code se gallery khulti hai. Guest ko random session token milta hai.
  Photo selection har guest ke alag Firestore guest record mein save hoti hai.
- Event code akela selection save karne ke liye kaafi nahi hai.
- Admin ke project delete action se project ki Storage images, nested photo docs aur
  guest records delete karne ke liye Cloud Function chalti hai.
- Public booking form Firestore mein booking create kar sakta hai. Spam rokne ke liye
  production se pehle Firebase App Check / abuse protection add karna behtar hai.
- Cloud Functions deploy karne ke liye Firebase project par billing plan (Blaze)
  ki zaroorat ho sakti hai. Firebase Console jo requirement dikhaye, usko follow karein.
- Firebase Web API key browser mein dikhna normal hai; security Firestore/Storage rules
  aur Authentication se hoti hai. Service account key kabhi GitHub par upload na karein.
- Pehle test Firebase project par booking, guest gallery, photo selection, upload aur
  project deletion test karein. Purane live code ka backup zaroor rakhein.
