// Run with: mongosh --file database/integrity/reconcile.js --eval 'MODE="dry-run"'
const mode = typeof MODE === 'string' ? MODE : 'dry-run';
if (!['dry-run', 'apply'].includes(mode)) throw new Error('MODE must be dry-run or apply');
(async () => {
const rooms = db.getSiblingDB('hostel_management').rooms;
const allocations = db.getSiblingDB('hostel_management').allocations;
const active = await allocations.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$roomId', count: { $sum: 1 } } }]).toArray();
const proposed = [];
for (const row of active) {
  const room = await rooms.findOne({ _id: row._id });
  if (room && room.occupiedBeds !== row.count) proposed.push({ roomId: row._id, roomNumber: room.roomNumber, current: room.occupiedBeds, proposed: row.count });
}
printjson({ mode, occupiedBedsCorrections: proposed, unresolved: [{ issue: 'student FA23-BCS-901 has missing semester', action: 'manual review required; no value inferred' }] });
if (mode === 'apply') for (const row of proposed) await rooms.updateOne({ _id: row.roomId }, { $set: { occupiedBeds: row.proposed, updatedAt: new Date() } });
})();
