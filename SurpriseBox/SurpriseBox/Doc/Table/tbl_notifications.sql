-- Stores in-app notifications per anonymous user hash (zero PII)
USE Surprise_box
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_notifications]') AND type in (N'U'))
CREATE TABLE dbo.tbl_notifications (
    notification_id BIGINT IDENTITY(1,1) PRIMARY KEY,
    anon_hash NVARCHAR(128) NOT NULL,
    box_code VARCHAR(20) NULL,
    title NVARCHAR(150) NOT NULL,
    message NVARCHAR(500) NOT NULL,
    is_read BIT NOT NULL DEFAULT(0),
    created_at DATETIME NOT NULL DEFAULT(GETDATE())
);
GO
