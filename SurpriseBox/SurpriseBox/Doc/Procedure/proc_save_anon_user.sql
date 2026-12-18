USE [SurpriseBox]
GO

-- Add anon_hash and last_active_at columns to tbl_user if not present
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'[dbo].[tbl_user]') AND name = 'anon_hash')
BEGIN
    ALTER TABLE [dbo].[tbl_user] ADD [anon_hash] NVARCHAR(128) NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'[dbo].[tbl_user]') AND name = 'last_active_at')
BEGIN
    ALTER TABLE [dbo].[tbl_user] ADD [last_active_at] DATETIME NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'[dbo].[tbl_user]') AND name = 'gender')
BEGIN
    ALTER TABLE [dbo].[tbl_user] ADD [gender] NVARCHAR(32) NULL;
END
GO

IF OBJECT_ID('dbo.proc_save_anon_user', 'P') IS NOT NULL
    DROP PROCEDURE [dbo].[proc_save_anon_user]
GO

-- Save or update only anonymous SHA-256 hash (zero PII stored)
CREATE PROCEDURE [dbo].[proc_save_anon_user]
    @anon_hash NVARCHAR(128),
    @gender NVARCHAR(32) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Update last_active_at (and gender if provided) if anonymous user already exists
    IF EXISTS (SELECT 1 FROM [dbo].[tbl_user] WHERE anon_hash = @anon_hash)
    BEGIN
        UPDATE [dbo].[tbl_user]
        SET last_active_at = GETDATE(),
            gender = COALESCE(@gender, gender)
        WHERE anon_hash = @anon_hash;

        SELECT TOP 1 user_id, anon_hash, last_active_at, gender
        FROM [dbo].[tbl_user]
        WHERE anon_hash = @anon_hash;
    END
    ELSE
    BEGIN
        -- Insert new anonymous user record
        INSERT INTO [dbo].[tbl_user] (anon_hash, last_active_at, gender, is_deleted, created_date)
        VALUES (@anon_hash, GETDATE(), @gender, 0, GETDATE());

        SELECT SCOPE_IDENTITY() AS user_id, @anon_hash AS anon_hash, GETDATE() AS last_active_at, @gender AS gender;
    END
END
GO
