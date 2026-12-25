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

            bool isAuthenticated = Helpers.RestoreSessionIfNeeded();

            if (!skipAuth && !isAuthenticated)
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
