IF OBJECT_ID(N'dbo.projects', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.projects (
    id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_projects PRIMARY KEY DEFAULT NEWID(),
    user_id UNIQUEIDENTIFIER NOT NULL,
    name NVARCHAR(160) NOT NULL,
    description NVARCHAR(MAX) NOT NULL CONSTRAINT DF_projects_description DEFAULT N'',
    dialect NVARCHAR(20) NOT NULL CONSTRAINT DF_projects_dialect DEFAULT N'tsql'
      CONSTRAINT CK_projects_dialect CHECK (dialect IN (N'postgres', N'mysql', N'tsql')),
    schema_json NVARCHAR(MAX) NOT NULL CONSTRAINT DF_projects_schema_json DEFAULT N'{"tables":[],"relations":[]}'
      CONSTRAINT CK_projects_schema_json CHECK (ISJSON(schema_json) = 1),
    share_slug NVARCHAR(64) NULL,
    is_public BIT NOT NULL CONSTRAINT DF_projects_is_public DEFAULT 0,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_projects_created_at DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3) NOT NULL CONSTRAINT DF_projects_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_projects_user FOREIGN KEY (user_id) REFERENCES dbo.users (id) ON DELETE CASCADE
  );

  CREATE INDEX IX_projects_user_id ON dbo.projects (user_id, updated_at DESC);
  CREATE UNIQUE INDEX UX_projects_share_slug ON dbo.projects (share_slug) WHERE share_slug IS NOT NULL;
END;
