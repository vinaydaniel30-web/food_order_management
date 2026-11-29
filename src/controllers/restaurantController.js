const Restaurant = require('../models/Restaurant');
const { User } = require('../models/User');
const { Order } = require('../models/Order');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertRestaurantAccess } = require('../utils/permissions');

/**
 * POST /api/restaurants
 */
const createRestaurant = asyncHandler(async (req, res) => {
  const { name, description, cuisine, address, phone, openingHours, isOpen } = req.body;

  const restaurant = await Restaurant.create({
    name,
    description,
    cuisine,
    address,
    phone,
    openingHours,
    isOpen,
    owner: req.user._id,
  });

  res.status(201).json({
    success: true,
    restaurant,
  });
});

/**
 * GET /api/restaurants
 */
const listRestaurants = asyncHandler(async (req, res) => {
  const { city, cuisine, isOpen, search, page = 1, limit = 10 } = req.query;

  const filter = { isActive: true };
  if (city) filter['address.city'] = new RegExp(city, 'i');
  if (cuisine) filter.cuisine = { $in: [new RegExp(cuisine, 'i')] };
  if (isOpen !== undefined) filter.isOpen = isOpen === 'true';
  if (search) filter.$text = { $search: search };

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [restaurants, total] = await Promise.all([
    Restaurant.find(filter)
      .populate('owner', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Restaurant.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    restaurants,
  });
});

/**
 * GET /api/restaurants/:id
 */
const getRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({ _id: req.params.id, isActive: true }).populate(
    'owner',
    'name email'
  );

  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  res.json({
    success: true,
    restaurant,
  });
});

/**
 * PATCH /api/restaurants/:id
 */
const updateRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  assertRestaurantAccess(req.user, restaurant, { allowStaff: false });

  const editableFields = [
    'name',
    'description',
    'cuisine',
    'address',
    'phone',
    'openingHours',
    'isOpen',
  ];

  for (const field of editableFields) {
    if (req.body[field] !== undefined) {
      restaurant[field] = req.body[field];
    }
  }

  await restaurant.save();

  res.json({
    success: true,
    restaurant,
  });
});

/**
 * DELETE /api/restaurants/:id (soft delete)
 */
const deleteRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  assertRestaurantAccess(req.user, restaurant, { allowStaff: false });

  restaurant.isActive = false;
  restaurant.isOpen = false;
  await restaurant.save();

  res.json({
    success: true,
    message: 'Restaurant deactivated successfully.',
  });
});

/**
 * POST /api/restaurants/:id/staff
 * Owner or admin creates a staff account bound to this restaurant.
 */
const addStaffMember = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  assertRestaurantAccess(req.user, restaurant, { allowStaff: false });

  const { name, email, password, phone } = req.body;
  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required for staff creation.', 400);
  }

  const existing = await User.findOne({ email: email.toLowerCase().trim() });
  if (existing) {
    throw new AppError('A user with this email already exists.', 409);
  }

  const staffUser = await User.create({
    name,
    email,
    password,
    phone,
    role: 'staff',
    restaurant: restaurant._id,
  });

  res.status(201).json({
    success: true,
    staff: {
      id: staffUser._id,
      name: staffUser.name,
      email: staffUser.email,
      role: staffUser.role,
      restaurant: staffUser.restaurant,
    },
  });
});

/**
 * GET /api/restaurants/:id/analytics
 * Revenue and order breakdown for a restaurant.
 */
const getRestaurantAnalytics = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.id);
  assertRestaurantAccess(req.user, restaurant, { allowStaff: false });

  const breakdown = await Order.aggregate([
    { $match: { restaurant: restaurant._id } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        revenue: { $sum: '$totalAmount' },
      },
    },
  ]);

  const summary = {
    totalOrders: 0,
    totalRevenue: 0,
    byStatus: {},
  };

  for (const row of breakdown) {
    summary.totalOrders += row.count;
    if (row._id !== 'cancelled') {
      summary.totalRevenue += row.revenue;
    }
    summary.byStatus[row._id] = {
      count: row.count,
      revenue: Number(row.revenue.toFixed(2)),
    };
  }

  summary.totalRevenue = Number(summary.totalRevenue.toFixed(2));

  res.json({
    success: true,
    restaurantId: restaurant._id,
    analytics: summary,
  });
});

module.exports = {
  createRestaurant,
  listRestaurants,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  addStaffMember,
  getRestaurantAnalytics,
};
