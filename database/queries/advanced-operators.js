const c=db.getSiblingDB('hostel_management').academicDemoCrud;
printjson(c.find({$and:[{capacity:{$gte:1}},{capacity:{$nin:[99]}}]}).toArray());
printjson(c.find({$or:[{capacity:{$gt:2}},{facilities:{$elemMatch:{$eq:'desk'}}}]}).toArray());
printjson(c.find({facilities:{$all:['desk']},'nested.floor':{$exists:true}}).toArray());
printjson(c.find({facilities:{$size:2}}).toArray());
printjson(c.find({capacity:{$type:'int'},roomNumber:{$regex:'^Q-'}}).toArray());
printjson(c.find({$nor:[{capacity:{$lt:1}},{small:true}]}).toArray());
print('Advanced comparison, logical, array, nested, existence, type and regex operators demonstrated.');
