// Firebase Web Push Service Worker for SurpriseBox
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyCY83tWGS53F0K4lPqVKpSznRhwjlPuPvs",
    authDomain: "globalpdaireps.firebaseapp.com",
    projectId: "globalpdaireps",
    storageBucket: "globalpdaireps.firebasestorage.app",
    messagingSenderId: "104272378594",
    appId: "1:104272378594:web:ba6d46680ab419f474fcbb"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
    const title = (payload.notification && payload.notification.title) || 'SurpriseBox';
    const body = (payload.notification && payload.notification.body) || 'You have a new update!';
    self.registration.showNotification(title, { body });
});
