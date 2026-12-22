'use strict';
const bcrypt = require('bcryptjs');
const { createApp, runMongoTransaction } = require('../../../utils/runtime');

function inputError(message) {
  const error = new Error(message);
  error.status = 400;
  error.publicMessage = message;
  return error;
}

function normalizeEmail(value) {
  if (typeof value !== 'string') throw inputError('A valid email address is required');
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) throw inputError('A valid email address is required');
  return email;
}

function normalizeRegistrationNumber(value) {
  if (typeof value !== 'string') throw inputError('Registration number is required');
  const registrationNumber = value.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(registrationNumber)) throw inputError('Registration number must contain 3-30 letters, numbers or hyphens');
  return registrationNumber;
}

function normalizePhone(value) {
  if (typeof value !== 'string') throw inputError('Phone number is required');
  const phone = value.trim().replace(/\s+/g, ' ');
  if (!/^[+0-9][0-9A-Za-z ()-]{6,19}$/.test(phone) || (phone.match(/[0-9]/g) || []).length < 4) throw inputError('Enter a valid phone number');
  return phone;
}

function validateStudentPayload(body, { includePassword = true } = {}) {
  const required = ['email', 'name', 'registrationNumber', 'department', 'semester', 'phone'];
  if (includePassword) required.push('password');
  for (const field of required) if (body[field] === undefined || body[field] === '') throw inputError(`${field} is required`);
  const name = String(body.name).trim();
  const department = String(body.department).trim();
  const semester = Number(body.semester);
  if (name.length < 2 || name.length > 100) throw inputError('Name must contain 2-100 characters');
  if (!department || department.length > 100) throw inputError('Department is required and must be at most 100 characters');
  if (!Number.isInteger(semester) || semester < 1 || semester > 12) throw inputError('Semester must be an integer from 1 to 12');
  if (includePassword && (typeof body.password !== 'string' || body.password.length < 8)) throw inputError('Password must contain at least 8 characters');
  return { email: normalizeEmail(body.email), name, registrationNumber: normalizeRegistrationNumber(body.registrationNumber), department, semester, phone: normalizePhone(body.phone) };
}

function duplicateError(error) {
  if (error.code !== 11000) return error;
  error.status = 409;
  const key = Object.keys(error.keyPattern || {})[0] || '';
  error.publicMessage = key === 'email' ? 'Email already exists' : key === 'registrationNumber' ? 'Registration number already exists' : key === 'phone' ? 'Phone number already exists' : 'A student or user with these details already exists';
  return error;
}

function validateNewPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw inputError('Password must contain 8-128 characters');
  return value;
}

