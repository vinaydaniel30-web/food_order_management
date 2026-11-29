const express = require('express');
const {
  createOrder,
  getMyOrders,
  getRestaurantOrders,
  getOrderById,
  updateOrderStatus,
  updatePaymentStatus,
  cancelOrder,
} = require('../controllers/orderController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', createOrder);
router.get('/my', getMyOrders);
router.get(
  '/restaurant/:restaurantId',
  authorize('restaurant_owner', 'staff', 'admin'),
  getRestaurantOrders
);

router.get('/:id', getOrderById);
router.patch(
  '/:id/status',
  authorize('restaurant_owner', 'staff', 'admin'),
  updateOrderStatus
);
router.patch(
  '/:id/payment',
  authorize('restaurant_owner', 'staff', 'admin'),
  updatePaymentStatus
);
router.patch('/:id/cancel', cancelOrder);

module.exports = router;
