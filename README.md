# Smart Hostel Management & Room Allocation System

COMSATS University Islamabad, Abbottabad Campus — CSC316 Advanced Database Systems.

Group members: add the approved names before submission; they were not supplied in the repository.

## Overview

This is an ADS-focused hostel database application: a vanilla JavaScript frontend, one modular Express backend, and MongoDB using the native driver. Ordinary application data is in `hostel_management`. Docker, CI/CD, cloud deployment, API gateways and runtime microservices are not part of the project.

The operational connection is:

```text
mongodb://localhost:27018/hostel_management?replicaSet=rs0
```

The dedicated native MongoDB data and logs are in `.local-mongodb/` and are ignored by Git. The original Windows MongoDB service on port 27017 is not modified.

## Prerequisites and startup

- Windows, Node.js 22+, npm 10+, MongoDB Server 8.0, and `mongosh` on PATH.
- Install dependencies with `npm install`.
- Start the dedicated replica set and the single backend:

```powershell
npm install
.\scripts\start-project.ps1
```

- Open `http://localhost:8080`.
- Stop only the project-owned backend and MongoDB with `.\scripts\stop-project.ps1`.

Normal startup reuses existing data, prevents duplicate backend processes, and does not migrate or reseed data.

Demo accounts: `ads-admin@hostel.test` / `Admin@123`, `ads-warden@hostel.test` / `Warden@123`, `student01@hostel.test` / `Student@123`.

Compass URI: `mongodb://localhost:27018/?replicaSet=rs0`.

## Architecture and database model

`backend/server.js` starts one Express process. `backend/app.js` composes the identity, accommodation, finance, support and analytics modules under `backend/services/`; shared MongoDB/authentication helpers are in `backend/utils/runtime.js`. `frontend/` contains the browser application.

Collections: `users`, `students`, `staff`, `rooms`, `allocations`, `bills`, `payments`, `paymentBuckets`, `complaints`, `maintenanceRequests`, `reviews`, `hostelStats`, `reportingProjections`, `migrationHistory`, and `academicDemoCrud`.

- Student profiles embed addresses and link to `users._id`.
- Rooms embed `roomType` and `facilities`.
- Allocations reference students and rooms while retaining student/room snapshots.
- Bills reference students; payments reference bills and students.
- Complaints, maintenance requests and reviews reference students.
- `paymentBuckets` groups a student’s payments by month.

Validators are in `database/schemas/`; indexes are in `database/indexes/`; CRUD/operator examples are in `database/queries/`; aggregations are in `database/aggregation/`; patterns are in `database/patterns/`; integrity checks are in `database/integrity/`.

Demonstrated patterns include embedded documents, references, one-to-one and one-to-many relationships, denormalized snapshots, schema validation/versioning, Bucket, Computed, Subset, Polymorphic and Extended Reference patterns. Payment writes update `payments`, `bills` and `paymentBuckets` in one transaction. Payments are admin-only.

Student creation validates email format, password length, name, department, semester range 1–12, registration-number format and phone format. Email, registration number and phone are normalized and protected by unique MongoDB indexes. User/profile creation runs in one transaction, so duplicate or invalid requests do not leave orphan users.

Every created student is also a real login account using the password entered by the administrator. Any authenticated user can use `Change password` in the application header. An administrator can use `Reset password` beside a student in the student directory. This local project has no email service, so forgotten passwords must be reset by an administrator rather than through an unverified public reset form.

## ADS demonstrations

```powershell
npm run db:transactions
mongosh "mongodb://localhost:27018/hostel_management?replicaSet=rs0" --file database\queries\crud.js
mongosh "mongodb://localhost:27018/hostel_management?replicaSet=rs0" --file database\queries\advanced-operators.js
mongosh "mongodb://localhost:27018/hostel_management?replicaSet=rs0" --file database\patterns\patterns.js
mongosh "mongodb://localhost:27018/hostel_management?replicaSet=rs0" --file database\aggregation\ads_reports.js
mongosh "mongodb://localhost:27018/hostel_management?replicaSet=rs0" --file database\benchmarks\index-benchmark.js
npm run db:verify
```

`database/transactions.js` uses an isolated temporary database and demonstrates commit, rollback, concurrent final-bed allocation, duplicate protection, transfer, vacation, payment consistency, payment buckets and optimistic version-style updates.

The previous accepted 10,000-document benchmark evidence was: before indexing, `COLLSCAN`, 10,000 documents examined, 0 keys examined, 32 ms; after indexing, `IXSCAN`, 1,667 documents examined, 1,667 keys examined, 12 ms. These are observed executionStats, not guaranteed timings. A later rerun also used `COLLSCAN`/`IXSCAN` and examined the same document/key counts.

## Isolated replication, sharding and backup labs

These labs use separate ports and temporary storage and never touch the operational database:

```powershell
.\database\replication\demo.ps1
.\database\sharding\demo.ps1
.\database\backup\demo.ps1
```

Replication lab ports are 27101–27103. It demonstrated three `adsRs` members, a replicated synthetic record, primary failure and election of `localhost:27103` as the new primary.

Sharding lab ports are 27201, 27211, 27221 and 27300. It created a config replica set, two shard replica sets, a `mongos` router and a hashed `tenantId` shard key. 200 synthetic documents were distributed 100/100 across shardA and shardB.

`mongodump` and `mongorestore` are not installed on the current machine, so backup/restore was not claimed as executed. Install the Windows x86_64 MongoDB Database Tools ZIP from the [official MongoDB documentation](https://www.mongodb.com/docs/database-tools/installation/), add its `bin` directory to PATH, then run `database\backup\demo.ps1`. It restores only into `hostel_management_backup_lab`.

## Verification record and limitations

- MongoDB 8.0.10 `rs0` is a writable `PRIMARY` on port 27018.
- Migration was completed previously; the destination contains 82 students, 43 rooms, 81 allocations, 482 bills and 391 payments. Source databases remain preserved.
- Before removing testing infrastructure, the final automated suite passed: 2 Jest suites and 10 tests, zero failures. Test source is archived outside the project at `D:\code_playground\HostelManagment-tests-before-removal.zip`.
- Native transaction verification passed with one committed and one rejected final-bed allocation and rollback checks true.
- Frontend HTTP serving, backend health and administrator login were verified.
- The integrity checker reports zero orphan references, occupancy mismatches, over-capacity rooms, balance inconsistencies, negative balances or invalid ratings. It intentionally remains non-passing because legacy student `FA23-BCS-901` has no semester; no value was invented.
- Database Tools remain the only backup/restore blocker.

## ADS viva guide

Explain why `rs0` is required for genuine ACID transactions, show the transaction script’s rollback and concurrent final-bed result, identify embedded snapshots versus references, show the monthly payment bucket, walk through `$lookup`, `$unwind`, `$bucket`, `$facet`, validators and indexes, then compare the recorded `COLLSCAN` and `IXSCAN` executionStats. Use the isolated replication and sharding scripts for primary election, shard-key selection and data distribution. Do not present the missing semester or unavailable dump tools as successful results.
