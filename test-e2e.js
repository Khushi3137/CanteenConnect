// Automated End-to-End Verification Script
// Run with: node test-e2e.js
const http = require('http');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';

async function makeRequest(path, method = 'GET', data = null, token = null, extraHeaders = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  const options = {
    hostname: url.hostname,
    port: url.port,
    path: url.pathname + url.search,
    method: method,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  };

  if (token) {
    options.headers['Authorization'] = `Bearer ${token}`;
  }

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: body });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    process.exit(1);
  } else {
    console.log(`✓ PASSED: ${message}`);
  }
}

async function runTests() {
  console.log('========================================================');
  console.log('Starting End-to-End System Tests for Campus Canteen API');
  console.log('========================================================\n');

  // 1. Health check & CORS allowlist checks
  const health = await makeRequest('/health');
  assert(health.status === 200 && health.data.status === 'online', 'Health check is online');

  const allowedCors = await makeRequest('/health', 'GET', null, null, {
    Origin: 'http://localhost:5173',
  });
  assert(
    allowedCors.status === 200 &&
      allowedCors.headers['access-control-allow-origin'] === 'http://localhost:5173',
    'Allowed CORS origin receives explicit Access-Control-Allow-Origin header'
  );

  const blockedCors = await makeRequest('/health', 'GET', null, null, {
    Origin: 'https://malicious.example.com',
  });
  assert(
    blockedCors.status === 403 && !blockedCors.headers['access-control-allow-origin'],
    'Disallowed CORS origin is rejected with HTTP 403'
  );

  // 1b. Protected routes reject unauthenticated / invalid tokens
  const unauthOrders = await makeRequest('/orders/my-orders');
  assert(unauthOrders.status === 401, 'Unauthenticated GET /orders/my-orders returns HTTP 401');

  const badTokenOrders = await makeRequest('/orders/my-orders', 'GET', null, 'invalid.jwt.token');
  assert(badTokenOrders.status === 401, 'Invalid JWT returns HTTP 401');

  const unauthAdmin = await makeRequest('/admin/dashboard');
  assert(unauthAdmin.status === 401, 'Unauthenticated GET /admin/dashboard returns HTTP 401');

  // 2. Student Registration & Auth Validation / Role Tampering Protection
  const badEmailReg = await makeRequest('/auth/register', 'POST', {
    name: 'Bad Email',
    email: 'not-an-email',
    password: 'Password@123',
    studentId: 'STU-0001',
  });
  assert(badEmailReg.status === 400, 'Reject invalid email format on registration (HTTP 400)');

  const weakPwdReg = await makeRequest('/auth/register', 'POST', {
    name: 'Weak Pwd',
    email: `weak_${Date.now()}@college.edu`,
    password: 'onlyletters',
    studentId: 'STU-0002',
  });
  assert(weakPwdReg.status === 400, 'Reject weak password without digit on registration (HTTP 400)');

  const testStudentEmail = `test_${Date.now()}@college.edu`;
  const regRes = await makeRequest('/auth/register', 'POST', {
    name: 'Test Student',
    email: testStudentEmail,
    password: 'Password@123',
    studentId: 'STU-9999',
    role: 'admin', // Attempt privilege escalation from frontend
  });
  assert(regRes.status === 201 && regRes.data.success, 'New student registration');
  assert(regRes.data.token, 'Registration returns JWT token');
  assert(regRes.data.user.role === 'student', 'Server ignores role=admin tampering on registration');
  assert(regRes.data.user.password === undefined, 'Password hash is not exposed in registration response');
  const secondStudentToken = regRes.data.token;

  // NoSQL injection payload rejected on login
  const nosqlLogin = await makeRequest('/auth/login', 'POST', {
    email: { $ne: '' },
    password: { $ne: '' },
  });
  assert(nosqlLogin.status === 400, 'Reject non-string NoSQL operator payload on login (HTTP 400)');

  // 3. Login as Seeded Student
  const studentLogin = await makeRequest('/auth/login', 'POST', {
    email: 'student@example.com',
    password: 'Student@123',
  });
  assert(studentLogin.status === 200 && studentLogin.data.success, 'Seeded student login');
  assert(studentLogin.data.user.password === undefined, 'Password hash not exposed in login response');
  const studentToken = studentLogin.data.token;

  // 4. Login as Seeded Admin
  const adminLogin = await makeRequest('/auth/login', 'POST', {
    email: 'admin@example.com',
    password: 'Admin@123',
  });
  assert(adminLogin.status === 200 && adminLogin.data.user.role === 'admin', 'Seeded admin login & role');
  const adminToken = adminLogin.data.token;

  // 5. RBAC Protection: Student cannot access Admin Dashboard or Food CRUD
  const forbiddenCheck = await makeRequest('/admin/dashboard', 'GET', null, studentToken);
  assert(forbiddenCheck.status === 403, 'RBAC prevents student from accessing Admin APIs');

  const studentCreateFood = await makeRequest(
    '/food',
    'POST',
    { name: 'Hack Dish', description: 'Unauthorized', price: 10, category: 'Snacks' },
    studentToken
  );
  assert(studentCreateFood.status === 403, 'RBAC prevents student from creating food items (HTTP 403)');

  // 6. Browse Menu & Search
  const menuRes = await makeRequest('/food?search=Burger');
  assert(menuRes.status === 200 && menuRes.data.count > 0, 'Menu search by keyword');
  const vegBurger = menuRes.data.data[0];

  const allMenu = await makeRequest('/food');
  assert(allMenu.status === 200 && allMenu.data.count >= 10, 'Full menu list retrieval');
  const availableItems = allMenu.data.data.filter((i) => i.available);
  const unavailableItem = allMenu.data.data.find((i) => !i.available);

  // 7. Place Order Guard: Attempting to order unavailable item should fail
  if (unavailableItem) {
    const invalidOrder = await makeRequest(
      '/orders',
      'POST',
      { items: [{ foodItemId: unavailableItem._id, quantity: 1 }] },
      studentToken
    );
    assert(invalidOrder.status === 400, 'Ordering unavailable item rejected with HTTP 400');
  }

  // 7b. Order Placement Validation & Price/Status Tampering Guards
  const emptyCartOrder = await makeRequest('/orders', 'POST', { items: [] }, studentToken);
  assert(emptyCartOrder.status === 400, 'Empty cart order rejected with HTTP 400');

  const fractionalQtyOrder = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: availableItems[0]._id, quantity: 1.5 }] },
    studentToken
  );
  assert(fractionalQtyOrder.status === 400, 'Fractional quantity rejected with HTTP 400');

  const zeroQtyOrder = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: availableItems[0]._id, quantity: 0 }] },
    studentToken
  );
  assert(zeroQtyOrder.status === 400, 'Zero quantity rejected with HTTP 400');

  const invalidFoodIdOrder = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: 'bad-id-123', quantity: 1 }] },
    studentToken
  );
  assert(invalidFoodIdOrder.status === 400, 'Invalid foodItemId rejected with HTTP 400');

  // 8. Place Valid Order (including tampered price/total/status/payment fields that server MUST ignore)
  const expectedTotal = Number(
    (availableItems[0].price * 2 + availableItems[1].price * 1).toFixed(2)
  );
  const orderRes = await makeRequest(
    '/orders',
    'POST',
    {
      items: [
        { foodItemId: availableItems[0]._id, quantity: 2, price: 1, subtotal: 2 },
        { foodItemId: availableItems[1]._id, quantity: 1, price: 1, subtotal: 1 },
      ],
      totalAmount: 3,
      orderStatus: 'Completed',
      paymentStatus: 'Paid',
      userId: adminLogin.data.user._id,
      notes: 'Pack separately for lunch',
    },
    studentToken
  );
  assert(orderRes.status === 201 && orderRes.data.success, 'Valid order placement');
  const placedOrder = orderRes.data.data;
  assert(placedOrder.totalAmount === expectedTotal, 'Server computes total strictly from DB prices (ignores tampered price)');
  assert(placedOrder.userId._id === studentLogin.data.user._id, 'Server assigns userId from JWT (ignores tampered userId)');
  assert(placedOrder.orderStatus === 'Placed', 'Initial order status is "Placed"');
  assert(placedOrder.paymentMethod === 'Cash on Pickup', 'Payment method is "Cash on Pickup"');
  assert(placedOrder.paymentStatus === 'Pending', 'Payment status is "Pending"');
  assert(placedOrder.pickupType === 'Immediate', 'Immediate order defaults pickupType to "Immediate"');
  assert(placedOrder.pickupTimeLabel === 'Immediate Preparation', 'Immediate order has "Immediate Preparation" label');
  assert(placedOrder.orderId.startsWith('ORD-'), 'Unique Order ID generated');

  // 8a. Scheduled Pickup Time Slot Retrieval & Backend Validation
  const slotsRes = await makeRequest('/orders/pickup-slots', 'GET', null, studentToken);
  assert(
    slotsRes.status === 200 &&
      slotsRes.data.success &&
      Array.isArray(slotsRes.data.days) &&
      slotsRes.data.days.length > 0 &&
      slotsRes.data.days[0].slots.length > 0,
    'Fetch valid upcoming canteen pickup slots'
  );

  const missingScheduledTime = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
    },
    studentToken
  );
  assert(missingScheduledTime.status === 400, 'Reject Scheduled order missing scheduledPickupTime (HTTP 400)');

  const invalidPickupType = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Express',
    },
    studentToken
  );
  assert(invalidPickupType.status === 400, 'Reject invalid pickupType value (HTTP 400)');

  const pastSlotOrder = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
      scheduledPickupTime: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    },
    studentToken
  );
  assert(pastSlotOrder.status === 400, 'Reject past scheduled pickup time (HTTP 400)');

  // Find a future Monday/weekday at 22:00 (outside canteen hours) and at 12:17 (non-30-min boundary)
  const nextWeekday = new Date();
  nextWeekday.setDate(nextWeekday.getDate() + 1);
  while (nextWeekday.getDay() === 0 || nextWeekday.getDay() === 6) {
    nextWeekday.setDate(nextWeekday.getDate() + 1);
  }
  const afterHoursDate = new Date(
    nextWeekday.getFullYear(),
    nextWeekday.getMonth(),
    nextWeekday.getDate(),
    22,
    0,
    0,
    0
  );
  const afterHoursOrder = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
      scheduledPickupTime: afterHoursDate.toISOString(),
    },
    studentToken
  );
  assert(afterHoursOrder.status === 400, 'Reject pickup time outside canteen operating hours (HTTP 400)');

  const offBoundaryDate = new Date(
    nextWeekday.getFullYear(),
    nextWeekday.getMonth(),
    nextWeekday.getDate(),
    12,
    17,
    0,
    0
  );
  const offBoundaryOrder = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
      scheduledPickupTime: offBoundaryDate.toISOString(),
    },
    studentToken
  );
  assert(offBoundaryOrder.status === 400, 'Reject non-30-minute boundary pickup slot (HTTP 400)');

  // Sunday closed check
  const nextSunday = new Date();
  nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
  nextSunday.setHours(12, 0, 0, 0);
  const sundayOrder = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
      scheduledPickupTime: nextSunday.toISOString(),
    },
    studentToken
  );
  assert(sundayOrder.status === 400, 'Reject Sunday scheduled pickup when canteen is closed (HTTP 400)');

  // Place valid scheduled pickup order using slot from /api/orders/pickup-slots
  const chosenSlot = slotsRes.data.days[0].slots[0];
  const scheduledOrderRes = await makeRequest(
    '/orders',
    'POST',
    {
      items: [{ foodItemId: availableItems[0]._id, quantity: 1 }],
      pickupType: 'Scheduled',
      scheduledPickupTime: chosenSlot.iso,
      notes: 'Scheduled recess pickup',
    },
    studentToken
  );
  assert(
    scheduledOrderRes.status === 201 &&
      scheduledOrderRes.data.data.pickupType === 'Scheduled' &&
      new Date(scheduledOrderRes.data.data.scheduledPickupTime).toISOString() === chosenSlot.iso &&
      scheduledOrderRes.data.data.pickupTimeLabel === chosenSlot.fullLabel,
    'Place valid scheduled pickup order and store pickup time in MongoDB'
  );

  // Verify scheduled pickup order appears in student history and admin orders
  const myOrdersWithScheduled = await makeRequest('/orders/my-orders', 'GET', null, studentToken);
  assert(
    myOrdersWithScheduled.status === 200 &&
      myOrdersWithScheduled.data.data.some(
        (o) =>
          o._id === scheduledOrderRes.data.data._id &&
          o.pickupType === 'Scheduled' &&
          o.pickupTimeLabel === chosenSlot.fullLabel
      ),
    'Student order history includes scheduled pickup time'
  );

  const adminOrdersWithScheduled = await makeRequest('/admin/orders', 'GET', null, adminToken);
  assert(
    adminOrdersWithScheduled.status === 200 &&
      adminOrdersWithScheduled.data.data.some(
        (o) =>
          o._id === scheduledOrderRes.data.data._id &&
          o.pickupType === 'Scheduled' &&
          o.pickupTimeLabel === chosenSlot.fullLabel
      ),
    'Admin orders list includes scheduled pickup time'
  );

  // 8b. Authorization (IDOR) check: another student cannot view or cancel this order
  const otherStudentView = await makeRequest(
    `/orders/${placedOrder._id}`,
    'GET',
    null,
    secondStudentToken
  );
  assert(otherStudentView.status === 403, 'Another student cannot view someone else\'s order (HTTP 403)');

  const otherStudentCancel = await makeRequest(
    `/orders/${placedOrder._id}/cancel`,
    'PUT',
    { reason: 'Malicious cancel' },
    secondStudentToken
  );
  assert(otherStudentCancel.status === 403, 'Another student cannot cancel someone else\'s order (HTTP 403)');

  // 9. Admin Dashboard shows new order
  const dashRes = await makeRequest('/admin/dashboard', 'GET', null, adminToken);
  assert(dashRes.status === 200 && dashRes.data.stats.totalFoodItems > 0, 'Admin dashboard stats retrieval');

  // 9b. RBAC: Student cannot update order status
  const studentStatusUpdate = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Accepted' },
    studentToken
  );
  assert(studentStatusUpdate.status === 403, 'Student is blocked from updating order status (HTTP 403)');

  // 9c. Admin search by student name / studentId works
  const searchByStudent = await makeRequest('/admin/orders?search=Rahul', 'GET', null, adminToken);
  assert(
    searchByStudent.status === 200 &&
      searchByStudent.data.data.some((o) => o._id === placedOrder._id),
    'Admin can search orders by student name'
  );

  // 9d. Prevent invalid status transitions / skipping stages from Placed
  const skipToPreparing = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Preparing' },
    adminToken
  );
  assert(skipToPreparing.status === 400, 'Reject skipping stage: Placed -> Preparing (HTTP 400)');

  const skipToCompleted = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Completed' },
    adminToken
  );
  assert(skipToCompleted.status === 400, 'Reject skipping stage: Placed -> Completed (HTTP 400)');

  const sameStatus = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Placed' },
    adminToken
  );
  assert(sameStatus.status === 400, 'Reject redundant status update: Placed -> Placed (HTTP 400)');

  const invalidStatusName = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Delivered' },
    adminToken
  );
  assert(invalidStatusName.status === 400, 'Reject unknown order status value (HTTP 400)');

  // 10. Admin accepts order
  const acceptRes = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Accepted' },
    adminToken
  );
  assert(acceptRes.status === 200 && acceptRes.data.data.orderStatus === 'Accepted', 'Admin transitions order: Placed -> Accepted');

  // 10b. Prevent skipping from Accepted -> Ready for Pickup or reverting Accepted -> Placed
  const skipFromAccepted = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Ready for Pickup' },
    adminToken
  );
  assert(skipFromAccepted.status === 400, 'Reject skipping stage: Accepted -> Ready for Pickup (HTTP 400)');

  const revertToPlaced = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Placed' },
    adminToken
  );
  assert(revertToPlaced.status === 400, 'Reject backward transition: Accepted -> Placed (HTTP 400)');

  // 10c. Student cannot cancel once Accepted
  const cancelAfterAccepted = await makeRequest(
    `/orders/${placedOrder._id}/cancel`,
    'PUT',
    { reason: 'Too late' },
    studentToken
  );
  assert(cancelAfterAccepted.status === 400, 'Student prevented from cancelling order in "Accepted" status');

  // 11. Admin moves order to Preparing
  const prepRes = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Preparing' },
    adminToken
  );
  assert(prepRes.status === 200 && prepRes.data.data.orderStatus === 'Preparing', 'Admin transitions order: Accepted -> Preparing');

  // 11b. Student sees updated Preparing status
  const studentCheckPrep = await makeRequest(`/orders/${placedOrder._id}`, 'GET', null, studentToken);
  assert(
    studentCheckPrep.status === 200 &&
      studentCheckPrep.data.data.orderStatus === 'Preparing' &&
      Array.isArray(studentCheckPrep.data.data.statusHistory) &&
      studentCheckPrep.data.data.statusHistory.length >= 3,
    'Student sees updated Preparing status and statusHistory'
  );

  // 12. Student Cancellation Guard: Student CANNOT cancel once in Preparing!
  const cancelAttempt = await makeRequest(
    `/orders/${placedOrder._id}/cancel`,
    'PUT',
    { reason: 'Changed mind' },
    studentToken
  );
  assert(cancelAttempt.status === 400, 'Student prevented from cancelling order in "Preparing" status');

  // 12b. Prevent confirming payment while order is still in Preparing
  const payEarlyAttempt = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(
    payEarlyAttempt.status === 400,
    'Prevent confirming Cash on Pickup payment while order is still Preparing (HTTP 400)'
  );

  // 13. Admin moves order to Ready for Pickup
  const readyRes = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Ready for Pickup' },
    adminToken
  );
  assert(readyRes.status === 200 && readyRes.data.data.orderStatus === 'Ready for Pickup', 'Admin transitions order: Preparing -> Ready for Pickup');
  assert(readyRes.data.data.paymentStatus === 'Pending', 'Payment remains Pending when Ready for Pickup');

  // 14. Admin completes order — MUST NOT automatically mark payment as Paid!
  const completeRes = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Completed' },
    adminToken
  );
  assert(completeRes.status === 200 && completeRes.data.data.orderStatus === 'Completed', 'Admin marks order Completed');
  assert(
    completeRes.data.data.paymentStatus === 'Pending',
    'Marking order Completed does NOT automatically mark payment as Paid'
  );

  // 14a. Payment Authorization & Validation Checks
  const studentPayAttempt = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    studentToken
  );
  assert(studentPayAttempt.status === 403, 'Student is blocked from updating payment status (HTTP 403)');

  const invalidPayValue = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Refunded' },
    adminToken
  );
  assert(invalidPayValue.status === 400, 'Reject invalid paymentStatus value (HTTP 400)');

  const emptyPayBody = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    {},
    adminToken
  );
  assert(emptyPayBody.status === 400, 'Reject empty payment update payload (HTTP 400)');

  const pendingPayNoop = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Pending' },
    adminToken
  );
  assert(pendingPayNoop.status === 400, 'Reject redundant Pending payment update (HTTP 400)');

  // 14b. Admin explicitly confirms cash payment received
  const confirmPayRes = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(
    confirmPayRes.status === 200 &&
      confirmPayRes.data.data.paymentStatus === 'Paid' &&
      !!confirmPayRes.data.data.paidAt,
    'Admin confirms cash payment received and marks Paid with paidAt timestamp'
  );

  // Student sees updated Paid payment status
  const studentCheckPaid = await makeRequest(`/orders/${placedOrder._id}`, 'GET', null, studentToken);
  assert(
    studentCheckPaid.status === 200 && studentCheckPaid.data.data.paymentStatus === 'Paid',
    'Student sees updated Paid payment status'
  );

  // 14c. Prevent duplicate or backward payment updates
  const duplicatePayAttempt = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(duplicatePayAttempt.status === 400, 'Reject duplicate Paid confirmation (HTTP 400)');

  const revertPayAttempt = await makeRequest(
    `/admin/orders/${placedOrder._id}/payment`,
    'PUT',
    { paymentStatus: 'Pending' },
    adminToken
  );
  assert(revertPayAttempt.status === 400, 'Reject reverting Paid payment back to Pending (HTTP 400)');

  // 14d. Prevent modifying terminal Completed order
  const reopenCompleted = await makeRequest(
    `/admin/orders/${placedOrder._id}/status`,
    'PUT',
    { status: 'Preparing' },
    adminToken
  );
  assert(reopenCompleted.status === 400, 'Reject transition out of terminal Completed state (HTTP 400)');

  // 14e. Admin can also confirm cash payment at Ready for Pickup before marking Completed
  const pickupPayOrder = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: availableItems[0]._id, quantity: 1 }] },
    studentToken
  );
  assert(pickupPayOrder.status === 201 && pickupPayOrder.data.data.paymentStatus === 'Pending', 'Order starts Pending');
  const pOrderId = pickupPayOrder.data.data._id;
  await makeRequest(`/admin/orders/${pOrderId}/status`, 'PUT', { status: 'Accepted' }, adminToken);
  await makeRequest(`/admin/orders/${pOrderId}/status`, 'PUT', { status: 'Preparing' }, adminToken);
  await makeRequest(`/admin/orders/${pOrderId}/status`, 'PUT', { status: 'Ready for Pickup' }, adminToken);
  const payAtPickup = await makeRequest(
    `/admin/orders/${pOrderId}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(payAtPickup.status === 200 && payAtPickup.data.data.paymentStatus === 'Paid', 'Admin confirms payment at Ready for Pickup');
  const completeAfterPay = await makeRequest(
    `/admin/orders/${pOrderId}/status`,
    'PUT',
    { status: 'Completed' },
    adminToken
  );
  assert(
    completeAfterPay.status === 200 &&
      completeAfterPay.data.data.orderStatus === 'Completed' &&
      completeAfterPay.data.data.paymentStatus === 'Paid',
    'Completing an already Paid order preserves Paid status'
  );

  // 14f. Payment status filter & dashboard revenue accuracy
  const paidFilterRes = await makeRequest('/admin/orders?paymentStatus=Paid', 'GET', null, adminToken);
  assert(
    paidFilterRes.status === 200 &&
      paidFilterRes.data.data.every((o) => o.paymentStatus === 'Paid'),
    'Admin orders paymentStatus=Paid filter returns only Paid orders'
  );

  // 15. Student places another order and cancels it while still "Placed"
  const order2 = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: availableItems[0]._id, quantity: 1 }], notes: 'No onions' },
    studentToken
  );
  assert(order2.status === 201, 'Student places second order');
  const cancelOrder2 = await makeRequest(
    `/orders/${order2.data.data._id}/cancel`,
    'PUT',
    { reason: 'Have to attend class' },
    studentToken
  );
  assert(cancelOrder2.status === 200 && cancelOrder2.data.data.orderStatus === 'Cancelled', 'Student cancels order while in "Placed" status');
  assert(cancelOrder2.data.data.notes === 'No onions', 'Original cooking notes preserved on cancellation');
  assert(cancelOrder2.data.data.statusReason === 'Have to attend class', 'Cancellation reason recorded in statusReason');

  const modifyCancelled = await makeRequest(
    `/admin/orders/${order2.data.data._id}/status`,
    'PUT',
    { status: 'Accepted' },
    adminToken
  );
  assert(modifyCancelled.status === 400, 'Reject transition out of terminal Cancelled state (HTTP 400)');

  const payCancelled = await makeRequest(
    `/admin/orders/${order2.data.data._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(payCancelled.status === 400, 'Prevent confirming payment on Cancelled order (HTTP 400)');

  // 15b. Student places a third order and Admin rejects it with a reason
  const order3 = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: availableItems[0]._id, quantity: 1 }], notes: 'Extra chutney' },
    studentToken
  );
  assert(order3.status === 201, 'Student places third order');
  const rejectOrder3 = await makeRequest(
    `/admin/orders/${order3.data.data._id}/status`,
    'PUT',
    { status: 'Rejected', reason: 'Kitchen closed early' },
    adminToken
  );
  assert(
    rejectOrder3.status === 200 &&
      rejectOrder3.data.data.orderStatus === 'Rejected' &&
      rejectOrder3.data.data.statusReason === 'Kitchen closed early' &&
      rejectOrder3.data.data.notes === 'Extra chutney',
    'Admin rejects Placed order with reason while preserving student notes'
  );
  const modifyRejected = await makeRequest(
    `/admin/orders/${order3.data.data._id}/status`,
    'PUT',
    { status: 'Accepted' },
    adminToken
  );
  assert(modifyRejected.status === 400, 'Reject transition out of terminal Rejected state (HTTP 400)');

  const payRejected = await makeRequest(
    `/admin/orders/${order3.data.data._id}/payment`,
    'PUT',
    { paymentStatus: 'Paid' },
    adminToken
  );
  assert(payRejected.status === 400, 'Prevent confirming payment on Rejected order (HTTP 400)');

  // 16. Admin Menu Management CRUD & Food Validation
  const emptyFoodName = await makeRequest(
    '/food',
    'POST',
    { name: '   ', description: 'Invalid', price: 50, category: 'Snacks' },
    adminToken
  );
  assert(emptyFoodName.status === 400, 'Reject empty food name (HTTP 400)');

  const zeroPriceFood = await makeRequest(
    '/food',
    'POST',
    { name: 'Free Item', description: 'Zero price test', price: 0, category: 'Snacks' },
    adminToken
  );
  assert(zeroPriceFood.status === 400, 'Reject food price equal to zero (HTTP 400)');

  const negativePriceFood = await makeRequest(
    '/food',
    'POST',
    { name: 'Neg Item', description: 'Negative price test', price: -25, category: 'Snacks' },
    adminToken
  );
  assert(negativePriceFood.status === 400, 'Reject negative food price (HTTP 400)');

  const invalidImageFood = await makeRequest(
    '/food',
    'POST',
    { name: 'Bad Img', description: 'Bad URL test', price: 30, category: 'Snacks', image: 'javascript:alert(1)' },
    adminToken
  );
  assert(invalidImageFood.status === 400, 'Reject non-http image URL (HTTP 400)');

  const newDish = await makeRequest(
    '/food',
    'POST',
    {
      name: 'Paneer Kulcha',
      description: 'Stuffed spicy paneer flatbread',
      price: 65,
      category: 'Meals',
      available: true,
    },
    adminToken
  );
  assert(newDish.status === 201, 'Admin creates new food item');
  const dishId = newDish.data.data._id;

  const invalidUpdatePrice = await makeRequest(
    `/food/${dishId}`,
    'PUT',
    { price: 0 },
    adminToken
  );
  assert(invalidUpdatePrice.status === 400, 'Reject updating food price to 0 (HTTP 400)');

  // Complete availability workflow test: Available -> Order OK -> Sold Out -> Filter & Order Rejected -> Available -> Order OK
  const orderAvailableDish = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: dishId, quantity: 1 }] },
    studentToken
  );
  assert(orderAvailableDish.status === 201, 'Student can order food item when Available');

  const toggleRes = await makeRequest(
    `/food/${dishId}`,
    'PUT',
    { available: false },
    adminToken
  );
  assert(toggleRes.status === 200 && toggleRes.data.data.available === false, 'Admin marks food item Sold Out');

  const availableOnlyRes = await makeRequest('/food?available=true');
  assert(
    availableOnlyRes.status === 200 &&
      !availableOnlyRes.data.data.some((f) => f._id === dishId),
    'Available-only menu filter excludes Sold Out item'
  );

  const soldOutOnlyRes = await makeRequest('/food?available=false');
  assert(
    soldOutOnlyRes.status === 200 &&
      soldOutOnlyRes.data.data.some((f) => f._id === dishId),
    'Sold-out menu filter includes Sold Out item'
  );

  const orderSoldOutDish = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: dishId, quantity: 1 }] },
    studentToken
  );
  assert(
    orderSoldOutDish.status === 400 &&
      orderSoldOutDish.data.message.includes('currently unavailable'),
    'Backend rejects order containing item marked Sold Out (HTTP 400)'
  );

  const restoreAvailableRes = await makeRequest(
    `/food/${dishId}`,
    'PUT',
    { available: true },
    adminToken
  );
  assert(restoreAvailableRes.status === 200 && restoreAvailableRes.data.data.available === true, 'Admin restores food item to Available');

  const orderRestoredDish = await makeRequest(
    '/orders',
    'POST',
    { items: [{ foodItemId: dishId, quantity: 1 }] },
    studentToken
  );
  assert(orderRestoredDish.status === 201, 'Student can order food item again once marked Available');

  // Delete dish
  const deleteRes = await makeRequest(`/food/${dishId}`, 'DELETE', null, adminToken);
  assert(deleteRes.status === 200 && deleteRes.data.success, 'Admin deletes food item');

  // 17. Admin Analytics Verification Against Actual Database Records
  const invalidRangeAnalytics = await makeRequest(
    '/admin/dashboard?range=invalid',
    'GET',
    null,
    adminToken
  );
  assert(invalidRangeAnalytics.status === 400, 'Reject invalid analytics range parameter (HTTP 400)');

  const invertedDateAnalytics = await makeRequest(
    '/admin/dashboard?range=custom&startDate=2026-12-10&endDate=2026-12-01',
    'GET',
    null,
    adminToken
  );
  assert(invertedDateAnalytics.status === 400, 'Reject inverted custom analytics date range (HTTP 400)');

  const [allOrdersForVerify, analyticsAllRes, analyticsTodayRes, analyticsEmptyRes] =
    await Promise.all([
      makeRequest('/admin/orders', 'GET', null, adminToken),
      makeRequest('/admin/dashboard?range=all', 'GET', null, adminToken),
      makeRequest('/admin/dashboard?range=today', 'GET', null, adminToken),
      makeRequest(
        '/admin/dashboard?range=custom&startDate=2020-01-01&endDate=2020-01-03',
        'GET',
        null,
        adminToken
      ),
    ]);

  assert(analyticsAllRes.status === 200 && analyticsAllRes.data.analytics, 'Analytics payload returned for range=all');
  const dbOrders = allOrdersForVerify.data.data;
  const aStats = analyticsAllRes.data.stats;
  const aData = analyticsAllRes.data.analytics;

  const expectedTotalOrders = dbOrders.length;
  const expectedCompleted = dbOrders.filter((o) => o.orderStatus === 'Completed').length;
  const expectedActive = dbOrders.filter((o) =>
    ['Placed', 'Accepted', 'Preparing', 'Ready for Pickup'].includes(o.orderStatus)
  ).length;
  const expectedConfirmedRev = Number(
    dbOrders
      .filter((o) => o.paymentStatus === 'Paid')
      .reduce((sum, o) => sum + o.totalAmount, 0)
      .toFixed(2)
  );
  const distributionSum = aData.statusDistribution.reduce((s, d) => s + d.count, 0);

  assert(aStats.totalOrders === expectedTotalOrders, 'Analytics totalOrders matches exact DB record count');
  assert(aStats.completedOrders === expectedCompleted, 'Analytics completedOrders matches exact DB count');
  assert(aStats.activeOrders === expectedActive, 'Analytics activeOrders matches exact DB count');
  assert(
    aStats.confirmedRevenue === expectedConfirmedRev,
    'Analytics confirmedRevenue strictly sums genuinely Paid orders only'
  );
  assert(distributionSum === expectedTotalOrders, 'Order status distribution sums to totalOrders');
  assert(
    Array.isArray(aData.dailyStats) && aData.dailyStats.length === 7,
    'Daily order statistics returns 7-day window for range=all'
  );
  assert(
    Array.isArray(aData.topFoodItems) &&
      aData.topFoodItems.length > 0 &&
      aData.topFoodItems[0].totalQuantity >= aData.topFoodItems[aData.topFoodItems.length - 1].totalQuantity,
    'Top ordered food items sorted descending by quantity'
  );
  assert(
    analyticsTodayRes.status === 200 && analyticsTodayRes.data.analytics.dailyStats.length === 1,
    'Analytics range=today returns single-day dailyStats'
  );
  assert(
    analyticsEmptyRes.status === 200 &&
      analyticsEmptyRes.data.stats.totalOrders === 0 &&
      analyticsEmptyRes.data.stats.confirmedRevenue === 0 &&
      analyticsEmptyRes.data.analytics.topFoodItems.length === 0 &&
      analyticsEmptyRes.data.analytics.dailyStats.length === 3,
    'Empty date range handles zero orders gracefully'
  );

  console.log('\n========================================================');
  console.log('🎉 ALL END-TO-END SYSTEM INTEGRATION TESTS PASSED (16/16)');
  console.log('========================================================\n');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Fatal Test Failure:', err);
  process.exit(1);
});
