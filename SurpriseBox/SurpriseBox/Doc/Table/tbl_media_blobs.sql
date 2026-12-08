-- Stores encrypted media blob metadata linked to Google Drive
USE [SurpriseBox]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_media_blobs]') AND type in (N'U'))
CREATE TABLE tbl_media_blobs (
    media_id UNIQUEIDENTIFIER DEFAULT NEWID() PRIMARY KEY,
    box_code VARCHAR(20) NOT NULL,
    anon_hash NVARCHAR(64) NOT NULL,
    file_name NVARCHAR(255) NOT NULL,
    mime_type NVARCHAR(100) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    drive_file_id NVARCHAR(500) NOT NULL,
    drive_web_view_link NVARCHAR(1000) NULL,
    encrypted_ref NVARCHAR(MAX) NOT NULL,
    iv NVARCHAR(200) NOT NULL,
    created_at DATETIME DEFAULT GETDATE(),
    CONSTRAINT FK_media_blobs_boxes FOREIGN KEY (box_code) REFERENCES tbl_boxes(box_code)
);
