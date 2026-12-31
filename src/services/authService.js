const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) {
    const error = new Error("Authentication is not configured securely");
    error.status = 503;
    throw error;
  }
  return value;
}

function validateEmail(value) {
  if (typeof value !== "string") throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error("Enter a valid email address"), { status: 400 });
  }
  return email;
}

function issueToken(user) {
  return jwt.sign({ sub: user._id.toString() }, secret(), { expiresIn: "2h", issuer: "cat-cpn-cloud", audience: "cat-cpn-cloud-users" });
}

async function register({ email, password }) {
  const normalizedEmail = validateEmail(email);
  if (typeof password !== "string" || password.length < 10 || password.length > 128) {
    throw Object.assign(new Error("Password must be between 10 and 128 characters"), { status: 400 });
  }
  const existing = await User.exists({ email: normalizedEmail });
  if (existing) throw Object.assign(new Error("An account with this email already exists"), { status: 409 });
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ email: normalizedEmail, passwordHash });
  return { token: issueToken(user), tokenType: "Bearer", expiresIn: 7200, user: { id: user._id, email: user.email } };
}

async function login({ email, password }) {
  const normalizedEmail = validateEmail(email);
  if (typeof password !== "string" || !password) {
    throw Object.assign(new Error("Email or password is incorrect"), { status: 401 });
  }
  const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");
  if (!user || user.status !== "active" || !(await bcrypt.compare(password, user.passwordHash))) {
    throw Object.assign(new Error("Email or password is incorrect"), { status: 401 });
  }
  return { token: issueToken(user), tokenType: "Bearer", expiresIn: 7200, user: { id: user._id, email: user.email } };
}

module.exports = { register, login };
