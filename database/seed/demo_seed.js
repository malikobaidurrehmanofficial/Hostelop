// Deterministic, additive development/demo seed.
// It removes only documents previously written by this seed's marker.
const marker = 'ads-demo-2026-v1';
const now = new Date('2026-12-21T00:00:00Z');
const app = db.getSiblingDB('hostel_management');
const identity = app;
const roomsDb = app;
const finance = app;
const support = app;
const analytics = app;

for (const c of [identity.users, identity.students, identity.staff, roomsDb.rooms, roomsDb.allocations, finance.bills, finance.payments, finance.paymentBuckets, support.complaints, support.maintenanceRequests, analytics.reviews]) c.deleteMany({ demoSeed: marker });

const passwordHashes = {
  admin: '$2b$12$yaoyPL7JbPom2JbYnK0v5u7ejHiTyV9pvb5DdAtxISAXxmit0EYcm',
  warden: '$2b$12$C7uu4lCbt8OXnVBxb9H3E.chvL3tvYG1iQoob93poXnTDSTZGOPAS',
  student: '$2b$12$1R5xHLokiWWvxuvrL2b59.eVFMTN.wXLUfrDcxq0UQwcHK4Ir7TcC'
};
const userIds = [];
function upsertUser(email, name, role, hash) { identity.users.updateOne({ email }, { $set: { email, name, role, passwordHash: hash, active: true, demoSeed: marker, schemaVersion: 1, updatedAt: now }, $setOnInsert: { createdAt: now } }, { upsert: true }); return identity.users.findOne({ email })._id; }
upsertUser('ads-admin@hostel.test', 'ADS Administrator', 'admin', passwordHashes.admin);
upsertUser('ads-warden@hostel.test', 'ADS Warden', 'warden', passwordHashes.warden);
for (let i = 1; i <= 80; i++) {
  const email = `student${String(i).padStart(2, '0')}@hostel.test`;
  const userId = upsertUser(email, `Student ${String(i).padStart(2, '0')}`, 'student', passwordHashes.student); userIds.push(userId);
  identity.students.updateOne({ registrationNumber: `FA23-ADS-${String(i).padStart(3, '0')}` }, { $set: { userId, userEmail: email, name: `Student ${String(i).padStart(2, '0')}`, registrationNumber: `FA23-ADS-${String(i).padStart(3, '0')}`, department: ['Computer Science', 'Software Engineering', 'Information Technology'][i % 3], semester: 5 + (i % 4), status: i % 17 === 0 ? 'inactive' : 'active', gender: i % 2 ? 'female' : 'male', address: { city: 'Abbottabad', country: 'Pakistan' }, phone: `0300-ADS-${String(i).padStart(4, '0')}`, demoSeed: marker, schemaVersion: 1, updatedAt: now }, $setOnInsert: { createdAt: now } }, { upsert: true });
}

const staffTypes = ['warden', 'guard', 'cleaner', 'kitchen'];
for (let i = 1; i <= 12; i++) identity.staff.insertOne({ name: `Hostel Staff ${String(i).padStart(2, '0')}`, staffType: staffTypes[i % staffTypes.length], active: true, employeeCode: `STAFF-${String(i).padStart(3, '0')}`, attributes: i % 4 === 1 ? { shift: 'night', gate: 'north' } : i % 4 === 2 ? { building: 'A', floor: 2 } : i % 4 === 3 ? { specialization: 'plumbing' } : { mealShift: 'morning' }, contact: { phone: `0311-STAFF-${String(i).padStart(3, '0')}` }, demoSeed: marker, schemaVersion: 1, createdAt: now });

const rooms = [];
for (let i = 1; i <= 40; i++) { const capacity = i <= 10 ? 1 : i <= 30 ? 2 : 3; const room = { roomNumber: `D-${String(i).padStart(3, '0')}`, floor: Math.ceil(i / 10), capacity, occupiedBeds: 0, roomType: { code: capacity === 1 ? 'single' : capacity === 2 ? 'double' : 'triple', label: capacity === 1 ? 'Single' : capacity === 2 ? 'Double' : 'Triple' }, facilities: i % 3 === 0 ? ['study-desk', 'wardrobe', 'balcony'] : ['study-desk', 'wardrobe'], monthlyFee: capacity === 1 ? 18000 : capacity === 2 ? 14000 : 11000, status: i % 19 === 0 ? 'maintenance' : 'available', version: 1, demoSeed: marker, schemaVersion: 1, updatedAt: now }; roomsDb.rooms.updateOne({ roomNumber: room.roomNumber }, { $set: room, $setOnInsert: { createdAt: now } }, { upsert: true }); rooms.push(roomsDb.rooms.findOne({ roomNumber: room.roomNumber })); }

