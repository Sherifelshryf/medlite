# MedLite — provider medical management system

A multi-tenant workspace for medical providers: reservations, patients,
doctors, packages, inventory, and reports, with strict separation between
providers sharing one deployment.

Live demo: **https://teamorion.tech/app/**

## Demo accounts

Password for every account: `MedLite2026!`

| Provider | Role | Email |
| --- | --- | --- |
| Care Clinic (Cairo) | Administrator | `admin@care-clinic.test` |
| Care Clinic | Secretary | `secretary@care-clinic.test` |
| Care Clinic | Doctor | `ahmed.saleh@care-clinic.test` |
| Nile Medical Center (Alexandria) | Administrator | `admin@nile-medical.test` |
| Nile Medical Center | Secretary | `secretary@nile-medical.test` |
| Nile Medical Center | Doctor | `laila.abdel.rahman@nile-medical.test` |

The two providers share the deployment and see none of each other's data. Sign
in as each to see it.

## What each role can do

| | Administrator | Secretary | Doctor |
| --- | --- | --- | --- |
| Dashboard | ✓ | ✓ | own list |
| Book, edit, cancel appointments | ✓ | ✓ | edit only |
| Register and edit patients | ✓ | ✓ | read only |
| Remove a patient | ✓ | — | — |
| Clinical notes and prescriptions | ✓ | — | ✓ |
| Record items used at a visit | ✓ | — | ✓ |
| Inventory | full | read only | read only |
| Doctors | add and edit | read only | read only |
| Reports | ✓ | ✓ | — |
| Audit trail | ✓ | — | — |
| Set staff passwords (Staff accounts page) | ✓ | — | — |

## Built

Login and sessions, dashboard, reservations with availability and
double-booking prevention, patient records with document storage, doctors with
derived live status, inventory with a movement ledger, audit trail, English and
Arabic with full RTL, and per-provider configuration.

## Not built

Packages and reports are placeholders that say so. Doctor schedules are
enforced on every booking but there is no screen to edit them.

## Documentation

- [Development](docs/DEVELOPMENT.md) — setup, commands, database workflow
- [Status](docs/STATUS.md) — what is done, what is not, decisions taken
- [Security](docs/SECURITY.md) — controls implemented, and what is not
