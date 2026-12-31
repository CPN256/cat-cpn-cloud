const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getEngine, SYSTEM_DATABASE_ID, SYSTEM_OWNER_ID } = require("./engineRuntime");

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw Object.assign(new Error("Authentication is not configured securely"), { status: 503 });
  return value;
}
function validateEmail(value) {
  if (typeof value !== "string") throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
  return email;
}
function issueToken(user) {
  return jwt.sign({ sub: user.id }, secret(), { expiresIn: "2h", issuer: "cat-cpn-cloud", audience: "cat-cpn-cloud-users" });
}
async function register({ email, password }) {
  const normalizedEmail = validateEmail(email);
  if (typeof password !== "string" || password.length < 10 || password.length > 128) throw Object.assign(new Error("Password must be between 10 and 128 characters"), { status: 400 });
  const engine = await getEngine();
  const existing = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "users", filter: { email: normalizedEmail }, limit: 1 });
  if (existing.length) throw Object.assign(new Error("An account with this email already exists"), { status: 409 });
  const user = await engine.insert({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "users", document: { email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12), status: "active" } });
  return { token: issueToken(user), tokenType: "Bearer", expiresIn: 7200, user: { id: user.id, email: normalizedEmail } };
}
async function login({ email, password }) {
  const normalizedEmail = validateEmail(email);
  if (typeof password !== "string" || !password) throw Object.assign(new Error("Email or password is incorrect"), { status: 401 });
  const engine = await getEngine();
  const matches = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "users", filter: { email: normalizedEmail }, limit: 1 });
  const user = matches[0];
  if (!user || user.data.status !== "active" || !(await bcrypt.compare(password, user.data.passwordHash))) throw Object.assign(new Error("Email or password is incorrect"), { status: 401 });
  return { token: issueToken(user), tokenType: "Bearer", expiresIn: 7200, user: { id: user.id, email: user.data.email } };
}
async function getUser(userId) {
  const engine = await getEngine();
  const users = await engine.find({ databaseId: SYSTEM_DATABASE_ID, ownerId: SYSTEM_OWNER_ID, collection: "users", limit: 500 });
  const user = users.find(item => item.id === userId && item.data.status === "active");
  return user ? { id: user.id, email: user.data.email, createdAt: user.createdAt } : null;
}
module.exports = { register, login, getUser };
