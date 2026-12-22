'use strict';

const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { MongoClient } = require('mongodb');
const { mongoUri, safeError, authenticate, authorize } = require('./utils/runtime');

async function createBackend() {
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 3000 });
  await client.connect();
  const database = client.db('hostel_management');
  const app = express();
  const apiRouter = express.Router();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(rateLimit({ windowMs: 60_000, limit: 300 }));
  app.use(express.static(path.join(__dirname, '../frontend')));
  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'hostel-management-backend', database: 'hostel_management' }));
  app.get('/live', (req, res) => res.json({ status: 'ok' }));
  app.get('/ready', (req, res) => res.json({ ready: true, database: 'hostel_management' }));
  const compatGet = (route, ...handlers) => { app.get(route, ...handlers); app.get(`/api${route}`, ...handlers); };
  compatGet('/dashboard', authenticate, async (req, res, next) => { try { const [students, occupancy, allocations, dues, revenue] = await Promise.all([database.collection('students').countDocuments(), database.collection('rooms').aggregate([{ $group: { _id: null, totalBeds: { $sum: '$capacity' }, occupiedBeds: { $sum: '$occupiedBeds' }, totalRooms: { $sum: 1 } } }]).next(), database.collection('allocations').countDocuments({ status: 'active' }), database.collection('bills').aggregate([{ $match: { balance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: '$balance' } } }]).next(), database.collection('payments').aggregate([{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$amount' } } }, { $sort: { _id: -1 } }, { $limit: 1 }]).next()]); const room = occupancy || {}; res.json({ metrics: { totalStudents: students, accommodatedStudents: allocations, totalRooms: room.totalRooms || 0, totalBeds: room.totalBeds || 0, occupiedBeds: room.occupiedBeds || 0, availableBeds: (room.totalBeds || 0) - (room.occupiedBeds || 0), occupancyPercentage: room.totalBeds ? Math.round(room.occupiedBeds / room.totalBeds * 100) : 0, monthlyRevenue: revenue?.total || 0, outstandingDues: dues?.total || 0 } }); } catch (error) { next(error); } });
  compatGet('/database-reports/payment-status', authenticate, authorize('admin', 'warden'), async (req, res, next) => { try { res.json({ items: await database.collection('bills').aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' }, balance: { $sum: '$balance' } } }, { $sort: { _id: 1 } }]).toArray() }); } catch (error) { next(error); } });
  app.use('/api', (req, res, next) => { if (req.path.startsWith('/auth/')) return next(); return authenticate(req, res, next); });

  apiRouter.locals = { db: database, client, disableOutbox: true };
  const moduleApp = { locals: apiRouter.locals };
  for (const method of ['get', 'post', 'patch', 'put', 'delete']) {
    moduleApp[method] = (...args) => {
      apiRouter[method](...args);
      if (typeof args[0] === 'string') apiRouter[method](`/api${args[0]}`, ...args.slice(1));
    };
  }
  global.__hostelModularRuntime = { app: moduleApp, database, client, promises: [] };
  const modules = [
    './services/identity-service/src/server',
    './services/accommodation-service/src/server',
    './services/finance-service/src/server',
    './services/support-service/src/server',
    './services/analytics-service/src/server'
  ];
  for (const modulePath of modules) require(modulePath);
  await Promise.all(global.__hostelModularRuntime.promises);
  delete global.__hostelModularRuntime;

  app.use('/api', apiRouter);
  app.use(apiRouter);
  app.use((error, req, res, next) => safeError(res, error));
  app.use((req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));
  return { app, client, apiRouter };
}

module.exports = { createBackend };
