USE [SurpriseBox]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_boxes]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[tbl_boxes](
        [box_id] [bigint] IDENTITY(1,1) NOT NULL,
        [box_code] [varchar](20) NOT NULL,
        [creator_anon_hash] [nvarchar](128) NOT NULL,
        [participant_count] [int] NOT NULL DEFAULT(1),
        [status] [varchar](20) NOT NULL DEFAULT('LOCKED'), -- LOCKED, UNLOCKED, EXPIRED
        [created_date] [datetime] NOT NULL DEFAULT(GETDATE()),
        [expires_at] [datetime] NOT NULL DEFAULT(DATEADD(DAY, 14, GETDATE())),
        [unlocked_at] [datetime] NULL,
        [claimed_by_anon_hash] [nvarchar](128) NULL,
        [claimed_by_name] [nvarchar](100) NULL,
        [has_replied] [bit] NOT NULL DEFAULT(0),
        CONSTRAINT [PK_tbl_boxes] PRIMARY KEY CLUSTERED ([box_id] ASC),
        CONSTRAINT [UQ_tbl_boxes_code] UNIQUE NONCLUSTERED ([box_code] ASC)
    )
END
GO
