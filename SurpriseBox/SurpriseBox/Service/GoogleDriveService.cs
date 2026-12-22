using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Auth.OAuth2.Responses;
using Google.Apis.Download;
using Google.Apis.Drive.v3;
using Google.Apis.Services;
using Google.Apis.Util.Store;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace SurpriseBox.Services
{
    public class GoogleDriveService
    {
        private readonly string[] Scopes = { DriveService.Scope.Drive };
        private const string ApplicationName = "SurpriseBox";
        private static readonly ConcurrentDictionary<string, string> _folderIdCache = new ConcurrentDictionary<string, string>();
        private static readonly ConcurrentDictionary<string, DriveService> _serviceCache = new ConcurrentDictionary<string, DriveService>();
        private static readonly SemaphoreSlim _authLock = new SemaphoreSlim(1, 1);

        // Get path to Google OAuth credentials.json
        private string CredentialsPath => Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "credentials.json");

        // Get path to GoogleDriveTokens folder
        private string TokenFolderPath => Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "GoogleDriveTokens");

        // Build Google Drive OAuth authorization URL
        public string GetAuthorizationUrl(string state, string redirectUri)
        {
            using (var stream = new FileStream(CredentialsPath, FileMode.Open, FileAccess.Read))
            {
                var secrets = GoogleClientSecrets.FromStream(stream).Secrets;
                var flow = new GoogleAuthorizationCodeFlow(new GoogleAuthorizationCodeFlow.Initializer
                {
                    ClientSecrets = secrets,
                    Scopes = Scopes,
                    DataStore = new FileDataStore(TokenFolderPath, true)
                });
                var request = flow.CreateAuthorizationCodeRequest(redirectUri) as Google.Apis.Auth.OAuth2.Requests.GoogleAuthorizationCodeRequestUrl;
                request.AccessType = "offline";
                request.Prompt = "consent";
                request.State = state;
                return request.Build().ToString();
            }
        }

        // Exchange OAuth authorization code for DriveService and store refresh token
        public async Task<DriveService> ExchangeCodeAsync(string code, string userId, string redirectUri)
        {
            using (var stream = new FileStream(CredentialsPath, FileMode.Open, FileAccess.Read))
            {
                var secrets = GoogleClientSecrets.FromStream(stream).Secrets;
                var flow = new GoogleAuthorizationCodeFlow(new GoogleAuthorizationCodeFlow.Initializer
                {
                    ClientSecrets = secrets,
                    Scopes = Scopes,
                    DataStore = new FileDataStore(TokenFolderPath, true)
                });
                TokenResponse token = await flow.ExchangeCodeForTokenAsync(userId, code, redirectUri, CancellationToken.None);
                if (string.IsNullOrEmpty(token.RefreshToken))
                    throw new Exception("Refresh token not received.");

                var credential = new UserCredential(flow, userId, token);
                var service = new DriveService(new BaseClientService.Initializer { HttpClientInitializer = credential, ApplicationName = ApplicationName });
                _serviceCache[userId] = service;
                return service;
            }
        }

        // Get cached or refreshed DriveService instance for userId
        public async Task<DriveService> GetDriveService(string userId)
        {
            if (_serviceCache.TryGetValue(userId, out var cached)) return cached;

            await _authLock.WaitAsync();
            try
            {
                if (_serviceCache.TryGetValue(userId, out cached)) return cached;
                if (!File.Exists(CredentialsPath)) return null;

                using (var stream = new FileStream(CredentialsPath, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    var secrets = GoogleClientSecrets.FromStream(stream).Secrets;
                    var flow = new GoogleAuthorizationCodeFlow(new GoogleAuthorizationCodeFlow.Initializer
                    {
                        ClientSecrets = secrets,
                        Scopes = Scopes,
                        DataStore = new FileDataStore(TokenFolderPath, true)
                    });
                    var token = await flow.LoadTokenAsync(userId, CancellationToken.None);
                    if (token == null || string.IsNullOrEmpty(token.RefreshToken)) return null;

                    var credential = new UserCredential(flow, userId, token);
                    if (credential.Token.IsExpired(Google.Apis.Util.SystemClock.Default))
                    {
                        if (!await credential.RefreshTokenAsync(CancellationToken.None)) return null;
                    }

                    var service = new DriveService(new BaseClientService.Initializer { HttpClientInitializer = credential, ApplicationName = ApplicationName });
                    _serviceCache[userId] = service;
                    return service;
                }
            }
            finally { _authLock.Release(); }
        }

        // Get existing folder ID or create a new folder in Google Drive
        public async Task<string> GetOrCreateFolderAsync(string folderName, string userId)
        {
            string cacheKey = $"{userId}|{folderName}";
            if (_folderIdCache.TryGetValue(cacheKey, out var cachedId)) return cachedId;

            var service = await GetDriveService(userId);
            if (service == null) return null;

            var req = service.Files.List();
            req.Q = $"name = '{folderName.Replace("'", "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
            req.Spaces = "drive";
            req.Fields = "files(id)";
            req.PageSize = 1;
            var res = await req.ExecuteAsync();

            string folderId;
            if (res.Files != null && res.Files.Count > 0)
            {
                folderId = res.Files[0].Id;
            }
            else
            {
                var meta = new Google.Apis.Drive.v3.Data.File { Name = folderName, MimeType = "application/vnd.google-apps.folder" };
                var created = await service.Files.Create(meta).ExecuteAsync();
                folderId = created.Id;
            }

            _folderIdCache[cacheKey] = folderId;
            return folderId;
        }

        // Upload encrypted media stream to Google Drive folder and return fileId + webViewLink
        public async Task<(string fileId, string webViewLink)> UploadFileAsync(Stream fileStream, string fileName, string contentType, string folderName, string userId)
        {
            var service = await GetDriveService(userId);
            if (service == null) return (null, null);

            string folderId = await GetOrCreateFolderAsync(folderName, userId);
            if (string.IsNullOrEmpty(folderId)) return (null, null);

            var driveFile = new Google.Apis.Drive.v3.Data.File { Name = fileName, Parents = new List<string> { folderId } };
            var upload = service.Files.Create(driveFile, fileStream, contentType);
            upload.Fields = "id,webViewLink";
            await upload.UploadAsync();

            if (upload.ResponseBody == null) return (null, null);
            return (upload.ResponseBody.Id, upload.ResponseBody.WebViewLink);
        }

        // Download encrypted media stream from Google Drive by fileId
        public async Task<MemoryStream> DownloadFileAsync(string fileId, string userId)
        {
            var service = await GetDriveService(userId);
            if (service == null) return null;

            var stream = new MemoryStream();
            var progress = await service.Files.Get(fileId).DownloadAsync(stream);
            if (progress.Status != DownloadStatus.Completed)
            {
                stream.Dispose();
                return null;
            }
            stream.Position = 0;
            return stream;
        }

        // Delete encrypted media file from Google Drive by fileId
        public async Task<bool> DeleteFileAsync(string fileId, string userId)
        {
            if (string.IsNullOrEmpty(fileId)) return false;
            var service = await GetDriveService(userId);
            if (service == null) return false;
            await service.Files.Delete(fileId).ExecuteAsync();
            return true;
        }
    }
}
