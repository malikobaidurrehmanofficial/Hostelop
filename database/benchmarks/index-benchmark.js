const c=db.getSiblingDB('hostel_benchmark_10000').rooms;
c.drop(); const docs=[]; for(let i=0;i<10000;i++) docs.push({roomNumber:`B-${i}`,roomType:i%2?'double':'single',capacity:i%3+1,occupiedBeds:i%2,synthetic:true});
c.insertMany(docs); c.dropIndexes();
print('BEFORE'); printjson(c.find({roomType:'double',capacity:2}).explain('executionStats').executionStats);
c.createIndex({roomType:1,capacity:1},{name:'idx_benchmark_room_type_capacity'});
print('AFTER'); printjson(c.find({roomType:'double',capacity:2}).explain('executionStats').executionStats);
print('Only actual executionStats are printed; compare winningPlan, totalDocsExamined, totalKeysExamined, nReturned and executionTimeMillis.');
