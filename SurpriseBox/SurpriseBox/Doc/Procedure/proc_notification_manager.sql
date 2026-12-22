USE [SurpriseBox]
GO

IF OBJECT_ID('dbo.proc_notification_manager', 'P') IS NOT NULL
    DROP PROCEDURE [dbo].[proc_notification_manager]
GO

-- Manages in-app notifications using descriptive @flag names ('SAVE', 'GET_LIST', 'MARK_READ')
CREATE PROCEDURE [dbo].[proc_notification_manager]
    @flag VARCHAR(30),
    @anon_hash NVARCHAR(128) = NULL,
    @box_code VARCHAR(20) = NULL,
    @title NVARCHAR(150) = NULL,
    @message NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Save a new notification for a user (auto-resolves creator_anon_hash from box_code if @anon_hash is empty)
    IF (@flag = 'SAVE')
    BEGIN
        IF (@anon_hash IS NULL OR LEN(@anon_hash) = 0) AND (@box_code IS NOT NULL AND LEN(@box_code) > 0)
            SELECT TOP 1 @anon_hash = creator_anon_hash FROM dbo.tbl_boxes WHERE box_code = @box_code;

        INSERT INTO dbo.tbl_notifications (anon_hash, box_code, title, message)
        VALUES (@anon_hash, @box_code, @title, @message);
        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Get latest 20 notifications and unread count
    IF (@flag = 'GET_LIST')
    BEGIN
        SELECT TOP 20 notification_id, box_code, title, message, is_read, created_at
        FROM dbo.tbl_notifications
        WHERE anon_hash = @anon_hash
        ORDER BY created_at DESC;

        SELECT COUNT(1) AS unread_count
        FROM dbo.tbl_notifications
        WHERE anon_hash = @anon_hash AND is_read = 0;
        RETURN;
    END

    -- Mark all notifications as read for a user
    IF (@flag = 'MARK_READ')
    BEGIN
        UPDATE dbo.tbl_notifications SET is_read = 1 WHERE anon_hash = @anon_hash AND is_read = 0;
        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Clear all notifications for a user
    IF (@flag = 'CLEAR_ALL')
    BEGIN
        DELETE FROM dbo.tbl_notifications WHERE anon_hash = @anon_hash;
        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Save FCM device token for closed-browser push
    IF (@flag = 'SAVE_TOKEN')
    BEGIN
        UPDATE dbo.tbl_user SET fcm_token = @message WHERE anon_hash = @anon_hash;
        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Get creator's FCM token by box_code for background push
    IF (@flag = 'GET_TOKEN_BY_BOX')
    BEGIN
        SELECT TOP 1 u.fcm_token
        FROM dbo.tbl_boxes b
        INNER JOIN dbo.tbl_user u ON b.creator_anon_hash = u.anon_hash
        WHERE b.box_code = @box_code AND u.fcm_token IS NOT NULL;
        RETURN;
    END

    -- Notify all other participants of a box (used when someone opens/views it)
    IF (@flag = 'NOTIFY_BOX_OTHERS')
    BEGIN
        INSERT INTO dbo.tbl_notifications (anon_hash, box_code, title, message)
        SELECT DISTINCT p.anon_hash, @box_code, @title, @message
        FROM dbo.tbl_box_participants p
        INNER JOIN dbo.tbl_boxes b ON p.box_id = b.box_id
        WHERE b.box_code = @box_code AND p.anon_hash <> @anon_hash;

        SELECT DISTINCT u.fcm_token
        FROM dbo.tbl_box_participants p
        INNER JOIN dbo.tbl_boxes b ON p.box_id = b.box_id
        INNER JOIN dbo.tbl_user u ON p.anon_hash = u.anon_hash
        WHERE b.box_code = @box_code AND p.anon_hash <> @anon_hash AND u.fcm_token IS NOT NULL;
        RETURN;
    END
END
GO
