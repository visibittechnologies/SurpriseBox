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
                new SqlParameter("@flag", "CREATE_BOX"),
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
                new SqlParameter("@flag", "JOIN_AND_ADD_SECRET"),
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
                new SqlParameter("@flag", "GET_BOX_STATUS_AND_ITEMS"),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataSet("proc_box_manager", parameters);
        }

        // Flag 4: Get all boxes created or joined by anonHash (also returns 7-day expired codes & Drive IDs)
        public static DataSet GetMyBoxes(string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "GET_MY_BOXES"),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataSet("proc_box_manager", parameters);
        }

        // Flag 5: Mark box as viewed once by anonHash (expires box when all 12 view)
        public static DataTable MarkBoxViewed(string boxCode, string anonHash)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "MARK_BOX_VIEWED_AND_PROMOTE"),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 6: Save encrypted media blob metadata for Google Drive
        public static DataTable SaveMediaBlob(string boxCode, string anonHash, string fileName, string mimeType, long fileSizeBytes, string driveFileId, string driveWebViewLink, string encryptedRef, string iv)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "SAVE_MEDIA_BLOB"),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@file_name", fileName ?? ""),
                new SqlParameter("@mime_type", mimeType ?? ""),
                new SqlParameter("@file_size_bytes", fileSizeBytes),
                new SqlParameter("@drive_file_id", driveFileId ?? ""),
                new SqlParameter("@drive_web_view_link", driveWebViewLink ?? ""),
                new SqlParameter("@encrypted_ref", encryptedRef ?? ""),
                new SqlParameter("@iv", iv ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 7: Get encrypted media blobs for a box (participant-scoped, excludes own blob)
        public static DataTable GetMediaBlobsByBox(string boxCode, string anonHash = null)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "GET_MEDIA_BLOBS_BY_BOX"),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }

        // Flag 8: Claim a box link (1-user-per-link)
        public static DataTable ClaimBox(string boxCode, string anonHash, string claimedByName = null)
        {
            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@flag", "CLAIM_BOX_FOR_USER"),
                new SqlParameter("@box_code", boxCode ?? ""),
                new SqlParameter("@anon_hash", anonHash ?? ""),
                new SqlParameter("@claimed_by_name", claimedByName ?? "")
            };
            return MySqlHelper.ExecuteDataTable("proc_box_manager", parameters);
        }
        #endregion
    }
}
