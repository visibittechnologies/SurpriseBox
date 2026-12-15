using System.Web.Mvc;
using System.Web.Routing;
using SurpriseBox.Models;

namespace SurpriseBox.Controllers
{
    public class BaseController : Controller
    {
        protected override void OnActionExecuting(ActionExecutingContext filterContext)
        {
            bool skipAuth = filterContext.ActionDescriptor.IsDefined(typeof(AllowAnonymousAttribute), inherit: true)
                         || filterContext.ActionDescriptor.ControllerDescriptor.IsDefined(typeof(AllowAnonymousAttribute), inherit: true);

            bool isBot = filterContext.ActionDescriptor.ActionName == "IncomingSurprisesBox" && System.Text.RegularExpressions.Regex.IsMatch(filterContext.HttpContext.Request.UserAgent ?? "", "WhatsApp|facebookexternalhit|Instagram|Twitterbot|TelegramBot|LinkedInBot", System.Text.RegularExpressions.RegexOptions.IgnoreCase);

            if (!skipAuth && !isBot && !Helpers.RestoreSessionIfNeeded())
            {
                var rawUrl = filterContext.HttpContext.Request.RawUrl;
                filterContext.Result = new RedirectToRouteResult(
                    new RouteValueDictionary(new { controller = "Account", action = "Index", returnUrl = rawUrl })
                );
                return;
            }

            base.OnActionExecuting(filterContext);
        }
    }
}
