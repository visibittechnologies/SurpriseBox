USE [SurpriseBox]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_user]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[tbl_user](
        [user_id] [bigint] IDENTITY(1,1) NOT NULL,
        [anon_hash] [nvarchar](128) NOT NULL,
        [last_active_at] [datetime] NULL,
        [is_deleted] [bit] NOT NULL DEFAULT(0),
        [created_date] [datetime] NOT NULL DEFAULT(GETDATE()),
        [fcm_token] [nvarchar](512) NULL,
        [gender] [nvarchar](32) NULL,
        CONSTRAINT [PK_tbl_user] PRIMARY KEY CLUSTERED ([user_id] ASC),
        CONSTRAINT [UQ_tbl_user_anon_hash] UNIQUE NONCLUSTERED ([anon_hash] ASC)
    )
END
GO
