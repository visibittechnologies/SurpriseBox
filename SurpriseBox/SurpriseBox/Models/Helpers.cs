using System;
using System.Text.RegularExpressions;
using System.Web;

namespace SurpriseBox.Models
{
    public static class Helpers
    {
        private const string AuthCookieName = "SurpriseBoxAuth";

        public static void SetUserSession(string anonSeed, string name, string email, string picture)
        {
            var ctx = HttpContext.Current;
            if (ctx == null) return;

            ctx.Session["AnonSeed"] = anonSeed;
            ctx.Session["UserName"] = name;
            ctx.Session["UserEmail"] = email;
            ctx.Session["UserPicture"] = picture;

            var cookie = new HttpCookie(AuthCookieName)
            {
                HttpOnly = true,
                Expires = DateTime.Now.AddDays(30)
            };
            cookie.Values["AnonSeed"] = anonSeed ?? "";
            cookie.Values["UserName"] = name ?? "";
            cookie.Values["UserEmail"] = email ?? "";
            cookie.Values["UserPicture"] = picture ?? "";
            ctx.Response.Cookies.Add(cookie);
        }

        public static bool RestoreSessionIfNeeded()
        {
            var ctx = HttpContext.Current;
            if (ctx == null) return false;

            if (ctx.Session["UserEmail"] != null && ctx.Session["AnonSeed"] != null)
                return true;

            var cookie = ctx.Request.Cookies[AuthCookieName];
            if (cookie == null || string.IsNullOrEmpty(cookie.Values["UserEmail"]))
                return false;

            ctx.Session["AnonSeed"] = cookie.Values["AnonSeed"];
            ctx.Session["UserName"] = cookie.Values["UserName"];
            ctx.Session["UserEmail"] = cookie.Values["UserEmail"];
            ctx.Session["UserPicture"] = cookie.Values["UserPicture"];
            return true;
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
}
