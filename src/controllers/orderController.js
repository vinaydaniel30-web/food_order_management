const Restaurant = require('../models/Restaurant');
const { MenuItem } = require('../models/MenuItem');
const {
  Order,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ALLOWED_STATUS_TRANSITIONS,
} = require('../models/Order');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertRestaurantAccess } = require('../utils/permissions');

function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}

/**
 * POST /api/orders
 * Customer places a new order. Totals are computed server-side from current MenuItems.
 */
const createOrder = asyncHandler(async (req, res) => {
  const {
    restaurantId,
    items,
    orderType = 'delivery',
    deliveryAddress,
    tableNumber,
    specialInstructions,
  } = req.body;

  if (!restaurantId) {
    throw new AppError('restaurantId is required.', 400);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least one order item is required.', 400);
  }

  const restaurant = await Restaurant.findOne({ _id: restaurantId, isActive: true });
  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }
  if (!restaurant.isOpen) {
    throw new AppError('This restaurant is currently closed and not accepting orders.', 400);
  }

  if (orderType === 'delivery' && (!deliveryAddress || !deliveryAddress.street || !deliveryAddress.city)) {
    throw new AppError('Delivery orders require a deliveryAddress with street and city.', 400);
  }
  if (orderType === 'dine_in' && !tableNumber) {
    throw new AppError('Dine-in orders require a tableNumber.', 400);
  }

  // Merge duplicate menuItemIds in the request payload
  const quantityByItemId = new Map();
  for (const entry of items) {
    if (!entry.menuItemId) {
      throw new AppError('Each item must specify menuItemId.', 400);
    }
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new AppError('Item quantity must be a positive integer.', 400);
    }
    const key = String(entry.menuItemId);
    quantityByItemId.set(key, (quantityByItemId.get(key) || 0) + qty);
  }

  const itemIds = Array.from(quantityByItemId.keys());
  const menuItems = await MenuItem.find({
    _id: { $in: itemIds },
    restaurant: restaurant._id,
  });

  if (menuItems.length !== itemIds.length) {
    throw new AppError('One or more menu items do not exist for this restaurant.', 400);
  }

  let subtotal = 0;
  const orderItems = menuItems.map((menuItem) => {
    if (!menuItem.isAvailable) {
      throw new AppError(`Menu item "${menuItem.name}" is currently unavailable.`, 400);
    }
    const quantity = quantityByItemId.get(menuItem._id.toString());
    const itemSubtotal = roundCurrency(menuItem.price * quantity);
    subtotal = roundCurrency(subtotal + itemSubtotal);

    return {
      menuItem: menuItem._id,
      name: menuItem.name,
      price: menuItem.price,
      quantity,
      subtotal: itemSubtotal,
    };
  });

  const taxRate = Number(process.env.TAX_RATE ?? 0.05);
  const configuredDeliveryFee = Number(process.env.DELIVERY_FEE ?? 40);
  const taxAmount = roundCurrency(subtotal * taxRate);
  const deliveryFee = orderType === 'delivery' ? configuredDeliveryFee : 0;
  const totalAmount = roundCurrency(subtotal + taxAmount + deliveryFee);

  const order = await Order.create({
    customer: req.user._id,
    restaurant: restaurant._id,
    items: orderItems,
    orderType,
    deliveryAddress: orderType === 'delivery' ? deliveryAddress : undefined,
    tableNumber: orderType === 'dine_in' ? tableNumber : undefined,
    subtotal,
    taxAmount,
    deliveryFee,
    totalAmount,
    specialInstructions,
    status: 'pending',
    statusHistory: [
      {
        status: 'pending',
        changedBy: req.user._id,
        note: 'Order placed',
      },
    ],
  });

  res.status(201).json({
    success: true,
    order,
  });
});

/**
 * GET /api/orders/my
 */
const getMyOrders = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;
  const filter = { customer: req.user._id };
  if (status) filter.status = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('restaurant', 'name address phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    orders,
  });
});

/**
 * GET /api/orders/restaurant/:restaurantId
 */
const getRestaurantOrders = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findById(req.params.restaurantId);
  assertRestaurantAccess(req.user, restaurant);

  const { status, orderType, page = 1, limit = 20 } = req.query;
  const filter = { restaurant: restaurant._id };
  if (status) filter.status = status;
  if (orderType) filter.orderType = orderType;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customer', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    orders,
  });
});

/**
 * GET /api/orders/:id
 */
const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id)
    .populate('customer', 'name email phone')
    .populate('restaurant', 'name address phone owner');

  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  const isCustomer = order.customer._id.toString() === req.user._id.toString();
  if (!isCustomer) {
    assertRestaurantAccess(req.user, order.restaurant);
  }

  res.json({
    success: true,
    order,
  });
});

/**
 * PATCH /api/orders/:id/status
 * Restaurant owner, assigned staff, or admin advances order status.
 */
const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!status || !ORDER_STATUSES.includes(status)) {
    throw new AppError(`Invalid status. Allowed: ${ORDER_STATUSES.join(', ')}.`, 400);
  }

  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  const restaurant = await Restaurant.findById(order.restaurant);
  assertRestaurantAccess(req.user, restaurant);

  const allowedNext = ALLOWED_STATUS_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      `Cannot transition order from '${order.status}' to '${status}'.`,
      400
    );
  }

  order.status = status;
  order.statusHistory.push({
    status,
    changedBy: req.user._id,
    note: note || `Status updated to ${status}`,
  });

  await order.save();

  res.json({
    success: true,
    order,
  });
});

/**
 * PATCH /api/orders/:id/payment
 */
const updatePaymentStatus = asyncHandler(async (req, res) => {
  const { paymentStatus } = req.body;
  if (!paymentStatus || !PAYMENT_STATUSES.includes(paymentStatus)) {
    throw new AppError(`Invalid paymentStatus. Allowed: ${PAYMENT_STATUSES.join(', ')}.`, 400);
  }

  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  const restaurant = await Restaurant.findById(order.restaurant);
  assertRestaurantAccess(req.user, restaurant);

  order.paymentStatus = paymentStatus;
  await order.save();

  res.json({
    success: true,
    order,
  });
});

/**
 * PATCH /api/orders/:id/cancel
 * Customers can cancel their own pending/confirmed orders; restaurant managers can cancel any active order.
 */
const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (order.status === 'delivered' || order.status === 'cancelled') {
    throw new AppError(`Order is already '${order.status}' and cannot be cancelled.`, 400);
  }

  const isCustomer = order.customer.toString() === req.user._id.toString();
  if (isCustomer) {
    if (!['pending', 'confirmed'].includes(order.status)) {
      throw new AppError(
        'Orders already being prepared or delivered cannot be cancelled by customer.',
        400
      );
    }
  } else {
    const restaurant = await Restaurant.findById(order.restaurant);
    assertRestaurantAccess(req.user, restaurant);
  }

  order.status = 'cancelled';
  if (order.paymentStatus === 'paid') {
    order.paymentStatus = 'refunded';
  }
  order.statusHistory.push({
    status: 'cancelled',
    changedBy: req.user._id,
    note: req.body.reason || 'Order cancelled',
  });

  await order.save();

  res.json({
    success: true,
    order,
  });
});

module.exports = {
  createOrder,
  getMyOrders,
  getRestaurantOrders,
  getOrderById,
  updateOrderStatus,
  updatePaymentStatus,
  cancelOrder,
};
