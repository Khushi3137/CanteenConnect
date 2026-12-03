const Order = require('../models/Order');
const FoodItem = require('../models/FoodItem');
const generateOrderId = require('../utils/generateOrderId');
const { isPositiveInteger, isValidObjectId } = require('../utils/validators');
const {
  getAvailablePickupDays,
  validateScheduledPickupTime,
} = require('../utils/pickupSlots');

const MAX_QUANTITY_PER_ITEM = 50;

// @desc    Get valid upcoming pickup time slots based on canteen operating hours
// @route   GET /api/orders/pickup-slots
// @access  Private
const getPickupSlots = async (req, res, next) => {
  try {
    const days = getAvailablePickupDays(new Date());
    res.status(200).json({
      success: true,
      operatingHours: {
        weekdays: '8:00 AM - 6:00 PM',
        saturday: '8:30 AM - 3:00 PM',
        sunday: 'Closed',
      },
      days,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new order
// @route   POST /api/orders
// @access  Private (Student)
const createOrder = async (req, res, next) => {
  try {
    const { items, notes, pickupType = 'Immediate', scheduledPickupTime } = req.body || {};

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart cannot be empty. Order must contain at least one item.',
      });
    }

    if (typeof pickupType !== 'string' || !['Immediate', 'Scheduled'].includes(pickupType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pickupType. Allowed values: Immediate, Scheduled.',
      });
    }

    let resolvedPickupTime = null;
    let resolvedPickupLabel = 'Immediate Preparation';

    if (pickupType === 'Scheduled') {
      const slotCheck = validateScheduledPickupTime(scheduledPickupTime, new Date());
      if (!slotCheck.valid) {
        return res.status(400).json({
          success: false,
          message: slotCheck.message,
        });
      }
      resolvedPickupTime = slotCheck.date;
      resolvedPickupLabel = slotCheck.label;
    }

    if (notes !== undefined && typeof notes !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Order notes must be a text string',
      });
    }

    const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';
    if (trimmedNotes.length > 300) {
      return res.status(400).json({
        success: false,
        message: 'Order notes cannot exceed 300 characters',
      });
    }

    // Validate and merge duplicate foodItemId entries cleanly
    const mergedQuantities = new Map();
    for (const item of items) {
      if (!item || typeof item !== 'object') {
        return res.status(400).json({
          success: false,
          message: 'Invalid order item entry',
        });
      }

      if (!isValidObjectId(item.foodItemId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid food item ID specified',
        });
      }

      if (!isPositiveInteger(item.quantity)) {
        return res.status(400).json({
          success: false,
          message: 'Item quantity must be a positive whole integer',
        });
      }

      const qty = Number(item.quantity);
      const prevQty = mergedQuantities.get(item.foodItemId) || 0;
      const combinedQty = prevQty + qty;
      if (combinedQty > MAX_QUANTITY_PER_ITEM) {
        return res.status(400).json({
          success: false,
          message: `Maximum quantity per item is ${MAX_QUANTITY_PER_ITEM}`,
        });
      }
      mergedQuantities.set(item.foodItemId, combinedQty);
    }

    // Verify all items exist, are available, and calculate total strictly from DB prices
    // (Never trust prices, subtotals, totals, statuses, or userId sent by the client)
    const orderItems = [];
    let calculatedTotal = 0;

    for (const [foodItemId, qty] of mergedQuantities.entries()) {
      const food = await FoodItem.findById(foodItemId);
      if (!food) {
        return res.status(404).json({
          success: false,
          message: `Food item with ID ${foodItemId} not found`,
        });
      }

      if (!food.available) {
        return res.status(400).json({
          success: false,
          message: `"${food.name}" is currently unavailable for order`,
        });
      }

      if (typeof food.price !== 'number' || !Number.isFinite(food.price) || food.price <= 0) {
        return res.status(400).json({
          success: false,
          message: `"${food.name}" has an invalid price configuration`,
        });
      }

      const subtotal = Number((food.price * qty).toFixed(2));
      calculatedTotal = Number((calculatedTotal + subtotal).toFixed(2));

      orderItems.push({
        foodItem: food._id,
        name: food.name,
        price: food.price,
        quantity: qty,
        subtotal,
      });
    }

    // Retry on rare random Order ID collision
    let order = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const orderId = generateOrderId();
        order = await Order.create({
          orderId,
          userId: req.user._id,
          items: orderItems,
          totalAmount: calculatedTotal,
          orderStatus: 'Placed',
          paymentMethod: 'Cash on Pickup',
          paymentStatus: 'Pending',
          pickupType,
          scheduledPickupTime: resolvedPickupTime,
          pickupTimeLabel: resolvedPickupLabel,
          notes: trimmedNotes,
          statusHistory: [
            {
              status: 'Placed',
              changedAt: new Date(),
              changedBy: 'student',
              note:
                pickupType === 'Scheduled'
                  ? `Order placed for scheduled pickup (${resolvedPickupLabel})`
                  : 'Order placed by student (Immediate Preparation)',
            },
          ],
        });
        break;
      } catch (err) {
        if (err.code === 11000 && err.keyValue?.orderId && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    const populatedOrder = await Order.findById(order._id).populate(
      'userId',
      'name email studentId'
    );

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data: populatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get logged in user's orders
// @route   GET /api/orders/my-orders
// @access  Private (Student)
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.user._id })
      .populate('userId', 'name email studentId')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single order details by id or orderId
// @route   GET /api/orders/:id
// @access  Private
const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;

    let order;
    if (id.startsWith('ORD-')) {
      order = await Order.findOne({ orderId: id }).populate(
        'userId',
        'name email studentId'
      );
    } else {
      if (!isValidObjectId(id)) {
        return res.status(404).json({
          success: false,
          message: 'Order not found',
        });
      }
      order = await Order.findById(id).populate(
        'userId',
        'name email studentId'
      );
    }

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    // Check authorization: must be the student who placed it, or an admin
    const ownerId = order.userId?._id?.toString();
    if (ownerId !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this order',
      });
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel order (only allowed if status is 'Placed')
// @route   PUT /api/orders/:id/cancel
// @access  Private (Student)
const cancelOrder = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    // Verify ownership
    if (order.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only cancel your own orders',
      });
    }

    // Constraint: Can only cancel if orderStatus is 'Placed'
    if (order.orderStatus !== 'Placed') {
      return res.status(400).json({
        success: false,
        message: `Order cannot be cancelled because it is already '${order.orderStatus}'`,
      });
    }

    if (req.body?.reason !== undefined && typeof req.body.reason !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Cancellation reason must be a text string',
      });
    }

    const reasonText =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 300)
        : 'Cancelled by student';

    order.orderStatus = 'Cancelled';
    order.statusReason = reasonText;
    order.statusHistory.push({
      status: 'Cancelled',
      changedAt: new Date(),
      changedBy: 'student',
      note: reasonText,
    });
    await order.save();

    const populatedOrder = await Order.findById(order._id).populate(
      'userId',
      'name email studentId'
    );

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      data: populatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPickupSlots,
  createOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
};
