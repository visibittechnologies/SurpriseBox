using System.Data;
using System.Data.SqlClient;
using SurpriseBox.DAL;

namespace SurpriseBox.BAL
{
    public class NotificationManager
    {
        // Save a new in-app notification for anonHash
        public static DataTable SaveNotification(string anonHash, string boxCode, string title, string message)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "SAVE"),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@title", title ?? ""),
                new SqlParameter("@message", message ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_notification_manager", parameters);
        }

        // Get latest 20 notifications and unread count for anonHash
        public static DataSet GetNotifications(string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "GET_LIST"),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataSet("proc_notification_manager", parameters);
        }

        // Mark all notifications as read for anonHash
        public static DataTable MarkAllRead(string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "MARK_READ"),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_notification_manager", parameters);
        }

        // Save FCM device token for anonHash
        public static DataTable SaveDeviceToken(string anonHash, string token)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "SAVE_TOKEN"),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@message", token ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_notification_manager", parameters);
        }
    }
}
