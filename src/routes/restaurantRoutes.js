const express = require('express');
const {
  createRestaurant,
  listRestaurants,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  addStaffMember,
  getRestaurantAnalytics,
} = require('../controllers/restaurantController');
const { getRestaurantMenu, createMenuItem } = require('../controllers/menuController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router
  .route('/')
  .get(listRestaurants)
  .post(protect, authorize('restaurant_owner', 'admin'), createRestaurant);

router
  .route('/:id')
  .get(getRestaurant)
  .patch(protect, authorize('restaurant_owner', 'admin'), updateRestaurant)
  .delete(protect, authorize('restaurant_owner', 'admin'), deleteRestaurant);

router.post(
  '/:id/staff',
  protect,
  authorize('restaurant_owner', 'admin'),
  addStaffMember
);

router.get(
  '/:id/analytics',
  protect,
  authorize('restaurant_owner', 'admin'),
  getRestaurantAnalytics
);

// Nested restaurant menu endpoints
router
  .route('/:restaurantId/menu')
  .get(getRestaurantMenu)
  .post(protect, authorize('restaurant_owner', 'staff', 'admin'), createMenuItem);

module.exports = router;
