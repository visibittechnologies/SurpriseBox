USE [SurpriseBox]
GO

IF OBJECT_ID('dbo.proc_box_manager', 'P') IS NOT NULL
    DROP PROCEDURE [dbo].[proc_box_manager]
GO

CREATE PROCEDURE [dbo].[proc_box_manager]
    @flag VARCHAR(50) = 'CREATE_BOX',
    @box_code VARCHAR(20) = NULL,
    @anon_hash NVARCHAR(128) = NULL,
    @item_type VARCHAR(20) = NULL,
    @encrypted_ref NVARCHAR(MAX) = NULL,
    @iv VARCHAR(64) = NULL,
    @file_name NVARCHAR(255) = NULL,
    @mime_type NVARCHAR(100) = NULL,
    @file_size_bytes BIGINT = NULL,
    @drive_file_id NVARCHAR(500) = NULL,
    @drive_web_view_link NVARCHAR(1000) = NULL,
    @claimed_by_name NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Create a new SurpriseBox with Slot 1
    IF (@flag = 'CREATE_BOX')
    BEGIN
        BEGIN TRANSACTION;
        -- Insert box header with LOCKED status
        INSERT INTO [dbo].[tbl_boxes] (box_code, creator_anon_hash, participant_count, status)
        VALUES (@box_code, @anon_hash, 1, 'LOCKED');

        DECLARE @new_box_id BIGINT = SCOPE_IDENTITY();

        INSERT INTO [dbo].[tbl_box_participants] (box_id, anon_hash, slot_order, item_type, encrypted_ref, iv)
        VALUES (@new_box_id, @anon_hash, 1, @item_type, @encrypted_ref, @iv);
        COMMIT TRANSACTION;

        SELECT @new_box_id AS box_id, @box_code AS box_code, 1 AS participant_count, 'LOCKED' AS status;
        RETURN;
    END

    -- Join/reply to a box, update claimed row, and route duplicate sender replies to QUEUED
    IF (@flag = 'JOIN_AND_ADD_SECRET')
    BEGIN
        BEGIN TRANSACTION;
        DECLARE @box_id BIGINT, @count INT, @status VARCHAR(20);

        -- Lock box row to prevent race conditions
        SELECT @box_id = box_id, @count = participant_count, @status = status
        FROM [dbo].[tbl_boxes] WITH (UPDLOCK, HOLDLOCK)
        WHERE box_code = @box_code;

        IF (@box_id IS NULL)
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT 'NOT_FOUND' AS result_code, 0 AS participant_count, 'NOT_FOUND' AS status;
            RETURN;
        END

        -- Block duplicate secret submission from same user
        IF EXISTS (SELECT 1 FROM [dbo].[tbl_box_participants] WHERE box_id = @box_id AND anon_hash = @anon_hash AND item_type <> 'claimed')
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT 'DUPLICATE' AS result_code, @count AS participant_count, @status AS status;
            RETURN;
        END

        IF (@count >= 9 OR @status = 'UNLOCKED')
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT 'FULL' AS result_code, @count AS participant_count, @status AS status;
            RETURN;
        END

        SET @count = @count + 1;
        IF (@count >= 9) SET @status = 'UNLOCKED';

        -- Update existing claimed row or insert new participant secret
        IF EXISTS (SELECT 1 FROM [dbo].[tbl_box_participants] WHERE box_id = @box_id AND anon_hash = @anon_hash AND item_type = 'claimed')
        BEGIN
            UPDATE [dbo].[tbl_box_participants]
            SET slot_order = @count, item_type = @item_type, encrypted_ref = @encrypted_ref, iv = @iv
            WHERE box_id = @box_id AND anon_hash = @anon_hash;
        END
        ELSE
        BEGIN
            INSERT INTO [dbo].[tbl_box_participants] (box_id, anon_hash, slot_order, item_type, encrypted_ref, iv)
            VALUES (@box_id, @anon_hash, @count, @item_type, @encrypted_ref, @iv);
        END

        UPDATE [dbo].[tbl_boxes]
        SET participant_count = @count,
            status = @status,
            has_replied = 1,
            unlocked_at = CASE WHEN @status = 'UNLOCKED' THEN GETDATE() ELSE NULL END
        WHERE box_id = @box_id;

        -- Put Sender's reply in QUEUED if Sender already has an ACTIVE unviewed reply from this Receiver (max 2 QUEUED)
        DECLARE @sender_anon NVARCHAR(128) = (SELECT creator_anon_hash FROM [dbo].[tbl_boxes] WHERE box_id = @box_id);
        IF EXISTS (
            SELECT 1 FROM [dbo].[tbl_boxes] b2
            INNER JOIN [dbo].[tbl_box_participants] p2 ON p2.box_id = b2.box_id AND p2.anon_hash = @sender_anon
            WHERE b2.creator_anon_hash = @sender_anon AND b2.claimed_by_anon_hash = @anon_hash
              AND b2.box_id <> @box_id AND b2.has_replied = 1 AND ISNULL(p2.has_viewed, 0) = 0
              AND ISNULL(p2.inbox_state, 'ACTIVE') = 'ACTIVE'
        )
        BEGIN
            IF ((
                SELECT COUNT(1) FROM [dbo].[tbl_boxes] b3
                INNER JOIN [dbo].[tbl_box_participants] p3 ON p3.box_id = b3.box_id AND p3.anon_hash = @sender_anon
                WHERE b3.creator_anon_hash = @sender_anon AND b3.claimed_by_anon_hash = @anon_hash
                  AND b3.box_id <> @box_id AND b3.has_replied = 1 AND ISNULL(p3.has_viewed, 0) = 0
                  AND p3.inbox_state = 'QUEUED'
            ) >= 1)
            BEGIN
                ROLLBACK TRANSACTION;
                SELECT 'QUEUE_FULL' AS result_code, @count AS participant_count, @status AS status;
                RETURN;
            END
            UPDATE [dbo].[tbl_box_participants] SET inbox_state = 'QUEUED' WHERE box_id = @box_id AND anon_hash = @sender_anon;
        END

        COMMIT TRANSACTION;
        SELECT 'OK' AS result_code, @count AS participant_count, @status AS status;
        RETURN;
    END

    -- Get box status and shuffled friend items (excluding own & QUEUED)
    IF (@flag = 'GET_BOX_STATUS_AND_ITEMS')
    BEGIN
        -- Enforce 14-day TTL expiry
        UPDATE [dbo].[tbl_boxes]
        SET status = 'EXPIRED'
        WHERE box_code = @box_code AND status <> 'EXPIRED' AND expires_at < GETDATE();

        -- Check if current user contributed, viewed, or is QUEUED for this box
        DECLARE @has_contributed BIT = 0, @has_viewed BIT = 0, @viewer_state VARCHAR(20) = 'ACTIVE';
        IF (@anon_hash IS NOT NULL AND LEN(@anon_hash) > 0)
        BEGIN
            SELECT TOP 1
                @has_contributed = 1,
                @has_viewed = ISNULL(p.has_viewed, 0),
                @viewer_state = ISNULL(p.inbox_state, 'ACTIVE')
            FROM [dbo].[tbl_box_participants] p
            INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
            WHERE b.box_code = @box_code AND p.anon_hash = @anon_hash;
        END

        SELECT TOP 1 box_code, participant_count, status, expires_at, @has_contributed AS has_contributed, @has_viewed AS has_viewed
        FROM [dbo].[tbl_boxes]
        WHERE box_code = @box_code;

        -- Return shuffled friend items only (excludes own item, un-replied claimed rows, and if viewer's own state is QUEUED)
        SELECT p.item_type, p.encrypted_ref, p.iv
        FROM [dbo].[tbl_box_participants] p
        INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
        WHERE b.box_code = @box_code AND (b.status = 'UNLOCKED' OR @has_contributed = 1) AND @has_viewed = 0 AND @viewer_state = 'ACTIVE' AND p.anon_hash <> @anon_hash AND p.item_type <> 'claimed'
        ORDER BY NEWID();
        RETURN;
    END

    -- Get all boxes for user with box_role, has_replied, and inbox_state
    IF (@flag = 'GET_MY_BOXES')
    BEGIN
        -- Complete 7-day auto-purge (ponytail: runs on GET_MY_BOXES, move to SQL Agent job if traffic grows)
        DECLARE @expired_boxes TABLE (box_id BIGINT, box_code VARCHAR(20));
        DECLARE @expired_drive TABLE (drive_file_id NVARCHAR(500));

        INSERT INTO @expired_boxes (box_id, box_code)
        SELECT box_id, box_code
        FROM [dbo].[tbl_boxes]
        WHERE created_date < DATEADD(DAY, -7, GETDATE());

        IF EXISTS (SELECT 1 FROM @expired_boxes)
        BEGIN
            INSERT INTO @expired_drive (drive_file_id)
            SELECT m.drive_file_id
            FROM [dbo].[tbl_media_blobs] m
            INNER JOIN @expired_boxes e ON m.box_code = e.box_code
            WHERE m.drive_file_id IS NOT NULL AND LEN(m.drive_file_id) > 0;

            DELETE m FROM [dbo].[tbl_media_blobs] m INNER JOIN @expired_boxes e ON m.box_code = e.box_code;
            DELETE p FROM [dbo].[tbl_box_participants] p INNER JOIN @expired_boxes e ON p.box_id = e.box_id;
            DELETE n FROM [dbo].[tbl_notifications] n INNER JOIN @expired_boxes e ON n.box_code = e.box_code;
            DELETE b FROM [dbo].[tbl_boxes] b INNER JOIN @expired_boxes e ON b.box_id = e.box_id;
        END

        -- Mark expired boxes before listing user boxes
        UPDATE b
        SET b.status = 'EXPIRED'
        FROM [dbo].[tbl_boxes] b
        INNER JOIN [dbo].[tbl_box_participants] p ON p.box_id = b.box_id
        WHERE p.anon_hash = @anon_hash AND b.status <> 'EXPIRED' AND b.expires_at < GETDATE();

        -- Auto-promote 1 oldest QUEUED box per sender only when Room 1 has no unviewed ACTIVE boxes
        IF NOT EXISTS (
            SELECT 1 FROM [dbo].[tbl_box_participants] p
            INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
            WHERE p.anon_hash = @anon_hash
              AND ((b.creator_anon_hash <> @anon_hash) OR (b.creator_anon_hash = @anon_hash AND ISNULL(b.has_replied, 0) = 1))
              AND ISNULL(p.inbox_state, 'ACTIVE') = 'ACTIVE' AND ISNULL(p.has_viewed, 0) = 0
        )
        BEGIN
            ;WITH NextPerSender AS (
                SELECT p.box_id, ROW_NUMBER() OVER (PARTITION BY b.creator_anon_hash ORDER BY p.joined_at ASC) AS rn
                FROM [dbo].[tbl_box_participants] p
                INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
                WHERE p.anon_hash = @anon_hash AND p.inbox_state = 'QUEUED'
            )
            UPDATE p SET p.inbox_state = 'ACTIVE'
            FROM [dbo].[tbl_box_participants] p
            INNER JOIN NextPerSender n ON p.box_id = n.box_id
            WHERE p.anon_hash = @anon_hash AND n.rn = 1;
        END

        SELECT b.box_code, b.participant_count, b.status, b.created_date, p.joined_at, ISNULL(p.has_viewed, 0) AS has_viewed,
               ISNULL(b.has_replied, 0) AS has_replied,
               ISNULL(p.inbox_state, 'ACTIVE') AS inbox_state,
               ISNULL(b.claimed_by_name, '') AS claimed_by_name,
               CASE WHEN b.creator_anon_hash = @anon_hash THEN 'OUTBOX' ELSE 'INBOX' END AS box_role
        FROM [dbo].[tbl_box_participants] p
        INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
        WHERE p.anon_hash = @anon_hash AND ISNULL(p.has_viewed, 0) = 0
        ORDER BY p.joined_at DESC;

        SELECT box_code FROM @expired_boxes;
        SELECT drive_file_id FROM @expired_drive;
        RETURN;
    END

    -- Mark box viewed, expire if all viewed, and promote 1 oldest QUEUED box per sender
    IF (@flag = 'MARK_BOX_VIEWED_AND_PROMOTE')
    BEGIN
        DECLARE @target_box_id BIGINT;
        SELECT @target_box_id = box_id FROM [dbo].[tbl_boxes] WHERE box_code = @box_code;

        IF (@target_box_id IS NULL)
        BEGIN
            SELECT 'NOT_FOUND' AS result_code;
            RETURN;
        END

        UPDATE [dbo].[tbl_box_participants]
        SET has_viewed = 1,
            viewed_at = ISNULL(viewed_at, GETDATE())
        WHERE box_id = @target_box_id AND anon_hash = @anon_hash;

        -- Expire & wipe box rows once all participants have viewed
        IF NOT EXISTS (
            SELECT 1 FROM [dbo].[tbl_box_participants]
            WHERE box_id = @target_box_id AND ISNULL(has_viewed, 0) = 0
        )
        AND EXISTS (
            SELECT 1 FROM [dbo].[tbl_boxes]
            WHERE box_id = @target_box_id
        )
        BEGIN
            UPDATE [dbo].[tbl_boxes] SET status = 'EXPIRED' WHERE box_id = @target_box_id;
            DELETE FROM [dbo].[tbl_media_blobs] WHERE box_code = @box_code;
            DELETE FROM [dbo].[tbl_box_participants] WHERE box_id = @target_box_id;
        END

        -- Promote 1 (oldest) QUEUED box per sender ONLY when Room 1 has no unviewed ACTIVE boxes
        IF NOT EXISTS (
            SELECT 1 FROM [dbo].[tbl_box_participants] p
            INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
            WHERE p.anon_hash = @anon_hash
              AND ((b.creator_anon_hash <> @anon_hash) OR (b.creator_anon_hash = @anon_hash AND ISNULL(b.has_replied, 0) = 1))
              AND ISNULL(p.inbox_state, 'ACTIVE') = 'ACTIVE' AND ISNULL(p.has_viewed, 0) = 0
        )
        BEGIN
            ;WITH NextPerSender AS (
                SELECT p.box_id, ROW_NUMBER() OVER (PARTITION BY b.creator_anon_hash ORDER BY p.joined_at ASC) AS rn
                FROM [dbo].[tbl_box_participants] p
                INNER JOIN [dbo].[tbl_boxes] b ON p.box_id = b.box_id
                WHERE p.anon_hash = @anon_hash AND p.inbox_state = 'QUEUED'
            )
            UPDATE p SET p.inbox_state = 'ACTIVE'
            FROM [dbo].[tbl_box_participants] p
            INNER JOIN NextPerSender n ON p.box_id = n.box_id
            WHERE p.anon_hash = @anon_hash AND n.rn = 1;
        END

        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Save Google Drive encrypted media blob metadata
    IF (@flag = 'SAVE_MEDIA_BLOB')
    BEGIN
        INSERT INTO [dbo].[tbl_media_blobs]
        (box_code, anon_hash, file_name, mime_type, file_size_bytes, drive_file_id, drive_web_view_link, encrypted_ref, iv)
        VALUES (@box_code, @anon_hash, @file_name, @mime_type, ISNULL(@file_size_bytes, 0), @drive_file_id, @drive_web_view_link, @encrypted_ref, @iv);
        SELECT 'OK' AS result_code;
        RETURN;
    END

    -- Get encrypted media blobs for an unviewed participant (excludes own uploaded blob, zero PII)
    IF (@flag = 'GET_MEDIA_BLOBS_BY_BOX')
    BEGIN
        SELECT m.media_id, m.box_code, m.file_name, m.mime_type, m.file_size_bytes, m.drive_file_id, m.drive_web_view_link, m.encrypted_ref, m.iv, m.created_at
        FROM [dbo].[tbl_media_blobs] m
        INNER JOIN [dbo].[tbl_boxes] b ON m.box_code = b.box_code
        INNER JOIN [dbo].[tbl_box_participants] p ON p.box_id = b.box_id AND p.anon_hash = @anon_hash
        WHERE m.box_code = @box_code
          AND ISNULL(p.has_viewed, 0) = 0
          AND m.anon_hash <> @anon_hash
        ORDER BY m.created_at;
        RETURN;
    END

    -- Claim a box link (1-user-per-link, max 2 QUEUED per sender)
    IF (@flag = 'CLAIM_BOX_FOR_USER')
    BEGIN
        BEGIN TRANSACTION;
        DECLARE @c_box_id BIGINT, @c_claimed NVARCHAR(128), @c_creator NVARCHAR(128);
        SELECT @c_box_id = box_id, @c_claimed = claimed_by_anon_hash, @c_creator = creator_anon_hash
        FROM [dbo].[tbl_boxes] WITH (UPDLOCK, HOLDLOCK)
        WHERE box_code = @box_code;

        IF (@c_box_id IS NULL)
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT 'NOT_FOUND' AS result_code;
            RETURN;
        END

        -- Reject if already claimed by another user
        IF (@c_claimed IS NOT NULL AND @c_claimed <> @anon_hash)
        BEGIN
            ROLLBACK TRANSACTION;
            SELECT 'ALREADY_CLAIMED' AS result_code;
            RETURN;
        END

        UPDATE [dbo].[tbl_boxes]
        SET claimed_by_anon_hash = @anon_hash,
            claimed_by_name = COALESCE(NULLIF(@claimed_by_name, ''), claimed_by_name)
        WHERE box_id = @c_box_id;

        -- Expire & wipe box ciphertext once all participants have viewed
        IF NOT EXISTS (SELECT 1 FROM [dbo].[tbl_box_participants] WHERE box_id = @c_box_id AND anon_hash = @anon_hash)
        BEGIN
            DECLARE @next_state VARCHAR(20) = 'ACTIVE';
            IF EXISTS (
                SELECT 1 FROM [dbo].[tbl_box_participants] p2
                INNER JOIN [dbo].[tbl_boxes] b2 ON p2.box_id = b2.box_id
                WHERE p2.anon_hash = @anon_hash AND b2.creator_anon_hash = @c_creator
                  AND ISNULL(p2.has_viewed, 0) = 0
                  AND ISNULL(p2.inbox_state, 'ACTIVE') = 'ACTIVE'
            )
                SET @next_state = 'QUEUED';

            IF (@next_state = 'QUEUED' AND (
                SELECT COUNT(1) FROM [dbo].[tbl_box_participants] p3
                INNER JOIN [dbo].[tbl_boxes] b3 ON p3.box_id = b3.box_id
                WHERE p3.anon_hash = @anon_hash AND b3.creator_anon_hash = @c_creator
                  AND ISNULL(p3.has_viewed, 0) = 0 AND p3.inbox_state = 'QUEUED'
            ) >= 1)
            BEGIN
                ROLLBACK TRANSACTION;
                SELECT 'QUEUE_FULL' AS result_code;
                RETURN;
            END

            INSERT INTO [dbo].[tbl_box_participants] (box_id, anon_hash, slot_order, item_type, encrypted_ref, iv, inbox_state)
            VALUES (@c_box_id, @anon_hash, 0, 'claimed', '', '', @next_state);
        END

        COMMIT TRANSACTION;
        SELECT 'OK' AS result_code;
        RETURN;
    END
END
GO
