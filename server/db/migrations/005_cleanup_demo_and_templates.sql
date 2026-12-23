DELETE FROM dbo.users WHERE email = N'demo@relata.dev' OR is_demo = 1;

IF OBJECT_ID(N'dbo.schema_templates', N'U') IS NOT NULL
BEGIN
  DROP TABLE dbo.schema_templates;
END;
