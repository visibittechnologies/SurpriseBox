using FirebaseAdmin;
using FirebaseAdmin.Messaging;
using Google.Apis.Auth.OAuth2;
using System;
using System.Configuration;
using System.IO;
using System.Threading.Tasks;
using System.Web.Hosting;

namespace SurpriseBox.Services
{
    public class FirebasePushService
    {
        private static readonly object _initLock = new object();
        private static bool _initialized = false;

        // Initialize FirebaseApp once using ServiceAccountKeyPath from Web.config
        private static void EnsureInitialized()
        {
            if (_initialized) return;
            lock (_initLock)
            {
                if (_initialized) return;
                var keyPath = ConfigurationManager.AppSettings["Firebase:ServiceAccountKeyPath"];
                if (string.IsNullOrEmpty(keyPath)) return;
                if (keyPath.StartsWith("~")) keyPath = HostingEnvironment.MapPath(keyPath);
                if (!File.Exists(keyPath)) return;

                if (FirebaseApp.DefaultInstance == null)
                {
                    FirebaseApp.Create(new AppOptions { Credential = GoogleCredential.FromFile(keyPath) });
                }
                _initialized = true;
            }
        }

        // Send a background push notification to a device FCM token
        public static async Task<bool> SendPushAsync(string fcmToken, string title, string body)
        {
            if (string.IsNullOrEmpty(fcmToken)) return false;
            EnsureInitialized();
            if (!_initialized) return false;

            var msg = new Message
            {
                Token = fcmToken,
                Notification = new Notification { Title = title, Body = body }
            };
            await FirebaseMessaging.DefaultInstance.SendAsync(msg);
            return true;
        }
    }
}
