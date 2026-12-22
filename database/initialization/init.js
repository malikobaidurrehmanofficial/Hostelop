const dbRef = db.getSiblingDB('hostel_management');
const collections = ['users', 'students', 'staff', 'rooms', 'allocations', 'bills', 'payments', 'paymentBuckets', 'complaints', 'maintenanceRequests', 'reviews', 'hostelStats', 'reportingProjections', 'migrationHistory', 'academicDemoCrud'];
for (const collection of collections) if (!dbRef.getCollectionNames().includes(collection)) dbRef.createCollection(collection);
print('hostel_management collections created. Apply validators and indexes next.');
