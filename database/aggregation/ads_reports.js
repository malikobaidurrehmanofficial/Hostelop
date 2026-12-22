// Read-only ADS aggregation examples. Run with: mongosh --file database/aggregation/ads_reports.js
const identity = db.getSiblingDB('hostel_management');
const rooms = db.getSiblingDB('hostel_management');
const finance = db.getSiblingDB('hostel_management');
(async () => {

print('Students by department: $match + $group + $sort + $project');
printjson(await identity.students.aggregate([
  { $match: { status: { $ne: 'inactive' } } },
  { $group: { _id: '$department', students: { $sum: 1 }, averageSemester: { $avg: '$semester' } } },
  { $sort: { students: -1, _id: 1 } },
  { $project: { _id: 0, department: '$_id', students: 1, averageSemester: { $round: ['$averageSemester', 2] } } }
]).toArray());

print('Room facilities: $unwind + $group');
printjson(await rooms.rooms.aggregate([
  { $unwind: { path: '$facilities', preserveNullAndEmptyArrays: false } },
  { $group: { _id: '$facilities', rooms: { $sum: 1 } } },
  { $sort: { rooms: -1, _id: 1 } }
]).toArray());

print('Room allocation lookup: $lookup + $unwind + $project');
printjson(await rooms.allocations.aggregate([
  { $match: { status: 'active' } },
  { $lookup: { from: 'rooms', localField: 'roomId', foreignField: '_id', as: 'room' } },
  { $unwind: '$room' },
  { $project: { _id: 0, studentId: 1, roomNumber: '$room.roomNumber', roomType: '$room.type', startDate: 1 } },
  { $limit: 20 }
]).toArray());

print('Bill fee buckets: $bucket');
printjson(await finance.bills.aggregate([
  { $bucket: { groupBy: '$amount', boundaries: [0, 5000, 10000, 20000, 50000], default: '50000+', output: { count: { $sum: 1 }, total: { $sum: '$amount' } } } }
]).toArray());
})();
