using System;
using System.Configuration;
using System.Threading.Tasks;
using System.Web.Mvc;
using SurpriseBox.Services;

namespace SurpriseBox.Controllers
{
    public class GoogleDriveController : BaseController
    {
        private readonly GoogleDriveService _driveService = new GoogleDriveService();

        // Redirect to Google Drive OAuth consent screen
        public ActionResult Authorize()
        {
            string state = Guid.NewGuid().ToString("N");
            Session["GoogleOAuthState"] = state;
            string redirectUri = ConfigurationManager.AppSettings["GoogleDriveRedirectUri"];
            return Redirect(_driveService.GetAuthorizationUrl(state, redirectUri));
        }

        // Handle Google Drive OAuth callback and store refresh token
        public async Task<ActionResult> Callback(string code, string state, string error)
        {
            if (!string.IsNullOrEmpty(error)) return Content("Google Authorization Error: " + error);
            if (string.IsNullOrWhiteSpace(code)) return Content("Google authorization code was not received.");
            var expectedState = Session["GoogleOAuthState"] as string;
            if (string.IsNullOrEmpty(expectedState) || !string.Equals(expectedState, state, StringComparison.Ordinal))
                return Content("Invalid OAuth state.");

            string redirectUri = ConfigurationManager.AppSettings["GoogleDriveRedirectUri"];
            string userId = ConfigurationManager.AppSettings["GoogleDriveUserId"] ?? "surprisebox";
            var service = await _driveService.ExchangeCodeAsync(code, userId, redirectUri);
            if (service == null) return Content("Google Drive authorization failed.");

            Session["GoogleDriveAuthorized"] = true;
            return Content("Google Drive Authorization Successful!");
        }

        // List files in Google Drive (admin/debug check)
        public async Task<ActionResult> Index()
        {
            string userId = ConfigurationManager.AppSettings["GoogleDriveUserId"] ?? "surprisebox";
            var service = await _driveService.GetDriveService(userId);
            if (service == null) return RedirectToAction("Authorize");

            var req = service.Files.List();
            req.PageSize = 20;
            req.Fields = "files(id,name,mimeType)";
            var result = await req.ExecuteAsync();
            return Json(result.Files, JsonRequestBehavior.AllowGet);
        }
    }
}
