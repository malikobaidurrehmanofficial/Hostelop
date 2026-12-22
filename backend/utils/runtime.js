'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { MongoClient, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');

const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27018/hostel_management?replicaSet=rs0';
const jwtSecret = process.env.JWT_SECRET || 'development-only-change-me';

function tokenFor(user) {
  return jwt.sign({ sub: String(user._id), email: user.email, role: user.role, name: user.name }, jwtSecret, { expiresIn: process.env.JWT_EXPIRES_IN || '2h' });
}
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' });
  try { req.user = jwt.verify(header.slice(7), jwtSecret); next(); } catch { return res.status(401).json({ error: 'Invalid or expired token' }); }
}
function authorize(...roles) { return (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Insufficient permissions' }); }
function id(value) { return ObjectId.isValid(value) ? new ObjectId(value) : value; }
function safeError(res, error) { console.error(error); return res.status(error.status || 500).json({ error: error.publicMessage || 'Internal server error' }); }
function validate(body, fields) { for (const field of fields) if (body[field] === undefined || body[field] === '') { const e = new Error(`${field} is required`); e.status = 400; e.publicMessage = e.message; throw e; } }
async function runMongoTransaction(client, work) {
  if (!client) { const error = new Error('MongoDB is unavailable'); error.status = 503; throw error; }
  const session = client.startSession();
  try {
    await session.withTransaction(() => work(session), { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
  } catch (error) {
    if (error.codeName === 'IllegalOperation' || error.codeName === 'NoReplicationEnabled' || /replica set/i.test(error.message || '')) { error.status = 503; error.publicMessage = 'MongoDB replica set rs0 is required for this transaction'; }
    throw error;
  } finally { await session.endSession(); }
}

async function createApp({ name, port, dbName, configure, publicPaths = [] }) {
  if (global.__hostelModularRuntime) {
    const { app, database, client } = global.__hostelModularRuntime;
    const setup = Promise.resolve(configure({ app, db: database, client, authenticate, authorize, tokenFor, id, validate, safeError })).then(() => ({ app, server: null, client }));
    global.__hostelModularRuntime.promises.push(setup);
    return setup;
  }
  const app = express();
  app.use(helmet()); app.use(cors()); app.use(express.json({ limit: '1mb' }));
  app.use(rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false }));
  let client; let database; let dbError = null;
  try { client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 2500 }); await client.connect(); database = client.db('hostel_management'); }
  catch (error) { dbError = error; console.error(`${name} database unavailable: ${error.message}`); }
  app.locals.db = database; app.locals.client = client; app.locals.dbError = () => dbError;
  app.get('/health', (req, res) => res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'degraded', service: name, database: dbName, databaseConnected: Boolean(database) }));
  app.get('/live', (req, res) => res.json({ status: 'ok', service: name }));
  app.get('/ready', (req, res) => res.status(database ? 200 : 503).json({ ready: Boolean(database), service: name }));
  app.get('/metrics', (req, res) => { res.type('text/plain').send(`# HELP hostel_service_info Service information\n# TYPE hostel_service_info gauge\nhostel_service_info{service="${name}"} 1\n`); });
  app.use((req, res, next) => { if (publicPaths.includes(req.path)) return next(); return next(); });
  if (configure) await configure({ app, db: database, client, authenticate, authorize, tokenFor, id, validate, safeError });
  app.use((error, req, res, next) => safeError(res, error));
  const server = app.listen(port, () => console.log(JSON.stringify({ event: 'service_started', name, port, database: dbName, databaseConnected: Boolean(database) })));
  return { app, server, client };
}

module.exports = { createApp, authenticate, authorize, tokenFor, id, validate, safeError, runMongoTransaction, jwtSecret, mongoUri };
