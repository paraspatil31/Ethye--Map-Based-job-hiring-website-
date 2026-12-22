# Operational Runbook: Database Management & Backups

**Target Audience:** Platform Operator, Database Administrator  
**Database Engine:** MongoDB Atlas (AWS Mumbai `ap-south-1`)

---

## 1. Backup Strategy & Retention Policy

| Tier | Backup Type | Frequency | Retention | Target Location |
|---|---|---|---|---|
| **Hot Snapshot** | MongoDB Atlas Cloud Backup | Daily (02:00 UTC) | 7 Days | Atlas Cloud Backup Storage (Mumbai) |
| **Cold Export** | `mongodump` Compressed Archive | Weekly (Sunday) | 30 Days | Encrypted Object Storage (AWS S3 / Cloudflare R2) |
| **Pre-Deploy Snapshot** | On-Demand Atlas Snapshot | Before migrations | 72 Hours | Atlas Cloud Backup Storage |

---

## 2. Pre-Migration Snapshot (Mandatory Step)

Before executing any schema migration (`pnpm migrate up`) on production:
1. Log in to [MongoDB Atlas Console](https://cloud.mongodb.com).
2. Navigate to **Clusters** -> Select `ethye-prod` -> **Backup** tab.
3. Click **Take Snapshot Now**.
4. Enter description: `pre-deploy-<MIGRATION_NAME>-<DATE>`.
5. Wait until the snapshot status changes to **Completed** before running migration commands.

---

## 3. Schema Migrations

The database migration runner tracks all applied migrations in collection `schema_migrations`.

### Check Status
```bash
pnpm --filter @workspace/server migrate status
```
Output displays:
- Migration Name
- Status (`APPLIED` / `PENDING`)
- Batch number & Applied date
- Description

### Dry Run (Safety Check)
```bash
pnpm --filter @workspace/server migrate up --dry-run
```
Prints candidate documents that would be affected without writing changes to the database.

### Apply Migrations
```bash
pnpm --filter @workspace/server migrate up
```
Applies pending migrations in atomic batches and records completion timestamps.

---

## 4. Index Verification & Synchronization

Missing indexes (especially geospatial `2dsphere` on `JobModel`) cause slow scans and query timeouts.

### Check Indexes
```bash
pnpm --filter @workspace/server check-indexes
```

### Synchronize / Build Missing Indexes
```bash
pnpm --filter @workspace/server check-indexes --apply
```
Creates any missing indexes in the background without locking database collections.

---

## 5. Quarterly Restore Drill (Disaster Recovery Simulation)

**RTO Target:** $\le 2$ hours | **RPO Target:** $\le 1$ hour  
*Must be conducted once every quarter by a platform operator.*

### Step-by-Step Procedure
1. **Target Sandbox:** Never restore production backups onto the production cluster. Provision a temporary test cluster `ethye-dr-test` or restore to a separate sandbox database.
2. **Trigger Restore:**
   - In MongoDB Atlas, go to **Backup** -> Select latest daily snapshot.
   - Click **Restore** -> **Restore to another cluster** -> Choose `ethye-dr-test`.
3. **Time the Process:** Record start and completion time in the DR logbook.
4. **Data Integrity Check:**
   - Run verification query:
     ```bash
     mongosh "<RESTORED_CONNECTION_STRING>" --eval "
       db.users.countDocuments();
       db.jobs.countDocuments();
       db.jobs.find({ geoLocation: { $near: { $geometry: { type: 'Point', coordinates: [72.8777, 19.0760] }, $maxDistance: 10000 } } }).count();
     "
     ```
5. **Clean Up:** Tear down the temporary sandbox cluster `ethye-dr-test` to avoid idle billing.
6. **Record Log:** Document drill date, operator name, duration (RTO), and findings in `docs/ops-dr-log.md`.
