using System;
using System.Data;
using System.Globalization;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using System.Web;
using System.Web.Mvc;


namespace SurpriseBox.Controllers
{

    public class AccountController : Controller
    {

        public ActionResult Index(string returnUrl)
        {
            if (SurpriseBox.Models.Helpers.RestoreSessionIfNeeded())
            {
                if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
                    return Redirect(returnUrl);
                return RedirectToAction("Userdashboards", "Home");
            }

            if (!string.IsNullOrEmpty(returnUrl) && returnUrl.Contains("?"))
            {
                var qIdx = returnUrl.IndexOf('?');
                var qs = HttpUtility.ParseQueryString(returnUrl.Substring(qIdx));
                var fromName = (qs["from"] ?? "").Trim();
                if (!string.IsNullOrEmpty(fromName))
                {
                    ViewBag.OgTitle = fromName + " sent you a Mystery Box!";
                    ViewBag.OgDescription = "Open this mystery box, send your anonymous surprise back & unlock 9 secrets together!";
                }
            }

            return View();
        }

        public ActionResult Login(string returnUrl)
        {
            if (SurpriseBox.Models.Helpers.RestoreSessionIfNeeded())
            {
                if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
                    return Redirect(returnUrl);
                return RedirectToAction("Userdashboards", "Home");
            }

            return View();
        }

        public ActionResult SignUp()
        {
            return View();
        }

        public ActionResult Logout()
        {
            SurpriseBox.Models.Helpers.ClearUserSession();
            return RedirectToAction("Index", "Account", new { loggedOut = 1 });
        }

        #region Google Login & Profile Save
        [HttpPost]
        public async System.Threading.Tasks.Task<ActionResult> GoogleLogin(string credential)
        {
            if (string.IsNullOrEmpty(credential))
                return Json(new { success = false, message = "Missing Google token." });

            try
            {
                var clientId = System.Configuration.ConfigurationManager.AppSettings["GoogleClientId"];
                var settings = new Google.Apis.Auth.GoogleJsonWebSignature.ValidationSettings
                {
                    Audience = new[] { clientId }
                };

                var payload = await Google.Apis.Auth.GoogleJsonWebSignature.ValidateAsync(credential, settings);

                // Generate one-way anonymous seed from Google Subject ID and save only anon_hash in DB
                string anonSeed;
                using (var sha = System.Security.Cryptography.SHA256.Create())
                {
                    var bytes = sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(payload.Subject ?? ""));
                    anonSeed = BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
                    Session["AnonSeed"] = anonSeed;
                }
                var dt = SurpriseBox.BAL.Account.SaveAnonUser(anonSeed);
                if (dt.Rows.Count > 0 && dt.Columns.Contains("gender"))
                    Session["UserGender"] = dt.Rows[0]["gender"]?.ToString() ?? "";

                // Save in Session + persistent Auth Cookie (30 days)
                SurpriseBox.Models.Helpers.SetUserSession(anonSeed, payload.Name, payload.Email, payload.Picture);

                return Json(new { success = true, redirectUrl = Url.Action("Userdashboards", "Home") });
            }
            catch (System.Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "AccountController/GoogleLogin");
                return Json(new { success = false, message = ex.Message });
            }
        }

        [HttpPost]
        public ActionResult SaveUserProfile(SurpriseBox.Models.GoogleUserProfileModel model)
        {
            if (Session["UserEmail"] == null)
                return Json(new { success = false, message = "Session expired. Please login with Google." });

            if (!ModelState.IsValid)
            {
                var firstError = ModelState.Values
                    .SelectMany(v => v.Errors)
                    .Select(e => e.ErrorMessage)
                    .FirstOrDefault() ?? "Invalid input.";
                return Json(new { success = false, message = firstError });
            }

            try
            {
                // Update display info in Session only (zero SQL Server writes)
                if (!string.IsNullOrWhiteSpace(model.FullName))
                    Session["UserName"] = model.FullName;
                if (!string.IsNullOrWhiteSpace(model.MobileNumber))
                    Session["UserMobile"] = model.MobileNumber;

                return Json(new { success = true, redirectUrl = Url.Action("Userdashboards", "Home") });
            }
            catch (System.Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "AccountController/SaveUserProfile");
                return Json(new { success = false, message = ex.Message });
            }
        }
        #endregion
    }
}