const records = [];
for (let i = 0; i < 200; i++) records.push({ tenantId: `tenant-${i % 20}`, sequence: i, payload: `synthetic-${i}` });
db.records.insertMany(records);
printjson(db.records.getShardDistribution());
