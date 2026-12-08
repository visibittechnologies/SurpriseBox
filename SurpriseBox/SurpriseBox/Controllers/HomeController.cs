using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;
using System.Web.Mvc;

namespace SurpriseBox.Controllers
{
    public class HomeController : Controller
    {
        protected override void OnActionExecuting(ActionExecutingContext filterContext)
        {
            if (Session["UserEmail"] == null)
            {
                var rawUrl = filterContext.HttpContext.Request.RawUrl;
                filterContext.Result = new RedirectToRouteResult(
                    new System.Web.Routing.RouteValueDictionary(new { controller = "Account", action = "Index", returnUrl = rawUrl })
                );
                return;
            }
            base.OnActionExecuting(filterContext);
        }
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
        public ActionResult IncomingSurprisesBox()
        {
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
            return View();
        }

        #region SurpriseBox API Endpoints (BAL -> proc_box_manager + SignalR)
        [HttpPost]
        public ActionResult CreateBox(string boxCode, string itemType, string encryptedRef, string iv)
        {
            try
            {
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

        [HttpPost]
        public ActionResult JoinBox(string boxCode, string itemType, string encryptedRef, string iv)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                var dt = SurpriseBox.BAL.BoxManager.JoinBox(boxCode, anonHash, itemType, encryptedRef, iv);
                if (dt == null || dt.Rows.Count == 0)
                    return Json(new { success = false, message = "Box not found." });

                var resultCode = dt.Rows[0]["result_code"].ToString();
                var count = Convert.ToInt32(dt.Rows[0]["participant_count"]);
                var status = dt.Rows[0]["status"].ToString();

                // Broadcast live X/12 progress or 12/12 unlock via SignalR
                var hub = Microsoft.AspNet.SignalR.GlobalHost.ConnectionManager.GetHubContext<SurpriseBox.Hubs.SurpriseBoxHub>();
                hub.Clients.Group(boxCode).boxProgressUpdated(boxCode, count);
                if (status == "UNLOCKED")
                    hub.Clients.Group(boxCode).boxUnlocked(boxCode);

                return Json(new { success = resultCode == "OK", resultCode = resultCode, count = count, status = status });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/JoinBox");
                return Json(new { success = false, message = ex.Message });
            }
        }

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

        [HttpPost]
        public ActionResult MarkBoxViewed(string boxCode)
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash) || string.IsNullOrEmpty(boxCode))
                    return Json(new { success = false });

                SurpriseBox.BAL.BoxManager.MarkBoxViewed(boxCode, anonHash);
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/MarkBoxViewed");
                return Json(new { success = false, message = ex.Message });
            }
        }

        [HttpGet]
        public ActionResult GetMyBoxes()
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash))
                    return Json(new { success = false, boxes = new List<object>() }, JsonRequestBehavior.AllowGet);

                var dt = SurpriseBox.BAL.BoxManager.GetMyBoxes(anonHash);
                var boxes = new List<object>();
                if (dt != null)
                {
                    foreach (System.Data.DataRow r in dt.Rows)
                    {
                        boxes.Add(new
                        {
                            boxCode = r["box_code"].ToString(),
                            count = Convert.ToInt32(r["participant_count"]),
                            status = r["status"].ToString(),
                            hasViewed = r.Table.Columns.Contains("has_viewed") && Convert.ToBoolean(r["has_viewed"])
                        });
                    }
                }
                return Json(new { success = true, boxes = boxes }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "HomeController/GetMyBoxes");
                return Json(new { success = false, boxes = new List<object>(), message = ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }
        #endregion
       
    }
}