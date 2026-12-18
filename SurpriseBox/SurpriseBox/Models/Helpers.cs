using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web;
using System.Web.Mvc;
using System.Web.Security;
using Newtonsoft.Json;

namespace SurpriseBox.Models
{
    public static class Helpers
    {
        private const string AuthCookieName = "SurpriseBoxAuth";
        private const string AuthCookiePurpose = "SurpriseBoxAuthCookie";

        public static void SetUserSession(string anonSeed, string name, string email, string picture)
        {
            var ctx = HttpContext.Current;
            if (ctx == null) return;

            ctx.Session["AnonSeed"] = anonSeed;
            ctx.Session["UserName"] = name;
            ctx.Session["UserEmail"] = email;
            ctx.Session["UserPicture"] = picture;

            var payloadJson = JsonConvert.SerializeObject(new Dictionary<string, string>
            {
                ["AnonSeed"] = anonSeed ?? "",
                ["UserName"] = name ?? "",
                ["UserEmail"] = email ?? "",
                ["UserPicture"] = picture ?? ""
            });
            var protectedBytes = MachineKey.Protect(Encoding.UTF8.GetBytes(payloadJson), AuthCookiePurpose);

            var cookie = new HttpCookie(AuthCookieName, Convert.ToBase64String(protectedBytes))
            {
                HttpOnly = true,
                Expires = DateTime.Now.AddDays(30)
            };
            ctx.Response.Cookies.Add(cookie);
        }

        public static bool RestoreSessionIfNeeded()
        {
            var ctx = HttpContext.Current;
            if (ctx == null) return false;

            if (ctx.Session["UserEmail"] != null && ctx.Session["AnonSeed"] != null)
                return true;

            var cookie = ctx.Request.Cookies[AuthCookieName];
            if (cookie == null || string.IsNullOrEmpty(cookie.Value))
                return false;

            try
            {
                var unprotectedBytes = MachineKey.Unprotect(Convert.FromBase64String(cookie.Value), AuthCookiePurpose);
                if (unprotectedBytes == null) return false;

                var data = JsonConvert.DeserializeObject<Dictionary<string, string>>(Encoding.UTF8.GetString(unprotectedBytes));
                if (data == null || !data.TryGetValue("UserEmail", out var email) || string.IsNullOrEmpty(email)
                    || !data.TryGetValue("AnonSeed", out var anonSeed) || string.IsNullOrEmpty(anonSeed))
                    return false;

                ctx.Session["AnonSeed"] = anonSeed;
                ctx.Session["UserName"] = data.ContainsKey("UserName") ? data["UserName"] : "";
                ctx.Session["UserEmail"] = email;
                ctx.Session["UserPicture"] = data.ContainsKey("UserPicture") ? data["UserPicture"] : "";
                return true;
            }
            catch
            {
                return false;
            }
        }

        public static void ClearUserSession()
        {
            var ctx = HttpContext.Current;
            if (ctx == null) return;

            ctx.Session.Clear();
            ctx.Session.Abandon();

            if (ctx.Request.Cookies[AuthCookieName] != null)
            {
                ctx.Response.Cookies.Add(new HttpCookie(AuthCookieName)
                {
                    Expires = DateTime.Now.AddDays(-1)
                });
            }
        }

        public static string GenerateSlug(string title)
        {
            if (string.IsNullOrWhiteSpace(title))
                return string.Empty;

            string slug = title.ToLowerInvariant();
            slug = Regex.Replace(slug, @"[^\w\s-]", "");
            slug = Regex.Replace(slug, @"[\s-]+", " ").Trim();
            slug = slug.Replace(" ", "-");

            return slug;
        }
  
    }

    public static class UrlHelperExtensions
    {
        public static string VersionedContent(this UrlHelper url, string path)
        {
            if (string.IsNullOrEmpty(path)) return path;
            try
            {
                var physicalPath = HttpContext.Current?.Server.MapPath(path);
                var version = (physicalPath != null && File.Exists(physicalPath))
                    ? File.GetLastWriteTimeUtc(physicalPath).Ticks.ToString()
                    : DateTime.UtcNow.Ticks.ToString();
                return url.Content(path) + "?v=" + version;
            }
            catch
            {
                return url.Content(path) + "?v=" + DateTime.UtcNow.Ticks;
            }
        }
    }
}
