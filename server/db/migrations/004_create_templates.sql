IF OBJECT_ID(N'dbo.schema_templates', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.schema_templates (
    id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_schema_templates PRIMARY KEY DEFAULT NEWID(),
    slug NVARCHAR(64) NOT NULL CONSTRAINT UQ_schema_templates_slug UNIQUE,
    name NVARCHAR(120) NOT NULL,
    category NVARCHAR(60) NOT NULL,
    description NVARCHAR(MAX) NOT NULL CONSTRAINT DF_templates_description DEFAULT N'',
    dialect NVARCHAR(20) NOT NULL CONSTRAINT DF_templates_dialect DEFAULT N'tsql'
      CONSTRAINT CK_templates_dialect CHECK (dialect IN (N'postgres', N'mysql', N'tsql')),
    schema_json NVARCHAR(MAX) NOT NULL
      CONSTRAINT CK_templates_schema_json CHECK (ISJSON(schema_json) = 1),
    sort_order INT NOT NULL CONSTRAINT DF_templates_sort DEFAULT 0,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_templates_created_at DEFAULT SYSUTCDATETIME()
  );
END;
