sh.addShard('shardA/localhost:27211');
sh.addShard('shardB/localhost:27221');
sh.enableSharding('ads_shard_lab');
sh.shardCollection('ads_shard_lab.records', { tenantId: 'hashed' });
printjson(sh.status());
