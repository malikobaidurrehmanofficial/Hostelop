const app = db.getSiblingDB('hostel_management');
const defs = [
  ['students', { $jsonSchema: { bsonType: 'object', required: ['userId', 'registrationNumber', 'name', 'department', 'semester', 'phone', 'status', 'schemaVersion'], properties: { registrationNumber: { bsonType: 'string', minLength: 3, maxLength: 30, pattern: '^[A-Z0-9][A-Z0-9-]*$' }, name: { bsonType: 'string', minLength: 2, maxLength: 100 }, department: { bsonType: 'string', minLength: 1, maxLength: 100 }, semester: { bsonType: ['int', 'long'], minimum: 1, maximum: 12 }, phone: { bsonType: 'string', minLength: 7, maxLength: 20 }, status: { enum: ['active', 'inactive', 'graduated'] } } } }],
  ['staff', { $jsonSchema: { bsonType: 'object', required: ['name', 'staffType', 'active', 'schemaVersion'] } }],
  ['allocations', { $jsonSchema: { bsonType: 'object', required: ['studentId', 'roomId', 'status', 'startDate', 'schemaVersion'], properties: { status: { enum: ['active', 'vacated', 'cancelled'] }, startDate: { bsonType: 'date' } } } }],
  ['bills', { $jsonSchema: { bsonType: 'object', required: ['studentId', 'amount', 'paidAmount', 'balance', 'status', 'schemaVersion'], properties: { balance: { bsonType: ['int', 'long', 'double'], minimum: 0 }, status: { enum: ['unpaid', 'partial', 'paid'] } } } }],
  ['payments', { $jsonSchema: { bsonType: 'object', required: ['billId', 'studentId', 'amount', 'idempotencyKey', 'paidAt'] } }],
  ['complaints', { $jsonSchema: { bsonType: 'object', required: ['studentId', 'category', 'status', 'priority'] } }],
  ['maintenanceRequests', { $jsonSchema: { bsonType: 'object', required: ['studentId', 'category', 'status', 'priority'] } }],
  ['reviews', { $jsonSchema: { bsonType: 'object', required: ['studentId', 'rating', 'comment', 'schemaVersion'], properties: { rating: { bsonType: ['int', 'long'], minimum: 1, maximum: 5 } } } }]
];
for (const [collection, validator] of defs) app.runCommand({ collMod: collection, validator, validationLevel: 'moderate', validationAction: 'error' });
print('hostel_management validators applied.');
