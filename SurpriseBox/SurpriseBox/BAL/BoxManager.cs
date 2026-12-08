using System;
using System.Data;
using System.Data.SqlClient;
using SurpriseBox.DAL;

namespace SurpriseBox.BAL
{
    // Business logic layer for 12-person SurpriseBox queue (zero PII)
    public class BoxManager
    {
        #region Box Create, Join & Reveal Methods
        // Flag 1: Create a new 12-slot SurpriseBox with Slot 1
        public static DataTable CreateBox(string boxCode, string anonHash, string itemType, string encryptedRef, string iv)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", 1),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@item_type", itemType ?? "text"),
                new SqlParameter("@encrypted_ref", encryptedRef ?? ""),
                new SqlParameter("@iv", iv ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 2: Join an existing box & add encrypted contribution (atomic 12/12 lock)
        public static DataTable JoinBox(string boxCode, string anonHash, string itemType, string encryptedRef, string iv)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", 2),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@item_type", itemType ?? "text"),
                new SqlParameter("@encrypted_ref", encryptedRef ?? ""),
                new SqlParameter("@iv", iv ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 3: Get box status and randomly shuffled items (when UNLOCKED)
        public static DataSet GetBoxStatusAndItems(string boxCode, string anonHash = null)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", 3),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataSet("proc_box_manager", parameters);
        }

        // Flag 4: Get all boxes created or joined by anonHash (zero PII)
        public static DataTable GetMyBoxes(string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", 4),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 5: Mark box as viewed once by anonHash (expires box when all 12 view)
        public static DataTable MarkBoxViewed(string boxCode, string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", 5),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }
        #endregion
    }
}
