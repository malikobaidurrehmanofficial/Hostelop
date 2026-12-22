'use strict';
const { MongoClient } = require('mongodb');

const uri = process.env.MONGO_URI || 'mongodb://localhost:27018/hostel_management?replicaSet=rs0';
const labName = `hostel_transaction_lab_${Date.now()}`;

(async () => {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  await client.connect();
  const hello = await client.db('admin').command({ hello: 1 });
  if (hello.setName !== 'rs0' || !hello.isWritablePrimary) throw new Error('Transaction verification requires writable replica set rs0.');
  const db = client.db(labName);
  const rooms = db.collection('rooms'); const attempts = db.collection('allocationAttempts'); const allocations = db.collection('allocations');
  const bills = db.collection('bills'); const payments = db.collection('payments'); const buckets = db.collection('paymentBuckets');
  await rooms.insertMany([{ _id: 'final-bed', capacity: 1, occupiedBeds: 0 }, { _id: 'transfer-a', capacity: 1, occupiedBeds: 1 }, { _id: 'transfer-b', capacity: 1, occupiedBeds: 0 }]);
  await allocations.insertOne({ _id: 'allocation-1', studentId: 'student-1', roomId: 'transfer-a', status: 'active' });
  await attempts.createIndex({ studentId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });

  const rollbackSession = client.startSession();
  try { await rollbackSession.withTransaction(async () => { await attempts.insertOne({ _id: 'rollback-marker', studentId: 'rollback-student', status: 'active' }, { session: rollbackSession }); throw new Error('controlled rollback'); }); } catch (error) { if (error.message !== 'controlled rollback') throw error; } finally { await rollbackSession.endSession(); }
  const rollbackCount = await attempts.countDocuments({ _id: 'rollback-marker' });

  const allocate = async studentId => { const session = client.startSession(); try { await session.withTransaction(async () => { const room = await rooms.findOneAndUpdate({ _id: 'final-bed', occupiedBeds: { $lt: 1 } }, { $inc: { occupiedBeds: 1 } }, { session, returnDocument: 'after' }); if (!room) throw new Error('no-bed'); await attempts.insertOne({ studentId, status: 'active' }, { session }); }); return 'committed'; } catch (error) { return error.message === 'no-bed' || error.code === 11000 ? 'rejected' : `failed:${error.codeName || error.message}`; } finally { await session.endSession(); } };
  const outcomes = await Promise.all([allocate('student-a'), allocate('student-b')]);
  const finalBed = await rooms.findOne({ _id: 'final-bed' });

  const transferSession = client.startSession();
  await transferSession.withTransaction(async () => { await rooms.updateOne({ _id: 'transfer-a', occupiedBeds: { $gt: 0 } }, { $inc: { occupiedBeds: -1 } }, { session: transferSession }); await rooms.updateOne({ _id: 'transfer-b', occupiedBeds: { $lt: 1 } }, { $inc: { occupiedBeds: 1 } }, { session: transferSession }); await allocations.updateOne({ _id: 'allocation-1', status: 'active' }, { $set: { roomId: 'transfer-b' } }, { session: transferSession }); }); await transferSession.endSession();
  const transferred = await allocations.findOne({ _id: 'allocation-1' });
  const vacationSession = client.startSession(); await vacationSession.withTransaction(async () => { await rooms.updateOne({ _id: 'transfer-b', occupiedBeds: { $gt: 0 } }, { $inc: { occupiedBeds: -1 } }, { session: vacationSession }); await allocations.updateOne({ _id: 'allocation-1', status: 'active' }, { $set: { status: 'vacated' } }, { session: vacationSession }); }); await vacationSession.endSession();
  const vacated = await allocations.findOne({ _id: 'allocation-1' });

  await bills.insertOne({ _id: 'bill-1', studentId: 'student-1', amount: 1000, paidAmount: 0, balance: 1000, status: 'unpaid' });
  const paymentSession = client.startSession(); await paymentSession.withTransaction(async () => { await payments.insertOne({ _id: 'payment-1', billId: 'bill-1', amount: 400, idempotencyKey: 'lab-payment-1' }, { session: paymentSession }); await bills.updateOne({ _id: 'bill-1' }, { $set: { paidAmount: 400, balance: 600, status: 'partial' } }, { session: paymentSession }); await buckets.updateOne({ _id: 'student-1:lab' }, { $setOnInsert: { studentId: 'student-1', month: 'lab' }, $push: { payments: { paymentId: 'payment-1', amount: 400 } }, $inc: { totalAmount: 400 } }, { upsert: true, session: paymentSession }); }); await paymentSession.endSession();
  const paymentBill = await bills.findOne({ _id: 'bill-1' });
  const paymentRollbackSession = client.startSession(); try { await paymentRollbackSession.withTransaction(async () => { await payments.insertOne({ _id: 'payment-rollback', billId: 'bill-1', amount: 100 }, { session: paymentRollbackSession }); throw new Error('controlled payment rollback'); }); } catch (error) { if (error.message !== 'controlled payment rollback') throw error; } finally { await paymentRollbackSession.endSession(); }
  const result = { database: labName, rollbackCount, outcomes, committed: outcomes.filter(x => x === 'committed').length, occupiedBeds: finalBed.occupiedBeds, rollbackVerified: rollbackCount === 0, finalBedProtectionVerified: outcomes.filter(x => x === 'committed').length === 1 && finalBed.occupiedBeds === 1, transferVerified: transferred.roomId === 'transfer-b', vacationVerified: vacated.status === 'vacated', paymentCommitVerified: paymentBill.paidAmount === 400 && paymentBill.balance === 600 && await payments.countDocuments({ _id: 'payment-1' }) === 1, paymentRollbackVerified: await payments.countDocuments({ _id: 'payment-rollback' }) === 0 };
  console.log(JSON.stringify(result, null, 2)); await db.dropDatabase(); await client.close();
  if (Object.values(result).some(value => value === false)) process.exitCode = 1;
})().catch(async error => { console.error(error); process.exitCode = 1; });
