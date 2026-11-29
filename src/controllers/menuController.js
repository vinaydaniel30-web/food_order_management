const Restaurant = require('../models/Restaurant');
const { MenuItem } = require('../models/MenuItem');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertRestaurantAccess } = require('../utils/permissions');

/**
 * GET /api/restaurants/:restaurantId/menu
 */
const getRestaurantMenu = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({
    _id: req.params.restaurantId,
    isActive: true,
  });
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  const { category, isVegetarian, isAvailable, search } = req.query;
  const filter = { restaurant: restaurant._id };

  if (category) filter.category = category;
  if (isVegetarian !== undefined) filter.isVegetarian = isVegetarian === 'true';
  if (isAvailable !== undefined) filter.isAvailable = isAvailable === 'true';
  if (search) filter.name = new RegExp(search, 'i');

  const items = await MenuItem.find(filter).sort({ category: 1, name: 1 });

  res.json({
    success: true,
    count: items.length,
    items,
  });
});

/**
 * POST /api/restaurants/:restaurantId/menu
 */
const createMenuItem = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.restaurantId);
  assertRestaurantAccess(req.user, restaurant);

  const {
    name,
    description,
    price,
    category,
    isVegetarian,
    isAvailable,
    preparationTimeMinutes,
    imageUrl,
  } = req.body;

  const item = await MenuItem.create({
    restaurant: restaurant._id,
    name,
    description,
    price,
    category,
    isVegetarian,
    isAvailable,
    preparationTimeMinutes,
    imageUrl,
  });

  res.status(201).json({
    success: true,
    item,
  });
});

/**
 * GET /api/menu/:id
 */
const getMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id).populate('restaurant', 'name isOpen');
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }

  res.json({
    success: true,
    item,
  });
});

/**
 * PATCH /api/menu/:id
 */
const updateMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }

  const restaurant = await Restaurant.findById(item.restaurant);
  assertRestaurantAccess(req.user, restaurant);

  const editableFields = [
    'name',
    'description',
    'price',
    'category',
    'isVegetarian',
    'isAvailable',
    'preparationTimeMinutes',
    'imageUrl',
  ];

  for (const field of editableFields) {
    if (req.body[field] !== undefined) {
      item[field] = req.body[field];
    }
  }

  await item.save();

  res.json({
    success: true,
    item,
  });
});

/**
 * DELETE /api/menu/:id
 */
const deleteMenuItem = asyncHandler(async (req, res) => {
  const item = await MenuItem.findById(req.params.id);
  if (!item) {
    throw new AppError('Menu item not found.', 404);
  }

  const restaurant = await Restaurant.findById(item.restaurant);
  assertRestaurantAccess(req.user, restaurant, { allowStaff: false });

  await item.deleteOne();

  res.json({
    success: true,
    message: 'Menu item deleted successfully.',
  });
});

module.exports = {
  getRestaurantMenu,
  createMenuItem,
  getMenuItem,
  updateMenuItem,
  deleteMenuItem,
};
