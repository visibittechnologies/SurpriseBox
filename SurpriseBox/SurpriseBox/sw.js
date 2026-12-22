// Firebase Web Push Service Worker for SurpriseBox
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyBKV9C4gxQzHFbZHb3iybZ_vBwDag_sgZc",
    authDomain: "mysteryboxesme-866d1.firebaseapp.com",
    projectId: "mysteryboxesme-866d1",
    storageBucket: "mysteryboxesme-866d1.firebasestorage.app",
    messagingSenderId: "373341779175",
    appId: "1:373341779175:web:dc60a57e51092b86d35e42"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
    const title = (payload.notification && payload.notification.title) || 'SurpriseBox';
    const body = (payload.notification && payload.notification.body) || 'You have a new update!';
    self.registration.showNotification(title, { body, icon: '/Content/favicon_io/android-chrome-192x192.png', tag: 'sb-' + Date.now() });
});
