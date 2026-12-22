using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.Mvc;

namespace SurpriseBox.Controllers
{
    public class HomeController : BaseController
    {
        public ActionResult Index()
        {
            return View();
        }

        public ActionResult About()
        {
            ViewBag.Message = "Your application description page.";

            return View();
        }

        public ActionResult Contact()
        {
            ViewBag.Message = "Your contact page.";

            return View();
        }
        public ActionResult Userdashboards()
        {
            return View();
        }
        public ActionResult CreateSurpriBox()
        {
            return View();
        }
        [AllowAnonymous]
        public ActionResult IncomingSurprisesBox()
        {
            var fromName = (Request.QueryString["from"] ?? "").Trim();
            if (!string.IsNullOrEmpty(fromName))
            {
                ViewBag.OgTitle = fromName + " sent you a Mystery Box!";
                ViewBag.OgDescription = "Open this mystery box, send your anonymous surprise back & unlock 9 secrets together!";
            }
            return View();
        }
       
        public ActionResult UnlockAnimation()
        {
            return View();
        }

        public ActionResult AddContribution()
        {
            return View();
        }

        public ActionResult Profile()
        {
            if (Session["UserGender"] == null && Session["AnonSeed"] is string anonHash && !string.IsNullOrEmpty(anonHash))
            {
                var dt = BAL.Account.SaveAnonUser(anonHash);
                if (dt.Rows.Count > 0 && dt.Columns.Contains("gender"))
                    Session["UserGender"] = dt.Rows[0]["gender"]?.ToString() ?? "";
            }
            return View();
        }

        public ActionResult Outbox()
        {
            return View();
        }

        [HttpPost]
        public ActionResult UpdateGender(string gender)
        {
            var allowed = new HashSet<string> { "Male", "Female", "Other", "Prefer not to say" };
            if (string.IsNullOrEmpty(gender) || !allowed.Contains(gender))
                return Json(new { success = false, message = "Invalid gender." });

            var anonHash = Session["AnonSeed"] as string;
            if (string.IsNullOrEmpty(anonHash))
                return Json(new { success = false, message = "Session expired." });

            BAL.Account.SaveAnonUser(anonHash, gender);
            Session["UserGender"] = gender;
            return Json(new { success = true });
        }

        #region SurpriseBox API Endpoints (BAL -> proc_box_manager + SignalR)
        // Shared guard to enforce max encrypted payload length on CreateBox and JoinBox
        private bool IsEncryptedPayloadExceedingLimit(string encryptedRef)
        {
            return !string.IsNullOrEmpty(encryptedRef) && encryptedRef.Length > 2048;
        }

        // Create a new 12-slot SurpriseBox with Slot 1
        [HttpPost]
        public ActionResult CreateBox(string boxCode, string itemType, string encryptedRef, string iv)
        {
            try
            {
                // Enforce max encrypted payload length
                if (IsEncryptedPayloadExceedingLimit(encryptedRef))
                    return Json(new { success = false, message = "Message exceeds maximum allowed length." });

                // Read anonymous user hash from Session
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                var dt = SurpriseBox.BAL.BoxManager.CreateBox(boxCode, anonHash, itemType, encryptedRef, iv);

                return Json(new { success = true, boxCode = boxCode, count = 1, status = "LOCKED" });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/CreateBox");
                return Json(new { success = false, message = ex.Message });
            }
        }

