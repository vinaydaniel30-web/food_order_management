const express = require('express');
const {
  getMenuItem,
  updateMenuItem,
  deleteMenuItem,
} = require('../controllers/menuController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router
  .route('/:id')
  .get(getMenuItem)
  .patch(protect, authorize('restaurant_owner', 'staff', 'admin'), updateMenuItem)
  .delete(protect, authorize('restaurant_owner', 'admin'), deleteMenuItem);

module.exports = router;
