const Order = require('../models/Order');
const FoodItem = require('../models/FoodItem');
const {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PAYABLE_ORDER_STATUSES,
  getAllowedAdminTransitions,
  isValidAdminTransition,
} = require('../utils/orderStatus');
const { isValidObjectId } = require('../utils/validators');

const VALID_ANALYTICS_RANGES = ['all', 'today', '7d', '30d', 'custom'];

const parseLocalDateInput = (value, isEndOfDay = false) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return null;
  }
  const [y, m, d] = value.trim().split('-').map(Number);
  const parsed = new Date(
    y,
    m - 1,
    d,
    isEndOfDay ? 23 : 0,
    isEndOfDay ? 59 : 0,
    isEndOfDay ? 59 : 0,
    isEndOfDay ? 999 : 0
  );
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
};

const toLocalDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// @desc    Get Admin Dashboard statistics & analytics
// @route   GET /api/admin/dashboard
// @access  Private/Admin
const getAdminDashboardStats = async (req, res, next) => {
  try {
    const { range = 'all', startDate, endDate } = req.query;

    if (typeof range !== 'string' || !VALID_ANALYTICS_RANGES.includes(range)) {
      return res.status(400).json({
        success: false,
        message: `Invalid range parameter. Allowed values: ${VALID_ANALYTICS_RANGES.join(', ')}`,
      });
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    let filterStart = null;
    let filterEnd = null;

    if (startDate || endDate || range === 'custom') {
      if (!startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: 'Both startDate and endDate (YYYY-MM-DD) are required for custom date filtering',
        });
      }
      filterStart = parseLocalDateInput(startDate, false);
      filterEnd = parseLocalDateInput(endDate, true);
      if (!filterStart || !filterEnd) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Use YYYY-MM-DD for startDate and endDate',
        });
      }
      if (filterStart.getTime() > filterEnd.getTime()) {
        return res.status(400).json({
          success: false,
          message: 'startDate cannot be after endDate',
        });
      }
    } else if (range === 'today') {
      filterStart = new Date(today);
      filterEnd = new Date(endOfToday);
    } else if (range === '7d' || range === '30d') {
      const daysBack = range === '7d' ? 6 : 29;
      filterStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - daysBack,
        0,
        0,
        0,
        0
      );
      filterEnd = new Date(endOfToday);
    }

    const analyticsQuery = {};
    if (filterStart && filterEnd) {
      analyticsQuery.createdAt = { $gte: filterStart, $lte: filterEnd };
    }

    // Fetch filtered orders for analytics & all-time today metrics in parallel
    const [
      filteredOrders,
      totalOrdersToday,
      todayPaidOrders,
      totalFoodItems,
      availableFoodItems,
      recentOrders,
    ] = await Promise.all([
      Order.find(analyticsQuery).select(
        'orderStatus paymentStatus totalAmount items createdAt paidAt'
      ),
      Order.countDocuments({ createdAt: { $gte: today } }),
      Order.find({
        paymentStatus: 'Paid',
        $or: [
          { paidAt: { $gte: today } },
          { paidAt: null, updatedAt: { $gte: today } },
        ],
      }).select('totalAmount'),
      FoodItem.countDocuments(),
      FoodItem.countDocuments({ available: true }),
      Order.find()
        .populate('userId', 'name email studentId')
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

    const todayRevenue = Number(
      todayPaidOrders.reduce((sum, order) => sum + order.totalAmount, 0).toFixed(2)
    );

    // Compute exact status counts, payment metrics, top items, and daily stats from actual DB records
    const statusCounts = {};
    for (const status of ORDER_STATUSES) {
      statusCounts[status] = 0;
    }

    let paidOrdersCount = 0;
    let pendingPaymentCount = 0;
    let pendingPaymentAmount = 0;
    let confirmedRevenue = 0;

    const itemStatsMap = new Map();
    const dailyMap = new Map();

    // Initialize daily timeline window (last 7 days when range === 'all')
    const dailyStart =
      filterStart ||
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    const dailyEnd = filterEnd || endOfToday;
    const totalDaysSpan = Math.min(
      90,
      Math.max(
        1,
        Math.round((dailyEnd.getTime() - dailyStart.getTime()) / (24 * 60 * 60 * 1000)) + 1
      )
    );

    for (let i = 0; i < totalDaysSpan; i++) {
      const d = new Date(
        dailyStart.getFullYear(),
        dailyStart.getMonth(),
        dailyStart.getDate() + i
      );
      if (d.getTime() > dailyEnd.getTime()) break;
      const key = toLocalDateKey(d);
      dailyMap.set(key, {
        dateKey: key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        totalOrders: 0,
        completedOrders: 0,
        paidRevenue: 0,
      });
    }

    for (const order of filteredOrders) {
      if (statusCounts[order.orderStatus] !== undefined) {
        statusCounts[order.orderStatus] += 1;
      }

      if (order.paymentStatus === 'Paid') {
        paidOrdersCount += 1;
        confirmedRevenue = Number((confirmedRevenue + order.totalAmount).toFixed(2));
      } else if (
        order.paymentStatus === 'Pending' &&
        order.orderStatus !== 'Cancelled' &&
        order.orderStatus !== 'Rejected'
      ) {
        pendingPaymentCount += 1;
        pendingPaymentAmount = Number(
          (pendingPaymentAmount + order.totalAmount).toFixed(2)
        );
      }

      // Daily breakdown
      const orderDayKey = toLocalDateKey(new Date(order.createdAt));
      if (dailyMap.has(orderDayKey)) {
        const dayEntry = dailyMap.get(orderDayKey);
        dayEntry.totalOrders += 1;
        if (order.orderStatus === 'Completed') {
          dayEntry.completedOrders += 1;
        }
        if (order.paymentStatus === 'Paid') {
          dayEntry.paidRevenue = Number(
            (dayEntry.paidRevenue + order.totalAmount).toFixed(2)
          );
        }
      }

      // Most frequently ordered food items (excluding Cancelled & Rejected orders)
      if (order.orderStatus !== 'Cancelled' && order.orderStatus !== 'Rejected') {
        for (const item of order.items || []) {
          const itemKey = item.foodItem ? item.foodItem.toString() : item.name;
          const prev = itemStatsMap.get(itemKey) || {
            name: item.name,
            totalQuantity: 0,
            orderCount: 0,
            revenue: 0,
          };
          prev.totalQuantity += item.quantity;
          prev.orderCount += 1;
          prev.revenue = Number((prev.revenue + item.subtotal).toFixed(2));
          itemStatsMap.set(itemKey, prev);
        }
      }
    }

    const totalOrders = filteredOrders.length;
    const placedOrders = statusCounts.Placed;
    const acceptedOrders = statusCounts.Accepted;
    const preparingOrders = statusCounts.Preparing;
    const readyOrders = statusCounts['Ready for Pickup'];
    const completedOrders = statusCounts.Completed;
    const cancelledOrders = statusCounts.Cancelled;
    const rejectedOrders = statusCounts.Rejected;
    const pendingOrders = placedOrders + acceptedOrders;
    const activeOrders = pendingOrders + preparingOrders + readyOrders;

    const statusDistribution = ORDER_STATUSES.map((status) => {
      const count = statusCounts[status] || 0;
      const percentage =
        totalOrders > 0 ? Number(((count / totalOrders) * 100).toFixed(1)) : 0;
      return { status, count, percentage };
    });

    const topFoodItems = Array.from(itemStatsMap.values())
      .sort((a, b) => b.totalQuantity - a.totalQuantity || b.revenue - a.revenue)
      .slice(0, 5);

    const dailyStats = Array.from(dailyMap.values());

    res.status(200).json({
      success: true,
      stats: {
        totalOrders,
        totalOrdersToday,
        pendingOrders,
        activeOrders,
        placedOrders,
        acceptedOrders,
        preparingOrders,
        readyOrders,
        completedOrders,
        cancelledOrders,
        rejectedOrders,
        totalFoodItems,
        availableFoodItems,
        paidOrdersCount,
        pendingPaymentCount,
        pendingPaymentAmount,
        todayRevenue,
        totalRevenue: confirmedRevenue,
        confirmedRevenue,
      },
      analytics: {
        filter: {
          range: startDate && endDate ? 'custom' : range,
          startDate: filterStart ? toLocalDateKey(filterStart) : null,
          endDate: filterEnd ? toLocalDateKey(filterEnd) : null,
        },
        statusDistribution,
        dailyStats,
        topFoodItems,
      },
      recentOrders,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all orders with filter & search
// @route   GET /api/admin/orders
// @access  Private/Admin
const getAllOrders = async (req, res, next) => {
  try {
    const { status, paymentStatus, search } = req.query;
    const query = {};

    // Filter by status if provided and not 'All'
    if (status && status !== 'All') {
      if (!ORDER_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status filter. Allowed values: All, ${ORDER_STATUSES.join(', ')}`,
        });
      }
      query.orderStatus = status;
    }

    // Filter by paymentStatus if provided and not 'All'
    if (paymentStatus && paymentStatus !== 'All') {
      if (!PAYMENT_STATUSES.includes(paymentStatus)) {
        return res.status(400).json({
          success: false,
          message: `Invalid paymentStatus filter. Allowed values: All, ${PAYMENT_STATUSES.join(', ')}`,
        });
      }
      query.paymentStatus = paymentStatus;
    }

    const orders = await Order.find(query)
      .populate('userId', 'name email studentId')
      .sort({ createdAt: -1 });

    // Support search across orderId, student name, email, and studentId
    let filteredOrders = orders;
    if (search && search.trim() !== '') {
      const term = search.trim().toLowerCase();
      filteredOrders = orders.filter((ord) => {
        const orderIdMatch = ord.orderId?.toLowerCase().includes(term);
        const nameMatch = ord.userId?.name?.toLowerCase().includes(term);
        const emailMatch = ord.userId?.email?.toLowerCase().includes(term);
        const studentIdMatch = ord.userId?.studentId?.toLowerCase().includes(term);
        return orderIdMatch || nameMatch || emailMatch || studentIdMatch;
      });
    }

    res.status(200).json({
      success: true,
      count: filteredOrders.length,
      data: filteredOrders,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update order status
// @route   PUT /api/admin/orders/:id/status
// @access  Private/Admin
const updateOrderStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const { status, notes, reason } = req.body || {};

    if (!status || typeof status !== 'string' || !ORDER_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${ORDER_STATUSES.join(', ')}`,
      });
    }

    if (
      (notes !== undefined && typeof notes !== 'string') ||
      (reason !== undefined && typeof reason !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Notes and reason must be text strings',
      });
    }

    const order = await Order.findById(req.params.id).populate(
      'userId',
      'name email studentId'
    );

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const currentStatus = order.orderStatus;

    if (status === currentStatus) {
      return res.status(400).json({
        success: false,
        message: `Order is already in "${currentStatus}" status`,
      });
    }

    if (!isValidAdminTransition(currentStatus, status)) {
      const allowedNext = getAllowedAdminTransitions(currentStatus);
      return res.status(400).json({
        success: false,
        message:
          allowedNext.length > 0
            ? `Invalid status transition from "${currentStatus}" to "${status}". Allowed next status(es): ${allowedNext.join(', ')}`
            : `Order is already in terminal state "${currentStatus}" and cannot be updated`,
      });
    }

    const transitionNote =
      typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 300)
        : typeof notes === 'string' && notes.trim()
        ? notes.trim().slice(0, 300)
        : '';

    order.orderStatus = status;

    if (status === 'Rejected' || status === 'Cancelled') {
      order.statusReason =
        transitionNote ||
        (status === 'Rejected'
          ? 'Rejected by canteen staff'
          : 'Cancelled by canteen staff');
    }

    order.statusHistory.push({
      status,
      changedAt: new Date(),
      changedBy: 'admin',
      note:
        transitionNote ||
        `Status updated from ${currentStatus} to ${status}`,
    });

    // Note: Completing food preparation / order status does NOT automatically
    // mark paymentStatus as Paid. Cash receipt is confirmed separately via
    // PUT /api/admin/orders/:id/payment.
    await order.save();

    res.status(200).json({
      success: true,
      message: `Order status updated to "${status}"`,
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Confirm cash payment received for an order
// @route   PUT /api/admin/orders/:id/payment
// @access  Private/Admin
const updateOrderPaymentStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const { paymentStatus } = req.body || {};

    if (
      !paymentStatus ||
      typeof paymentStatus !== 'string' ||
      !PAYMENT_STATUSES.includes(paymentStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid paymentStatus. Allowed values: ${PAYMENT_STATUSES.join(', ')}`,
      });
    }

    const order = await Order.findById(req.params.id).populate(
      'userId',
      'name email studentId'
    );

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    // Prevent duplicate or backward payment status updates
    if (order.paymentStatus === 'Paid') {
      return res.status(400).json({
        success: false,
        message:
          paymentStatus === 'Paid'
            ? 'Payment for this order is already confirmed as Paid'
            : 'Payment has already been confirmed as Paid and cannot be reverted to Pending',
      });
    }

    if (paymentStatus === 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Payment status is already Pending',
      });
    }

    // Prevent confirming payment on cancelled or rejected orders
    if (
      order.orderStatus === 'Cancelled' ||
      order.orderStatus === 'Rejected'
    ) {
      return res.status(400).json({
        success: false,
        message: `Cannot confirm payment for an order that is "${order.orderStatus}"`,
      });
    }

    // Cash on Pickup can only be confirmed when order is Ready for Pickup or Completed
    if (!PAYABLE_ORDER_STATUSES.includes(order.orderStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cash on Pickup payment can only be confirmed when order is "Ready for Pickup" or "Completed" (current status: "${order.orderStatus}")`,
      });
    }

    order.paymentStatus = 'Paid';
    order.paidAt = new Date();
    order.paymentConfirmedBy = req.user._id;
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Cash payment confirmed and marked as Paid',
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdminDashboardStats,
  getAllOrders,
  updateOrderStatus,
  updateOrderPaymentStatus,
};
