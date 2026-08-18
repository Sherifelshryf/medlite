# Nabta provider workspace

A responsive, desktop-first provider medical management workspace implementing the source-defined navigation and operating flows:

- Dashboard with daily appointment KPIs, schedule, doctor availability, insights, and alerts.
- Reservations with search, filtering UI, operational status badges, and a working new-appointment flow.
- Patient search and add-patient workflow.
- Provider-oriented Packages, Doctors, Reports, and Inventory workspaces.
- English/Arabic interface toggle and responsive layouts.

## Run locally

This is dependency-free static web application. From this directory, serve the files with any static server, for example:

```powershell
python -m http.server 4173
```

Then visit `http://localhost:4173`.

## Important implementation boundary

The current delivery is a polished clickable interface with in-memory demo data. The supplied brief also calls for a production NestJS/PostgreSQL multi-tenant backend, authentication, authorization, migrations, audit logging, tests, and deployment automation. Those infrastructure components require selecting the server-side project setup and database credentials before they can be safely provisioned and deployed.
