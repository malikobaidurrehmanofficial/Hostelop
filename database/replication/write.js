db.replicationDemo.insertOne({ _id: 'replicated-record', value: 1, createdAt: new Date() });
printjson(db.replicationDemo.findOne({ _id: 'replicated-record' }));
