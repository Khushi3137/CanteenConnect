const ORDER_STATUSES = [
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
  'Rejected',
];

const ACTIVE_ORDER_STATUSES = [
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
];

const TERMINAL_ORDER_STATUSES = ['Completed', 'Cancelled', 'Rejected'];

const PAYMENT_STATUSES = ['Pending', 'Paid'];

// Cash on Pickup payment can only be confirmed once order is ready for pickup or completed
const PAYABLE_ORDER_STATUSES = ['Ready for Pickup', 'Completed'];

// Strict state machine transitions for the order workflow:
// Placed -> Accepted -> Preparing -> Ready for Pickup -> Completed
// Cancellation / Rejection are only allowed before preparation starts.
const ALLOWED_ADMIN_TRANSITIONS = {
  Placed: ['Accepted', 'Rejected', 'Cancelled'],
  Accepted: ['Preparing', 'Rejected', 'Cancelled'],
  Preparing: ['Ready for Pickup'],
  'Ready for Pickup': ['Completed'],
  Completed: [],
  Cancelled: [],
  Rejected: [],
};

const getAllowedAdminTransitions = (currentStatus) => {
  return ALLOWED_ADMIN_TRANSITIONS[currentStatus] || [];
};

const isValidAdminTransition = (currentStatus, nextStatus) => {
  return getAllowedAdminTransitions(currentStatus).includes(nextStatus);
};

module.exports = {
  ORDER_STATUSES,
  ACTIVE_ORDER_STATUSES,
  TERMINAL_ORDER_STATUSES,
  PAYMENT_STATUSES,
  PAYABLE_ORDER_STATUSES,
  ALLOWED_ADMIN_TRANSITIONS,
  getAllowedAdminTransitions,
  isValidAdminTransition,
};
