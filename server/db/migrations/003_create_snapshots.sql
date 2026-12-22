IF OBJECT_ID(N'dbo.project_snapshots', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.project_snapshots (
    id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_project_snapshots PRIMARY KEY DEFAULT NEWID(),
    project_id UNIQUEIDENTIFIER NOT NULL,
    created_by UNIQUEIDENTIFIER NULL,
    label NVARCHAR(160) NOT NULL CONSTRAINT DF_snapshots_label DEFAULT N'Anlık Görüntü',
    dialect NVARCHAR(20) NOT NULL CONSTRAINT DF_snapshots_dialect DEFAULT N'tsql'
      CONSTRAINT CK_snapshots_dialect CHECK (dialect IN (N'postgres', N'mysql', N'tsql')),
    schema_json NVARCHAR(MAX) NOT NULL
      CONSTRAINT CK_snapshots_schema_json CHECK (ISJSON(schema_json) = 1),
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_snapshots_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_snapshots_project FOREIGN KEY (project_id) REFERENCES dbo.projects (id) ON DELETE CASCADE,
    CONSTRAINT FK_snapshots_user FOREIGN KEY (created_by) REFERENCES dbo.users (id) ON DELETE NO ACTION
  );

  CREATE INDEX IX_snapshots_project_id ON dbo.project_snapshots (project_id, created_at DESC);
END;
