const AppError = require('./AppError');

/**
 * Check whether the authenticated user can manage a given restaurant.
 * Allows admin, the restaurant owner, or staff assigned to that restaurant.
 * @param {object} user - Authenticated user document.
 * @param {object} restaurant - Restaurant document.
 * @param {object} [options]
 * @param {boolean} [options.allowStaff=true] - Whether assigned staff are permitted.
 */
function assertRestaurantAccess(user, restaurant, { allowStaff = true } = {}) {
  if (!restaurant || !restaurant.isActive) {
    throw new AppError('Restaurant not found.', 404);
  }

  if (user.role === 'admin') {
    return;
  }

  const isOwner = restaurant.owner.toString() === user._id.toString();
  if (isOwner) {
    return;
  }

  if (
    allowStaff &&
    user.role === 'staff' &&
    user.restaurant &&
    user.restaurant.toString() === restaurant._id.toString()
  ) {
    return;
  }

  throw new AppError('You are not authorized to manage this restaurant.', 403);
}

module.exports = { assertRestaurantAccess };
