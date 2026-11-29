const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const PUBLIC_REGISTER_ROLES = ['customer', 'restaurant_owner'];

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    address: user.address,
    restaurant: user.restaurant,
    createdAt: user.createdAt,
  };
}

/**
 * POST /api/auth/register
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, address } = req.body;

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required.', 400);
  }

  const assignedRole = role || 'customer';
  if (!PUBLIC_REGISTER_ROLES.includes(assignedRole)) {
    throw new AppError(
      `Public registration only supports roles: ${PUBLIC_REGISTER_ROLES.join(', ')}.`,
      400
    );
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    role: assignedRole,
    phone,
    address,
  });

  const token = user.generateAuthToken();

  res.status(201).json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = user.generateAuthToken();

  res.json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

/**
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: sanitizeUser(req.user),
  });
});

/**
 * PATCH /api/auth/me
 */
const updateMe = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'phone', 'address'];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      req.user[field] = req.body[field];
    }
  }

  await req.user.save();

  res.json({
    success: true,
    user: sanitizeUser(req.user),
  });
});

module.exports = { register, login, getMe, updateMe };
