using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.Mvc;
using System.Web.Routing;

namespace SurpriseBox
{
    public class RouteConfig
    {
        public static void RegisterRoutes(RouteCollection routes)
        {
            routes.IgnoreRoute("{resource}.axd/{*pathInfo}");

            routes.MapRoute(
                name: "ShortBox",
                url: "b/{box}",
                defaults: new { controller = "Home", action = "IncomingSurprisesBox" }
            );

            routes.MapRoute(
                name: "HomeShort",
                url: "{action}/{id}",
                defaults: new { controller = "Home", id = UrlParameter.Optional },
                constraints: new { action = "Userdashboards|CreateSurpriBox|IncomingSurprisesBox|AddContribution|UnlockAnimation|Profile" }
            );

            routes.MapRoute(
                name: "Default",
                url: "{controller}/{action}/{id}",
                defaults: new { controller = "Account", action = "Index", id = UrlParameter.Optional }
            );
        }
    }
}
