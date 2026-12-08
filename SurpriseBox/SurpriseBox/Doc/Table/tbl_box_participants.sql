USE [SurpriseBox]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[tbl_box_participants]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[tbl_box_participants](
        [participant_id] [bigint] IDENTITY(1,1) NOT NULL,
        [box_id] [bigint] NOT NULL,
        [anon_hash] [nvarchar](128) NOT NULL,
        [slot_order] [int] NOT NULL,
        [item_type] [varchar](20) NOT NULL, -- text, image, video, audio, link
        [encrypted_ref] [nvarchar](max) NOT NULL, -- AES-256-GCM ciphertext or Drive fileId
        [iv] [varchar](64) NOT NULL,
        [joined_at] [datetime] NOT NULL DEFAULT(GETDATE()),
        [has_viewed] [bit] NOT NULL DEFAULT(0),
        [viewed_at] [datetime] NULL,
        CONSTRAINT [PK_tbl_box_participants] PRIMARY KEY CLUSTERED ([participant_id] ASC),
        CONSTRAINT [UQ_tbl_box_user] UNIQUE NONCLUSTERED ([box_id] ASC, [anon_hash] ASC),
        CONSTRAINT [FK_tbl_box_participants_boxes] FOREIGN KEY ([box_id]) REFERENCES [dbo].[tbl_boxes]([box_id])
    )
END
GO
