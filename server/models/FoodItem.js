const mongoose = require('mongoose');
const { isValidHttpUrl } = require('../utils/validators');

const foodItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Food name cannot be empty'],
      trim: true,
      minlength: [2, 'Food name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Please provide food description'],
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    price: {
      type: Number,
      required: [true, 'Please provide price'],
      min: [0.01, 'Price must be greater than zero'],
      validate: {
        validator: (val) => typeof val === 'number' && Number.isFinite(val) && val > 0,
        message: 'Price must be greater than zero',
      },
    },
    category: {
      type: String,
      required: [true, 'Please select category'],
      trim: true,
      maxlength: [50, 'Category cannot exceed 50 characters'],
      default: 'Snacks',
    },
    image: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (val) => !val || isValidHttpUrl(val),
        message: 'Image must be a valid http or https URL',
      },
    },
    available: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('FoodItem', foodItemSchema);
