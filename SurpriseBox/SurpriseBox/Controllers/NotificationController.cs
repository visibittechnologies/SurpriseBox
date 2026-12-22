using System;
using System.Collections.Generic;
using System.Data;
using System.Web.Mvc;

namespace SurpriseBox.Controllers
{
    public class NotificationController : BaseController
    {
        // Get latest notifications and unread count for logged-in user
        [HttpGet]
        public ActionResult GetList()
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash))
                    return Json(new { success = false, unreadCount = 0, items = new List<object>() }, JsonRequestBehavior.AllowGet);

                var ds = SurpriseBox.BAL.NotificationManager.GetNotifications(anonHash);
                var items = new List<object>();
                int unreadCount = 0;

                if (ds != null && ds.Tables.Count > 0)
                {
                    foreach (DataRow r in ds.Tables[0].Rows)
                    {
                        items.Add(new
                        {
                            id = Convert.ToInt64(r["notification_id"]),
                            boxCode = r["box_code"].ToString(),
                            title = r["title"].ToString(),
                            message = r["message"].ToString(),
                            isRead = Convert.ToBoolean(r["is_read"]),
                            createdAt = Convert.ToDateTime(r["created_at"]).ToString("dd MMM, hh:mm tt")
                        });
                    }
                    if (ds.Tables.Count > 1 && ds.Tables[1].Rows.Count > 0)
                        unreadCount = Convert.ToInt32(ds.Tables[1].Rows[0]["unread_count"]);
                }

                return Json(new { success = true, unreadCount = unreadCount, items = items }, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "NotificationController/GetList");
                return Json(new { success = false, unreadCount = 0, items = new List<object>() }, JsonRequestBehavior.AllowGet);
            }
        }

        // Mark all notifications as read for logged-in user
        [HttpPost]
        public ActionResult MarkRead()
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash)) return Json(new { success = false });
                SurpriseBox.BAL.NotificationManager.MarkAllRead(anonHash);
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "NotificationController/MarkRead");
                return Json(new { success = false });
            }
        }

        // Clear all notifications for logged-in user
        [HttpPost]
        public ActionResult ClearAll()
        {
            try
            {
                var anonHash = (Session["AnonSeed"] as string) ?? "";
                if (string.IsNullOrEmpty(anonHash)) return Json(new { success = false });
                SurpriseBox.BAL.NotificationManager.ClearAll(anonHash);
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                SurpriseBox.BAL.ExceptioLoggerDB.SaveErrorException(ex, "NotificationController/ClearAll");
                return Json(new { success = false });
            }
        }

        // Save Firebase Web Push device token in SQL for current user
        [HttpPost]
        public ActionResult SaveDeviceToken(string token)
        {
            var anonHash = (Session["AnonSeed"] as string) ?? "";
            if (string.IsNullOrEmpty(token) || string.IsNullOrEmpty(anonHash)) return Json(new { success = false });
            Session["FcmDeviceToken"] = token;
            SurpriseBox.BAL.NotificationManager.SaveDeviceToken(anonHash, token);
            return Json(new { success = true });
        }
    }
}
