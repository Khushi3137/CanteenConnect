const FoodItem = require('../models/FoodItem');
const {
  isNonEmptyString,
  isPositiveNumber,
  isValidHttpUrl,
  isValidObjectId,
} = require('../utils/validators');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// @desc    Get all food items with optional search & filter
// @route   GET /api/food
// @access  Public
const getFoodItems = async (req, res, next) => {
  try {
    const { search, category, available } = req.query;
    const query = {};

    // Search by name or description safely
    if (typeof search === 'string' && search.trim() !== '') {
      const safePattern = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: safePattern, $options: 'i' } },
        { description: { $regex: safePattern, $options: 'i' } },
      ];
    }

    // Filter by category
    if (typeof category === 'string' && category !== 'All' && category.trim() !== '') {
      query.category = category.trim();
    }

    // Filter by availability
    if (available !== undefined && available !== 'All' && available !== '') {
      if (available !== 'true' && available !== 'false') {
        return res.status(400).json({
          success: false,
          message: 'Invalid available filter. Allowed values: true, false, All',
        });
      }
      query.available = available === 'true';
    }

    const foodItems = await FoodItem.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: foodItems.length,
      data: foodItems,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single food item by ID
// @route   GET /api/food/:id
// @access  Public
const getFoodItemById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    const foodItem = await FoodItem.findById(req.params.id);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    res.status(200).json({
      success: true,
      data: foodItem,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new food item
// @route   POST /api/food
// @access  Private/Admin
const createFoodItem = async (req, res, next) => {
  try {
    const { name, description, price, category, image, available } = req.body || {};

    if (!isNonEmptyString(name)) {
      return res.status(400).json({
        success: false,
        message: 'Food name cannot be empty',
      });
    }

    if (name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Food name must be between 2 and 100 characters',
      });
    }

    if (!isNonEmptyString(description)) {
      return res.status(400).json({
        success: false,
        message: 'Food description cannot be empty',
      });
    }

    if (description.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Description cannot exceed 500 characters',
      });
    }

    if (!isPositiveNumber(price)) {
      return res.status(400).json({
        success: false,
        message: 'Price must be a valid number greater than zero',
      });
    }

    if (!isNonEmptyString(category) || category.trim().length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid food category (max 50 characters)',
      });
    }

    let sanitizedImage = '';
    if (image !== undefined && image !== null && image !== '') {
      if (typeof image !== 'string' || !isValidHttpUrl(image)) {
        return res.status(400).json({
          success: false,
          message: 'Image must be a valid http or https URL',
        });
      }
      sanitizedImage = image.trim();
    }

    if (available !== undefined && typeof available !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'Availability must be a boolean value (true or false)',
      });
    }

    const foodItem = await FoodItem.create({
      name: name.trim(),
      description: description.trim(),
      price: Number(Number(price).toFixed(2)),
      category: category.trim(),
      image: sanitizedImage,
      available: available !== undefined ? available : true,
    });

    res.status(201).json({
      success: true,
      message: 'Food item added successfully',
      data: foodItem,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update food item
// @route   PUT /api/food/:id
// @access  Private/Admin
const updateFoodItem = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    const existing = await FoodItem.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    const body = req.body || {};
    const updates = {};

    if (body.name !== undefined) {
      if (!isNonEmptyString(body.name)) {
        return res.status(400).json({
          success: false,
          message: 'Food name cannot be empty',
        });
      }
      if (body.name.trim().length < 2 || body.name.trim().length > 100) {
        return res.status(400).json({
          success: false,
          message: 'Food name must be between 2 and 100 characters',
        });
      }
      updates.name = body.name.trim();
    }

    if (body.description !== undefined) {
      if (!isNonEmptyString(body.description)) {
        return res.status(400).json({
          success: false,
          message: 'Food description cannot be empty',
        });
      }
      if (body.description.trim().length > 500) {
        return res.status(400).json({
          success: false,
          message: 'Description cannot exceed 500 characters',
        });
      }
      updates.description = body.description.trim();
    }

    if (body.price !== undefined) {
      if (!isPositiveNumber(body.price)) {
        return res.status(400).json({
          success: false,
          message: 'Price must be a valid number greater than zero',
        });
      }
      updates.price = Number(Number(body.price).toFixed(2));
    }

    if (body.category !== undefined) {
      if (!isNonEmptyString(body.category) || body.category.trim().length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid food category (max 50 characters)',
        });
      }
      updates.category = body.category.trim();
    }

    if (body.image !== undefined) {
      if (body.image === null || body.image === '') {
        updates.image = '';
      } else if (typeof body.image !== 'string' || !isValidHttpUrl(body.image)) {
        return res.status(400).json({
          success: false,
          message: 'Image must be a valid http or https URL',
        });
      } else {
        updates.image = body.image.trim();
      }
    }

    if (body.available !== undefined) {
      if (typeof body.available !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'Availability must be a boolean value (true or false)',
        });
      }
      updates.available = body.available;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid food item fields provided for update',
      });
    }

    const foodItem = await FoodItem.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: 'Food item updated successfully',
      data: foodItem,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete food item
// @route   DELETE /api/food/:id
// @access  Private/Admin
const deleteFoodItem = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    const foodItem = await FoodItem.findById(req.params.id);
    if (!foodItem) {
      return res.status(404).json({
        success: false,
        message: 'Food item not found',
      });
    }

    await foodItem.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Food item removed successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFoodItems,
  getFoodItemById,
  createFoodItem,
  updateFoodItem,
  deleteFoodItem,
};