createApp({
  name: 'identity-service', port: Number(process.env.IDENTITY_PORT || 3001), dbName: 'identity_db', publicPaths: ['/auth/login', '/auth/register'],
  configure: async ({ app, db, client, authenticate, authorize, id, tokenFor }) => {
    const users = () => db.collection('users'); const students = () => db.collection('students'); const staff = () => db.collection('staff');
    app.patch('/auth/password', authenticate, async (req, res, next) => { try { if (!req.body.currentPassword) throw inputError('Current password is required'); const newPassword = validateNewPassword(req.body.newPassword); const user = await users().findOne({ _id: id(req.user.sub), active: { $ne: false } }); if (!user || !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) return res.status(401).json({ error: 'Current password is incorrect' }); await users().updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(newPassword, 12), passwordChangedAt: new Date(), updatedAt: new Date() } }); res.json({ message: 'Password changed successfully' }); } catch (e) { next(e); } });
    app.post('/students/:id/reset-password', authenticate, authorize('admin'), async (req, res, next) => { try { const newPassword = validateNewPassword(req.body.newPassword); const result = await users().updateOne({ _id: id(req.params.id), role: 'student' }, { $set: { passwordHash: await bcrypt.hash(newPassword, 12), passwordChangedAt: new Date(), updatedAt: new Date() } }); if (!result.matchedCount) return res.status(404).json({ error: 'Student account not found' }); res.json({ message: 'Student password reset successfully' }); } catch (e) { next(e); } });
    app.post('/auth/register', async (req, res, next) => {
      try {
        const data = validateStudentPayload(req.body);
        const now = new Date();
        let userId;
        await runMongoTransaction(client, async session => {
          const userResult = await users().insertOne({ email: data.email, passwordHash: await bcrypt.hash(req.body.password, 12), name: data.name, role: 'student', active: true, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
          userId = userResult.insertedId;
          await students().insertOne({ userId, userEmail: data.email, registrationNumber: data.registrationNumber, name: data.name, department: data.department, semester: data.semester, status: 'active', address: req.body.address || {}, phone: data.phone, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
        });
        res.status(201).json({ id: userId, email: data.email, role: 'student' });
      } catch (error) { next(duplicateError(error)); }
    });
    app.post('/auth/login', async (req, res, next) => { try { if (!req.body.email || !req.body.password) throw inputError('Email and password are required'); const user = await users().findOne({ email: normalizeEmail(req.body.email), active: { $ne: false } }); if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) return res.status(401).json({ error: 'Invalid email or password' }); res.json({ token: tokenFor(user), user: { id: user._id, email: user.email, name: user.name, role: user.role } }); } catch (e) { next(e); } });
    app.get('/students', authenticate, authorize('admin', 'warden'), async (req, res, next) => { try { const page = Math.max(Number(req.query.page || 1), 1); const limit = Math.min(Number(req.query.limit || 10), 100); const filter = {}; if (req.query.search) filter.$or = [{ name: { $regex: req.query.search, $options: 'i' } }, { registrationNumber: { $regex: req.query.search, $options: 'i' } }]; if (req.query.department) filter.department = req.query.department; if (req.query.semester) filter.semester = Number(req.query.semester); if (req.query.status) filter.status = req.query.status; const [items, total] = await Promise.all([students().find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(), students().countDocuments(filter)]); res.json({ items, page, limit, total, pages: Math.ceil(total / limit) }); } catch (e) { next(e); } });
    app.post('/students', authenticate, authorize('admin'), async (req, res, next) => {
      try {
        const data = validateStudentPayload(req.body);
        const now = new Date();
        let userId;
        await runMongoTransaction(client, async session => {
          const userResult = await users().insertOne({ email: data.email, passwordHash: await bcrypt.hash(req.body.password, 12), name: data.name, role: 'student', active: true, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
          userId = userResult.insertedId;
          await students().insertOne({ userId, userEmail: data.email, registrationNumber: data.registrationNumber, name: data.name, department: data.department, semester: data.semester, status: 'active', address: req.body.address || {}, phone: data.phone, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
        });
        res.status(201).json({ id: userId, message: 'Student created successfully' });
      } catch (error) { next(duplicateError(error)); }
    });
    app.get('/students/me', authenticate, async (req, res, next) => { try { const profile = await students().findOne({ userId: id(req.user.sub) }); profile ? res.json(profile) : res.status(404).json({ error: 'Profile not found' }); } catch (e) { next(e); } });
    app.get('/students/:id', authenticate, async (req, res, next) => { try { if (req.user.role === 'student' && req.user.sub !== req.params.id) return res.status(403).json({ error: 'Private record' }); const profile = await students().findOne({ userId: id(req.params.id) }); profile ? res.json(profile) : res.status(404).json({ error: 'Student not found' }); } catch (e) { next(e); } });
    app.patch('/students/:id', authenticate, async (req, res, next) => { try { if (req.user.role === 'student' && req.user.sub !== req.params.id) return res.status(403).json({ error: 'Private record' }); const allowed = req.user.role === 'admin' ? ['name', 'address', 'phone', 'department', 'semester'] : ['name', 'address', 'phone']; const update = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key))); if (update.name !== undefined) { update.name = String(update.name).trim(); if (update.name.length < 2 || update.name.length > 100) throw inputError('Name must contain 2-100 characters'); } if (update.phone !== undefined) update.phone = normalizePhone(update.phone); if (update.department !== undefined) { update.department = String(update.department).trim(); if (!update.department || update.department.length > 100) throw inputError('Department is required and must be at most 100 characters'); } if (update.semester !== undefined) { update.semester = Number(update.semester); if (!Number.isInteger(update.semester) || update.semester < 1 || update.semester > 12) throw inputError('Semester must be an integer from 1 to 12'); } update.updatedAt = new Date(); const result = await students().updateOne({ userId: id(req.params.id) }, { $set: update, $inc: { version: 1 } }); if (!result.matchedCount) return res.status(404).json({ error: 'Student not found' }); if (update.name) await users().updateOne({ _id: id(req.params.id) }, { $set: { name: update.name, updatedAt: new Date() } }); res.json({ modified: result.modifiedCount }); } catch (error) { next(duplicateError(error)); } });
    app.patch('/students/:id/status', authenticate, authorize('admin'), async (req, res, next) => { try { if (!['active', 'inactive', 'graduated'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid student status' }); const result = await students().updateOne({ userId: id(req.params.id) }, { $set: { status: req.body.status, updatedAt: new Date() } }); await users().updateOne({ _id: id(req.params.id) }, { $set: { active: req.body.status === 'active' } }); res.json({ modified: result.modifiedCount }); } catch (e) { next(e); } });
    app.get('/staff', authenticate, authorize('admin', 'warden'), async (req, res, next) => { try { const filter = {}; if (req.query.staffType) filter.staffType = req.query.staffType; if (req.query.active !== undefined) filter.active = req.query.active === 'true'; res.json({ items: await staff().find(filter).sort({ createdAt: -1 }).toArray() }); } catch (e) { next(e); } });
    app.post('/staff', authenticate, authorize('admin'), async (req, res, next) => { try { if (!req.body.name || !req.body.staffType) throw inputError('name and staffType are required'); if (!['warden', 'guard', 'cleaner', 'kitchen'].includes(req.body.staffType)) throw inputError('Invalid staff type'); const result = await staff().insertOne({ name: String(req.body.name).trim(), staffType: req.body.staffType, active: true, employeeCode: req.body.employeeCode || `STAFF-${Date.now()}`, attributes: req.body.attributes || {}, contact: req.body.contact || {}, schemaVersion: 1, createdAt: new Date() }); res.status(201).json({ id: result.insertedId }); } catch (e) { next(duplicateError(e)); } });
    app.patch('/staff/:id', authenticate, authorize('admin'), async (req, res, next) => { try { const allowed = ['name', 'staffType', 'active', 'attributes', 'contact']; const update = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key))); update.updatedAt = new Date(); const result = await staff().updateOne({ _id: id(req.params.id) }, { $set: update }); result.modifiedCount ? res.json({ updated: true }) : res.status(404).json({ error: 'Staff member not found' }); } catch (e) { next(e); } });
  }
});
