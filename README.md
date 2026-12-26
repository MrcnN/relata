# Relata

**Visual Database Schema Designer & Live SQL Server Studio**

Relata is a full-stack visual database modeling and Microsoft SQL Server management application. It lets you design relational Entity-Relationship (ER) diagrams on an interactive canvas, validate schemas in real time, generate clean SQL DDL (`T-SQL`, `PostgreSQL`, `MySQL`), and connect directly to live SQL Server instances to introspect, diff, query, and edit database objects and rows.

---

## Core Features

### Interactive ER Canvas & Schema Engine
- **Visual Table & Relation Modeling:** Create, rename, and organize tables with column types, constraints (`PK`, `FK`, `UNIQUE`, `NOT NULL`, `IDENTITY`, `DEFAULT`), and column-to-column relationships (`1:1`, `1:N`, `N:M`) with one-click junction table generation.
- **Productivity Controls:** Undo/Redo history (`Ctrl+Z` / `Ctrl+Shift+Z`), automatic graph layout, zoom/fit/minimap navigation, and **Light UI** / **Dark Canvas** themes.
- **Multi-Dialect SQL Generator & Parser:** Live topologically sorted `CREATE TABLE`, `FOREIGN KEY`, and `INDEX` DDL output for **T-SQL (SQL Server)**, **PostgreSQL**, and **MySQL**, plus `CREATE TABLE` SQL & JSON import/export.
- **4-Level Schema Validation:** Real-time diagnostics (`info`, `tip`, `warning`, `danger`) that block invalid SQL export and zoom directly to problematic tables.

### Live Microsoft SQL Server Explorer
- **Connection & Database Management:** Auto-connects to local Windows Auth or custom SQL Auth servers; list and create SQL Server databases directly from the sidebar.
- **Schema Introspection & Sync:** Import existing SQL Server tables and foreign keys onto the ER canvas, or safely apply new canvas tables, columns, and constraints back to SQL Server in a transaction.
- **Schema Diff Tool:** Compare the active ER canvas side by side against the live target database to inspect missing tables, added columns, FK differences, and type/nullability mismatches.
- **Views & Stored Procedures:** Browse database Views and Stored Procedures, inspect `OBJECT_DEFINITION` source code and parameters/columns, and launch runnable `SELECT` / `EXEC` templates directly in the Query Console.
- **Live Data Grid (CRUD):** Browse table rows with server-side search, column sorting, and pagination, plus parameterized `INSERT`, inline PK-verified `UPDATE`, and confirmed `DELETE`.
- **T-SQL Query Console:** Execute multi-batch (`GO`) queries (`SELECT`, DML, DDL), inspect execution timings and row counts, and copy results as CSV.

### Collaboration & Persistence
- **Authentication & Projects:** JWT authentication with parameterized T-SQL persistence in Microsoft SQL Server (`dbo.users`, `dbo.projects`, `dbo.project_snapshots`).
- **Version Snapshots:** Save named schema snapshots and restore previous versions at any time.
- **Read-Only Sharing:** Generate public `/share/:slug` links for interactive read-only schema inspection and SQL export.

---

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS, React Flow (`@xyflow/react`), Zustand, Lucide Icons
- **Backend:** Node.js, Express 5, parameterized T-SQL via `mssql` (`msnodesqlv8` for local Windows ODBC / `tedious` for Linux, Docker & cloud SQL)
- **Database:** Microsoft SQL Server 2022+
- **Tests:** `vitest` (client engine & API URL utilities) · `node --test` (server helpers, CORS & schema diff)

---

## Quick Start

### 1. Local Setup
Configure database credentials in `server/.env` (see `server/.env.example`) and run migrations:

```bash
# Backend (:3001)
cd server
npm install
npm run db:migrate
npm run dev

# Frontend (:5173)
cd client
npm install
npm run dev
```

### 2. Docker Compose
Runs Microsoft SQL Server 2022, Express API, and Nginx frontend together:

```bash
docker compose up --build
```

### 3. Tests & Build

```bash
# Server unit tests
cd server && npm test

# Client unit tests & production bundle
cd client && npm test && npm run build
```

---

## Cloud Deployment

- **Frontend (`client/`):** Ready for Vercel via [vercel.json](client/vercel.json) with SPA fallback rewrites for `/share/:slug`. Set `VITE_API_URL` to your backend URL.
- **Backend (`server/`):** Ready for Render via [render.yaml](render.yaml) using `DB_DRIVER=tedious` and comma-separated `CLIENT_URL` origins.
