const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Authenticate requests using a Bearer JWT token.
 */
const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a Bearer token.', 401);
  }

  const token = authHeader.split(' ')[1];
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500);
  }

  const decoded = jwt.verify(token, secret);
  const user = await User.findById(decoded.id);

  if (!user || !user.isActive) {
    throw new AppError('User belonging to this token is no longer active.', 401);
  }

  req.user = user;
  next();
});

/**
 * Restrict route access to specific user roles.
 * @param  {...string} roles
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(`Role '${req.user.role}' is not authorized to perform this action.`, 403)
      );
    }
    return next();
  };
}

module.exports = { protect, authorize };
