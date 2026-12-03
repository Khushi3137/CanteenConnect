export const ORDER_WORKFLOW_STEPS = [
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
  'Completed',
];

export const ALL_ORDER_STATUSES = [
  'All',
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
  'Rejected',
];

export const TERMINAL_ORDER_STATUSES = ['Completed', 'Cancelled', 'Rejected'];

export const ACTIVE_ORDER_STATUSES = [
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
];

export const PAYMENT_STATUS_FILTERS = ['All', 'Pending', 'Paid'];

export const PAYABLE_ORDER_STATUSES = ['Ready for Pickup', 'Completed'];

export const canConfirmCashPayment = (order) => {
  return (
    !!order &&
    order.paymentStatus === 'Pending' &&
    PAYABLE_ORDER_STATUSES.includes(order.orderStatus)
  );
};

// Mirrors backend state machine transitions in server/utils/orderStatus.js
export const ADMIN_STATUS_TRANSITIONS = {
  Placed: [
    {
      status: 'Accepted',
      label: 'Accept Order',
      shortLabel: 'Accept',
      buttonClass: 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-sm',
      quickButtonClass: 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700',
    },
    {
      status: 'Rejected',
      label: 'Reject Order',
      shortLabel: 'Reject',
      isDestructive: true,
      buttonClass: 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200',
      quickButtonClass: 'bg-rose-50 hover:bg-rose-100 text-rose-700',
    },
  ],
  Accepted: [
    {
      status: 'Preparing',
      label: 'Start Preparing',
      shortLabel: 'Start Cooking',
      buttonClass: 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm',
      quickButtonClass: 'bg-amber-50 hover:bg-amber-100 text-amber-700',
    },
    {
      status: 'Cancelled',
      label: 'Cancel Order',
      shortLabel: 'Cancel',
      isDestructive: true,
      buttonClass: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200',
      quickButtonClass: 'bg-slate-100 hover:bg-slate-200 text-slate-700',
    },
  ],
  Preparing: [
    {
      status: 'Ready for Pickup',
      label: 'Mark Ready for Pickup',
      shortLabel: 'Mark Ready',
      buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm',
      quickButtonClass: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700',
    },
  ],
  'Ready for Pickup': [
    {
      status: 'Completed',
      label: 'Mark Completed',
      shortLabel: 'Complete Order',
      buttonClass: 'bg-green-700 hover:bg-green-800 text-white shadow-sm',
      quickButtonClass: 'bg-green-600 hover:bg-green-700 text-white shadow-sm',
    },
  ],
  Completed: [],
  Cancelled: [],
  Rejected: [],
};

export const getAdminTransitionsForStatus = (currentStatus) => {
  return ADMIN_STATUS_TRANSITIONS[currentStatus] || [];
};

export const getOrderStatusReason = (order) => {
  if (!order) return '';
  if (order.statusReason) return order.statusReason;
  if (
    (order.orderStatus === 'Cancelled' || order.orderStatus === 'Rejected') &&
    order.notes
  ) {
    return order.notes;
  }
  return '';
};

export const formatOrderPickupTime = (order) => {
  if (!order) return 'Immediate Preparation';
  if (order.pickupType === 'Scheduled') {
    if (order.pickupTimeLabel) return order.pickupTimeLabel;
    if (order.scheduledPickupTime) {
      const d = new Date(order.scheduledPickupTime);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
      }
    }
  }
  return 'Immediate Preparation';
};
