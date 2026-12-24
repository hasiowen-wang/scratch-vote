<script type="module">
  // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
  import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  // For Firebase JS SDK v7.20.0 and later, measurementId is optional
  const firebaseConfig = {
    apiKey: "AIzaSyDJEWLazyfA6REP2nSG47kGcARE_wGi0FE",
    authDomain: "scratch-vote-classroom.firebaseapp.com",
    projectId: "scratch-vote-classroom",
    storageBucket: "scratch-vote-classroom.firebasestorage.app",
    messagingSenderId: "698230045339",
    appId: "1:698230045339:web:cd39277171769c0aace43e",
    measurementId: "G-EG73P0G2JS"
  };

  // Initialize Firebase
  const app = initializeApp(firebaseConfig);
  const analytics = getAnalytics(app);
</script>