// Allocate the first 65 students across the 40 rooms without exceeding capacity.
let roomIndex = 0; let roomUsed = 0; const activeAllocations = [];
for (let i = 0; i < 65; i++) { while (roomIndex < rooms.length && roomUsed >= rooms[roomIndex].capacity) { roomIndex++; roomUsed = 0; } if (roomIndex >= rooms.length) break; const room = rooms[roomIndex]; const allocation = { studentId: userIds[i], roomId: room._id, status: 'active', startDate: new Date(`2026-${String((i % 6) + 1).padStart(2, '0')}-01T00:00:00Z`), version: 1, demoSeed: marker, schemaVersion: 1, studentSnapshot: { name: `Student ${String(i + 1).padStart(2, '0')}`, registrationNumber: `FA23-ADS-${String(i + 1).padStart(3, '0')}` }, roomSnapshot: { roomNumber: room.roomNumber, roomType: room.roomType.code } }; const result = roomsDb.allocations.insertOne(allocation); activeAllocations.push({ ...allocation, _id: result.insertedId }); roomUsed++; room.occupiedBeds++; }
for (const room of rooms) roomsDb.rooms.updateOne({ _id: room._id }, { $set: { occupiedBeds: room.occupiedBeds, updatedAt: now } });
for (let i = 65; i < 80; i++) roomsDb.allocations.insertOne({ studentId: userIds[i], roomId: rooms[i % rooms.length]._id, status: 'vacated', startDate: new Date('2025-09-01T00:00:00Z'), endDate: new Date('2026-01-15T00:00:00Z'), version: 1, demoSeed: marker, schemaVersion: 1, studentSnapshot: { name: `Student ${String(i + 1).padStart(2, '0')}`, registrationNumber: `FA23-ADS-${String(i + 1).padStart(3, '0')}` }, roomSnapshot: { roomNumber: rooms[i % rooms.length].roomNumber } });

const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']; let paymentNumber = 0;
for (let i = 0; i < 80; i++) for (let m = 0; m < months.length; m++) { const amount = 12000 + (i % 4) * 1000; let paid = 0; if (m <= 3) paid = amount; else if (m === 4 && i < 40) paid = amount; else if (m === 5 && i < 30) paid = Math.floor(amount / 2); const bill = { studentId: userIds[i], amount, paidAmount: paid, balance: amount - paid, month: months[m], status: paid === 0 ? 'unpaid' : paid === amount ? 'paid' : 'partial', dueDate: new Date(`${months[m]}-10T00:00:00Z`), demoSeed: marker, schemaVersion: 1, createdAt: new Date(`${months[m]}-01T00:00:00Z`) }; const billResult = finance.bills.insertOne(bill); if (paid > 0) { finance.payments.insertOne({ billId: billResult.insertedId, studentId: userIds[i], amount: paid, idempotencyKey: `seed-${i + 1}-${months[m]}`, receiptReference: `RCP-${String(++paymentNumber).padStart(5, '0')}`, paidAt: new Date(`${months[m]}-05T00:00:00Z`), demoSeed: marker, schemaVersion: 1 }); finance.paymentBuckets.updateOne({ _id: `${userIds[i]}:${months[m]}` }, { $setOnInsert: { studentId: userIds[i], month: months[m], demoSeed: marker }, $push: { payments: { amount: paid, paidAt: new Date(`${months[m]}-05T00:00:00Z`) } }, $inc: { totalAmount: paid } }, { upsert: true }); } }

const complaintStatuses = ['open', 'in_progress', 'resolved', 'closed']; const categories = ['Noise', 'Internet', 'Cleanliness', 'Security', 'Water'];
for (let i = 0; i < 40; i++) support.complaints.insertOne({ studentId: userIds[i % 80], category: categories[i % categories.length], subject: `${categories[i % categories.length]} complaint ${i + 1}`, description: 'Fictional seeded complaint for ADS reporting.', priority: i % 5 === 0 ? 'high' : 'normal', status: complaintStatuses[i % complaintStatuses.length], assignedTo: null, createdAt: new Date(`2026-${String((i % 6) + 1).padStart(2, '0')}-12T00:00:00Z`), resolvedAt: i % 4 > 1 ? new Date(`2026-${String((i % 6) + 1).padStart(2, '0')}-20T00:00:00Z`) : null, demoSeed: marker, schemaVersion: 1 });
for (let i = 0; i < 25; i++) support.maintenanceRequests.insertOne({ studentId: userIds[(i + 10) % 80], roomId: rooms[i % rooms.length]._id, category: ['Electrical', 'Plumbing', 'Furniture', 'Cleaning'][i % 4], description: 'Fictional seeded maintenance request.', priority: i % 6 === 0 ? 'high' : 'normal', status: ['open', 'assigned', 'in_progress', 'resolved'][i % 4], assignedTo: null, createdAt: new Date(`2026-${String((i % 6) + 1).padStart(2, '0')}-15T00:00:00Z`), demoSeed: marker, schemaVersion: 1 });
for (let i = 0; i < 35; i++) analytics.reviews.insertOne({ studentId: userIds[i % 80], rating: 1 + (i % 5), comment: ['Comfortable rooms', 'Good cleanliness', 'Internet can improve', 'Helpful staff', 'Quiet environment'][i % 5], createdAt: new Date(`2026-${String((i % 6) + 1).padStart(2, '0')}-25T00:00:00Z`), demoSeed: marker, schemaVersion: 1 });
printjson({ marker, students: identity.students.countDocuments({ demoSeed: marker }), rooms: roomsDb.rooms.countDocuments({ demoSeed: marker }), activeAllocations: roomsDb.allocations.countDocuments({ demoSeed: marker, status: 'active' }), bills: finance.bills.countDocuments({ demoSeed: marker }), payments: finance.payments.countDocuments({ demoSeed: marker }), complaints: support.complaints.countDocuments({ demoSeed: marker }), maintenance: support.maintenanceRequests.countDocuments({ demoSeed: marker }), reviews: analytics.reviews.countDocuments({ demoSeed: marker }) });
