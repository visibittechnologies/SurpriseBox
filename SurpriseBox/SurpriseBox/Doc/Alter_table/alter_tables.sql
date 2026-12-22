-- Safe, idempotent ALTER scripts for existing SurpriseBox databases

IF COL_LENGTH('dbo.tbl_boxes', 'claimed_by_anon_hash') IS NULL
    ALTER TABLE dbo.tbl_boxes ADD claimed_by_anon_hash NVARCHAR(128) NULL;

IF COL_LENGTH('dbo.tbl_boxes', 'claimed_by_name') IS NULL
    ALTER TABLE dbo.tbl_boxes ADD claimed_by_name NVARCHAR(100) NULL;

IF COL_LENGTH('dbo.tbl_boxes', 'has_replied') IS NULL
    ALTER TABLE dbo.tbl_boxes ADD has_replied BIT NOT NULL DEFAULT(0);

IF COL_LENGTH('dbo.tbl_user', 'fcm_token') IS NULL
    ALTER TABLE dbo.tbl_user ADD fcm_token NVARCHAR(512) NULL;
GO

IF COL_LENGTH('dbo.tbl_box_participants', 'inbox_state') IS NULL
    ALTER TABLE dbo.tbl_box_participants ADD inbox_state VARCHAR(20) NOT NULL DEFAULT('ACTIVE');
GO