        // Join a box, add encrypted reply, and broadcast live SignalR progress
        [HttpPost]
        public ActionResult JoinBox(string boxCode, string itemType, string encryptedRef, string iv)
        {
            try
            {
                // Enforce max encrypted payload length
                if (IsEncryptedPayloadExceedingLimit(encryptedRef))
                    return Json(new { success = false, message = "Message exceeds maximum allowed length." });

                // Read anonymous user hash from Session
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                var dt = SurpriseBox.BAL.BoxManager.JoinBox(boxCode, anonHash, itemType, encryptedRef, iv);
                if (dt == null || dt.Rows.Count == 0)
                    return Json(new { success = false, message = "Box not found." });

                var resultCode = dt.Rows[0]["result_code"].ToString();
                var count = Convert.ToInt32(dt.Rows[0]["participant_count"]);
                var status = dt.Rows[0]["status"].ToString();

                if (resultCode == "OK")
                {
                    // Broadcast live X/9 progress or 9/9 unlock via SignalR and send named notification
                    var actorName = (Session["UserName"] as string ?? "").Trim();
                    if (string.IsNullOrEmpty(actorName)) actorName = "A friend";
                    var notifTitle = "New Mystery Reply!";
                    var notifMsg = actorName + " sent a reply to your Mystery Box.";
                    SurpriseBox.BAL.NotificationManager.SaveNotification("", boxCode, notifTitle, notifMsg);
                    var fcmToken = SurpriseBox.BAL.NotificationManager.GetCreatorFcmTokenByBox(boxCode);
                    if (!string.IsNullOrEmpty(fcmToken))
                        System.Threading.Tasks.Task.Run(() => SurpriseBox.Services.FirebasePushService.SendPushAsync(fcmToken, notifTitle, notifMsg));
                    var hub = Microsoft.AspNet.SignalR.GlobalHost.ConnectionManager.GetHubContext<SurpriseBox.Hubs.SurpriseBoxHub>();
                    hub.Clients.Group(boxCode).boxProgressUpdated(boxCode, count);
                    hub.Clients.Group(boxCode).notificationReceived(boxCode, notifTitle, notifMsg);
                    if (status == "UNLOCKED")
                        hub.Clients.Group(boxCode).boxUnlocked(boxCode);
                }

                return Json(new { success = resultCode == "OK", resultCode = resultCode, count = count, status = status });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/JoinBox");
                return Json(new { success = false, message = ex.Message });
            }
        }

        // Get box status and shuffled friend items when unlocked
        [HttpGet]
        public ActionResult GetBoxStatus(string boxCode)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                var ds = SurpriseBox.BAL.BoxManager.GetBoxStatusAndItems(boxCode, anonHash);
                if (ds == null || ds.Tables.Count == 0 || ds.Tables[0].Rows.Count == 0)
                    return Json(new { success = false, message = "Box not found." }, JsonRequestBehavior.AllowGet);

                var row = ds.Tables[0].Rows[0];
                var status = row["status"].ToString();
                bool hasContributed = row.Table.Columns.Contains("has_contributed") && Convert.ToBoolean(row["has_contributed"]);
                bool hasViewed = row.Table.Columns.Contains("has_viewed") && Convert.ToBoolean(row["has_viewed"]);
                bool isExpired = status == "EXPIRED" || hasViewed;

                var items = new List<object>();
                if (!isExpired && ds.Tables.Count > 1)
                {
                    foreach (System.Data.DataRow r in ds.Tables[1].Rows)
                    {
                        items.Add(new { itemType = r["item_type"].ToString(), encryptedRef = r["encrypted_ref"].ToString(), iv = r["iv"].ToString() });
                    }
                }

                return Json(new
                {
                    success = true,
                    boxCode = row["box_code"].ToString(),
                    count = Convert.ToInt32(row["participant_count"]),
                    status = status,
                    hasContributed = hasContributed,
                    hasViewed = hasViewed,
                    expired = isExpired,
                    items = items
                }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/GetBoxStatus");
                return Json(new { success = false, message = ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }

        // Mark box as viewed once by current user and promote Next Queue
        [HttpPost]
        public ActionResult MarkBoxViewed(string boxCode)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash) || string.IsNullOrEmpty(boxCode))
                    return Json(new { success = false });

                var actorName = (Session["UserName"] as string ?? "").Trim();
                if (string.IsNullOrEmpty(actorName)) actorName = "A friend";
                var openTitle = "Mystery Box Opened!";
                var openMsg = actorName + " opened and viewed your Mystery Box!";
                var tokenDt = SurpriseBox.BAL.NotificationManager.NotifyBoxOthers(anonHash, boxCode, openTitle, openMsg);
                if (tokenDt != null && tokenDt.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow tr in tokenDt.Rows)
                    {
                        var tok = tr["fcm_token"]?.ToString();
                        if (!string.IsNullOrEmpty(tok))
                            System.Threading.Tasks.Task.Run(() => SurpriseBox.Services.FirebasePushService.SendPushAsync(tok, openTitle, openMsg));
                    }
                }
                var hub = Microsoft.AspNet.SignalR.GlobalHost.ConnectionManager.GetHubContext<SurpriseBox.Hubs.SurpriseBoxHub>();
                hub.Clients.Group(boxCode).notificationReceived(boxCode, openTitle, openMsg);

