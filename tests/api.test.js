const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-jwt';
process.env.TAX_RATE = '0.05';
process.env.DELIVERY_FEE = '40';

const app = require('../src/app');

let mongoServer;
let ownerToken;
let customerToken;
let staffToken;
let restaurantId;
let menuItemId;
let orderId;

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test('Health check responds with ok', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.status, 'ok');
});

test('Register restaurant owner and customer, reject admin self-registration', async () => {
  const adminRes = await request(app).post('/api/auth/register').send({
    name: 'Fake Admin',
    email: 'admin@test.com',
    password: 'Password123!',
    role: 'admin',
  });
  assert.equal(adminRes.status, 400);

  const ownerRes = await request(app).post('/api/auth/register').send({
    name: 'Owner One',
    email: 'owner@test.com',
    password: 'Password123!',
    role: 'restaurant_owner',
  });
  assert.equal(ownerRes.status, 201);
  assert.ok(ownerRes.body.token);
  ownerToken = ownerRes.body.token;

  const customerRes = await request(app).post('/api/auth/register').send({
    name: 'Customer One',
    email: 'customer@test.com',
    password: 'Password123!',
  });
  assert.equal(customerRes.status, 201);
  assert.equal(customerRes.body.user.role, 'customer');
  customerToken = customerRes.body.token;
});

test('Owner creates restaurant, adds staff, and adds menu item; customer cannot create restaurant', async () => {
  const forbiddenRes = await request(app)
    .post('/api/restaurants')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      name: 'Unauthorized Cafe',
      address: { street: '1 Main', city: 'Mumbai' },
      phone: '9999999999',
    });
  assert.equal(forbiddenRes.status, 403);

  const restRes = await request(app)
    .post('/api/restaurants')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      name: 'Bistro Express',
      description: 'Fresh bowls and wraps',
      cuisine: ['Continental', 'Healthy'],
      address: { street: '12 Park St', city: 'Bengaluru', postalCode: '560001' },
      phone: '9876543210',
    });
  assert.equal(restRes.status, 201);
  restaurantId = restRes.body.restaurant._id;

  const staffRes = await request(app)
    .post(`/api/restaurants/${restaurantId}/staff`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      name: 'Staff Member',
      email: 'staff@test.com',
      password: 'Password123!',
    });
  assert.equal(staffRes.status, 201);

  const staffLoginRes = await request(app).post('/api/auth/login').send({
    email: 'staff@test.com',
    password: 'Password123!',
  });
  assert.equal(staffLoginRes.status, 200);
  staffToken = staffLoginRes.body.token;

  const menuRes = await request(app)
    .post(`/api/restaurants/${restaurantId}/menu`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      name: 'Mediterranean Bowl',
      price: 200,
      category: 'main_course',
      isVegetarian: true,
    });
  assert.equal(menuRes.status, 201);
  menuItemId = menuRes.body.item._id;
});

test('Customer places delivery order with server-computed totals and tracks lifecycle', async () => {
  const orderRes = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      restaurantId,
      items: [{ menuItemId, quantity: 2 }],
      orderType: 'delivery',
      deliveryAddress: { street: '99 Residency Rd', city: 'Bengaluru' },
      specialInstructions: 'Ring the bell once',
    });

  assert.equal(orderRes.status, 201);
  const order = orderRes.body.order;
  orderId = order._id;

  // 2 * 200 = 400 subtotal, 5% tax = 20, deliveryFee = 40 -> total = 460
  assert.equal(order.subtotal, 400);
  assert.equal(order.taxAmount, 20);
  assert.equal(order.deliveryFee, 40);
  assert.equal(order.totalAmount, 460);
  assert.equal(order.status, 'pending');

  // Invalid jump from pending -> delivered should be rejected
  const invalidTransition = await request(app)
    .patch(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${staffToken}`)
    .send({ status: 'delivered' });
  assert.equal(invalidTransition.status, 400);

  // Staff advances order through valid states
  for (const nextStatus of ['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered']) {
    const stepRes = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: nextStatus });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.body.order.status, nextStatus);
  }

  // Customer views own orders
  const myOrdersRes = await request(app)
    .get('/api/orders/my')
    .set('Authorization', `Bearer ${customerToken}`);
  assert.equal(myOrdersRes.status, 200);
  assert.equal(myOrdersRes.body.orders.length, 1);

  // Owner checks analytics
  const analyticsRes = await request(app)
    .get(`/api/restaurants/${restaurantId}/analytics`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(analyticsRes.status, 200);
  assert.equal(analyticsRes.body.analytics.totalOrders, 1);
  assert.equal(analyticsRes.body.analytics.totalRevenue, 460);
});

test('Customer can cancel a pending order', async () => {
  const orderRes = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      restaurantId,
      items: [{ menuItemId, quantity: 1 }],
      orderType: 'pickup',
    });
  assert.equal(orderRes.status, 201);
  const pickupOrderId = orderRes.body.order._id;
  assert.equal(orderRes.body.order.deliveryFee, 0);

  const cancelRes = await request(app)
    .patch(`/api/orders/${pickupOrderId}/cancel`)
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ reason: 'Ordered by mistake' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.order.status, 'cancelled');
});
