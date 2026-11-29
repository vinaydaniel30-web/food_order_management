require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { User } = require('../models/User');
const Restaurant = require('../models/Restaurant');
const { MenuItem } = require('../models/MenuItem');

async function seedDatabase() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Restaurant.deleteMany({}),
    MenuItem.deleteMany({}),
  ]);

  const owner = await User.create({
    name: 'Aarav Sharma',
    email: 'owner@spicegarden.com',
    password: 'Password123!',
    role: 'restaurant_owner',
    phone: '+91-9876543210',
  });

  const customer = await User.create({
    name: 'Priya Nair',
    email: 'customer@example.com',
    password: 'Password123!',
    role: 'customer',
    phone: '+91-9123456789',
    address: {
      street: '42 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
    },
  });

  const restaurant = await Restaurant.create({
    name: 'Spice Garden Kitchen',
    description: 'Authentic North & South Indian dining and delivery',
    cuisine: ['Indian', 'Tandoor', 'Biryani'],
    address: {
      street: '18 Indiranagar 100ft Rd',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
    },
    phone: '+91-80-41234567',
    openingHours: { open: '10:00', close: '23:00' },
    isOpen: true,
    owner: owner._id,
  });

  const staff = await User.create({
    name: 'Vikram Rao',
    email: 'staff@spicegarden.com',
    password: 'Password123!',
    role: 'staff',
    restaurant: restaurant._id,
  });

  await MenuItem.insertMany([
    {
      restaurant: restaurant._id,
      name: 'Paneer Tikka',
      description: 'Char-grilled cottage cheese marinated in spiced yogurt',
      price: 260,
      category: 'appetizer',
      isVegetarian: true,
      preparationTimeMinutes: 15,
    },
    {
      restaurant: restaurant._id,
      name: 'Hyderabadi Chicken Biryani',
      description: 'Slow-cooked dum biryani with saffron basmati rice',
      price: 340,
      category: 'main_course',
      isVegetarian: false,
      preparationTimeMinutes: 25,
    },
    {
      restaurant: restaurant._id,
      name: 'Mango Lassi',
      description: 'Chilled Alphonso mango yogurt drink',
      price: 120,
      category: 'beverage',
      isVegetarian: true,
      preparationTimeMinutes: 5,
    },
  ]);

  console.log('Seeded database successfully:');
  console.log(`Owner: ${owner.email}`);
  console.log(`Staff: ${staff.email}`);
  console.log(`Customer: ${customer.email}`);
  console.log(`Restaurant: ${restaurant.name} (${restaurant._id})`);

  await mongoose.disconnect();
}

seedDatabase().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