                SurpriseBox.BAL.BoxManager.MarkBoxViewed(boxCode, anonHash);
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/MarkBoxViewed");
                return Json(new { success = false, message = ex.Message });
            }
        }

        // Get all active and queued boxes for current user's Inbox & Outbox
        [HttpGet]
        public ActionResult GetMyBoxes()
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash))
                    return Json(new { success = false, boxes = new List<object>() }, JsonRequestBehavior.AllowGet);

                var ds = SurpriseBox.BAL.BoxManager.GetMyBoxes(anonHash);
                var boxes = new List<object>();
                var expiredBoxCodes = new List<string>();
                if (ds != null && ds.Tables.Count > 0)
                {
                    foreach (System.Data.DataRow r in ds.Tables[0].Rows)
                    {
                        boxes.Add(new
                        {
                            boxCode = r["box_code"].ToString(),
                            count = Convert.ToInt32(r["participant_count"]),
                            status = r["status"].ToString(),
                            hasViewed = r.Table.Columns.Contains("has_viewed") && Convert.ToBoolean(r["has_viewed"]),
                            hasReplied = r.Table.Columns.Contains("has_replied") && Convert.ToBoolean(r["has_replied"]),
                            inboxState = r.Table.Columns.Contains("inbox_state") ? r["inbox_state"].ToString() : "ACTIVE",
                            claimedByName = r.Table.Columns.Contains("claimed_by_name") ? (r["claimed_by_name"]?.ToString() ?? "") : "",
                            boxRole = r.Table.Columns.Contains("box_role") ? r["box_role"].ToString() : "INBOX"
                        });
                    }
                    if (ds.Tables.Count > 1)
                    {
                        foreach (System.Data.DataRow r in ds.Tables[1].Rows)
                            expiredBoxCodes.Add(r["box_code"].ToString());
                    }
                    if (ds.Tables.Count > 2 && ds.Tables[2].Rows.Count > 0)
                    {
                        var driveIds = new List<string>();
                        foreach (System.Data.DataRow r in ds.Tables[2].Rows)
                            driveIds.Add(r["drive_file_id"].ToString());
                        var userId = System.Configuration.ConfigurationManager.AppSettings["GoogleDriveUserId"] ?? "surprisebox";
                        System.Threading.Tasks.Task.Run(async () =>
                        {
                            var driveService = new SurpriseBox.Services.GoogleDriveService();
                            foreach (var id in driveIds)
                            {
                                try { await driveService.DeleteFileAsync(id, userId); } catch { }
                            }
                        });
                    }
                }
                return Json(new { success = true, boxes = boxes, expiredBoxCodes = expiredBoxCodes }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/GetMyBoxes");
                return Json(new { success = false, boxes = new List<object>(), message = ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }

        // Upload client-encrypted media blob to Google Drive and save metadata
        [HttpPost]
        public async System.Threading.Tasks.Task<ActionResult> UploadMediaToDrive(string boxCode, string fileName, string mimeType, string iv)
        {
            try
            {
                // Validate file presence, safe media MIME type, and 25 MB size limit
                if (Request.Files.Count == 0 || string.IsNullOrWhiteSpace(boxCode)) return Json(new { success = false, message = "No file or box code provided." });
                var mime = (mimeType ?? "").Trim().ToLowerInvariant();
                bool isSafeMedia = string.IsNullOrEmpty(mime) || mime == "application/octet-stream"
                    || ((mime.StartsWith("image/") || mime.StartsWith("audio/")) && !mime.Contains("svg"));
                if (!isSafeMedia) return Json(new { success = false, message = "Unsupported media format." });

                var file = Request.Files[0];
                long maxBytes = Convert.ToInt64(System.Configuration.ConfigurationManager.AppSettings["MaxMediaSizeBytes"] ?? "26214400");
                if (file.ContentLength > maxBytes) return Json(new { success = false, message = "File exceeds 25 MB limit." });

                // Upload encrypted blob to Google Drive folder
                var folderName = System.Configuration.ConfigurationManager.AppSettings["GoogleDriveFolderName"] ?? "SurpriseBox-Media";
                var userId = System.Configuration.ConfigurationManager.AppSettings["GoogleDriveUserId"] ?? "surprisebox";
                var driveService = new SurpriseBox.Services.GoogleDriveService();
                var (driveFileId, webViewLink) = await driveService.UploadFileAsync(file.InputStream, fileName ?? file.FileName, mimeType ?? "application/octet-stream", folderName, userId);

                if (string.IsNullOrEmpty(driveFileId))
                    return Json(new { success = false, message = "Google Drive not authorized. Visit /GoogleDrive/Authorize first." });

                var anonHash = (Session["AnonSeed"] as string) ?? "";
                SurpriseBox.BAL.BoxManager.SaveMediaBlob(boxCode, anonHash, fileName ?? file.FileName, mimeType ?? file.ContentType, file.ContentLength, driveFileId, webViewLink, driveFileId, iv ?? "");

                return Json(new { success = true, driveFileId = driveFileId, webViewLink = webViewLink });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/UploadMediaToDrive");
                return Json(new { success = false, message = ex.Message });
            }
        }

        // Download encrypted media blob from Google Drive by fileId
        [HttpGet]
        public async System.Threading.Tasks.Task<ActionResult> DownloadMediaFromDrive(string driveFileId)
        {
            try
            {
                if (string.IsNullOrEmpty(driveFileId)) return HttpNotFound();
                var userId = System.Configuration.ConfigurationManager.AppSettings["GoogleDriveUserId"] ?? "surprisebox";
                var driveService = new SurpriseBox.Services.GoogleDriveService();
                var stream = await driveService.DownloadFileAsync(driveFileId, userId);
                if (stream == null) return HttpNotFound();
                return File(stream, "application/octet-stream");
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/DownloadMediaFromDrive");
                return HttpNotFound();
            }
        }

        // Get encrypted media blob metadata for an unlocked box
        [HttpGet]
        public ActionResult GetMediaBlobsByBox(string boxCode)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                var dt = SurpriseBox.BAL.BoxManager.GetMediaBlobsByBox(boxCode, anonHash);
                var blobs = new List<object>();
                if (dt != null)
                {
                    foreach (System.Data.DataRow r in dt.Rows)
                    {
                        blobs.Add(new
                        {
                            fileName = r["file_name"].ToString(),
                            mimeType = r["mime_type"].ToString(),
                            driveFileId = r["drive_file_id"].ToString(),
                            iv = r["iv"].ToString()
                        });
                    }
                }
                return Json(new { success = true, blobs = blobs }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/GetMediaBlobsByBox");
                return Json(new { success = false, blobs = new List<object>() }, JsonRequestBehavior.AllowGet);
            }
        }
        // Claim a box link (1-user-per-link; adds to Receiver Inbox)
        [HttpPost]
        public ActionResult ClaimBox(string boxCode)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash) || string.IsNullOrEmpty(boxCode))
                    return Json(new { success = false, resultCode = "INVALID" });

                var rawActorName = (Session["UserName"] as string ?? "").Trim();
                if (rawActorName.Length > 100) rawActorName = rawActorName.Substring(0, 100);
                var dt = SurpriseBox.BAL.BoxManager.ClaimBox(boxCode, anonHash, rawActorName);
                var resultCode = (dt != null && dt.Rows.Count > 0) ? dt.Rows[0]["result_code"].ToString() : "ERROR";
                if (resultCode == "OK")
                {
                    var actorName = string.IsNullOrEmpty(rawActorName) ? "Someone" : rawActorName;
                    var claimTitle = "Mystery Box Claimed!";
                    var claimMsg = actorName + " claimed your Mystery Box.";
                    SurpriseBox.BAL.NotificationManager.SaveNotification("", boxCode, claimTitle, claimMsg);
                    var fcmToken = SurpriseBox.BAL.NotificationManager.GetCreatorFcmTokenByBox(boxCode);
                    if (!string.IsNullOrEmpty(fcmToken))
                        System.Threading.Tasks.Task.Run(() => SurpriseBox.Services.FirebasePushService.SendPushAsync(fcmToken, claimTitle, claimMsg));
                    var hub = Microsoft.AspNet.SignalR.GlobalHost.ConnectionManager.GetHubContext<SurpriseBox.Hubs.SurpriseBoxHub>();
                    hub.Clients.Group(boxCode).boxClaimed(boxCode);
                    hub.Clients.Group(boxCode).notificationReceived(boxCode, claimTitle, claimMsg);
                }
                return Json(new { success = resultCode == "OK", resultCode = resultCode });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/ClaimBox");
                return Json(new { success = false, message = ex.Message });
            }
        }
        #endregion
       
    }
}