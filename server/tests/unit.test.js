const assert = require('assert');
const {
  isNonEmptyString,
  isValidEmail,
  isValidPassword,
  isValidHttpUrl,
  isPositiveNumber,
  isPositiveInteger,
  isValidObjectId,
} = require('../utils/validators');
const {
  getAllowedAdminTransitions,
  isValidAdminTransition,
} = require('../utils/orderStatus');
const {
  getAvailablePickupDays,
  validateScheduledPickupTime,
} = require('../utils/pickupSlots');
const generateOrderId = require('../utils/generateOrderId');
const { getRequiredEnv, getAllowedOrigins } = require('../config/env');

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`✓ UNIT PASS: ${name}`);
  } catch (err) {
    console.error(`✗ UNIT FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

console.log('========================================================');
console.log('Running CanteenConnect Backend Unit Test Suite');
console.log('========================================================\n');

// 1. Validators Unit Tests
test('isValidEmail accepts standard and multi-char TLD campus emails', () => {
  assert.strictEqual(isValidEmail('student@college.edu'), true);
  assert.strictEqual(isValidEmail('user.name+tag@campus.info'), true);
  assert.strictEqual(isValidEmail('invalid-email'), false);
  assert.strictEqual(isValidEmail('user@domain'), false);
  assert.strictEqual(isValidEmail({ $ne: '' }), false);
});

test('isValidPassword enforces 6-100 chars with letter and digit', () => {
  assert.strictEqual(isValidPassword('Student@123'), true);
  assert.strictEqual(isValidPassword('pass12'), true);
  assert.strictEqual(isValidPassword('123456'), false);
  assert.strictEqual(isValidPassword('abcdef'), false);
  assert.strictEqual(isValidPassword('a1'), false);
  assert.strictEqual(isValidPassword(null), false);
});

test('isValidHttpUrl only allows http/https URLs', () => {
  assert.strictEqual(isValidHttpUrl('https://images.unsplash.com/a.jpg'), true);
  assert.strictEqual(isValidHttpUrl('http://localhost:5000/img.png'), true);
  assert.strictEqual(isValidHttpUrl('javascript:alert(1)'), false);
  assert.strictEqual(isValidHttpUrl('ftp://example.com/a.png'), false);
  assert.strictEqual(isValidHttpUrl('not a url'), false);
});

test('isPositiveNumber rejects 0, negatives, booleans, and NaN', () => {
  assert.strictEqual(isPositiveNumber(1), true);
  assert.strictEqual(isPositiveNumber(29.5), true);
  assert.strictEqual(isPositiveNumber('45'), true);
  assert.strictEqual(isPositiveNumber(0), false);
  assert.strictEqual(isPositiveNumber(-5), false);
  assert.strictEqual(isPositiveNumber(true), false);
  assert.strictEqual(isPositiveNumber(''), false);
  assert.strictEqual(isPositiveNumber(NaN), false);
});

test('isPositiveInteger rejects 0, negatives, decimals, and booleans', () => {
  assert.strictEqual(isPositiveInteger(1), true);
  assert.strictEqual(isPositiveInteger(50), true);
  assert.strictEqual(isPositiveInteger('3'), true);
  assert.strictEqual(isPositiveInteger(1.5), false);
  assert.strictEqual(isPositiveInteger(0), false);
  assert.strictEqual(isPositiveInteger(-1), false);
  assert.strictEqual(isPositiveInteger(true), false);
});

test('isValidObjectId and isNonEmptyString handle edge cases', () => {
  assert.strictEqual(isValidObjectId('507f1f77bcf86cd799439011'), true);
  assert.strictEqual(isValidObjectId('not-an-id'), false);
  assert.strictEqual(isNonEmptyString('Samosa'), true);
  assert.strictEqual(isNonEmptyString('   '), false);
  assert.strictEqual(isNonEmptyString(123), false);
});

// 2. Order Status State Machine Unit Tests
test('Order status state machine enforces valid progression only', () => {
  assert.strictEqual(isValidAdminTransition('Placed', 'Accepted'), true);
  assert.strictEqual(isValidAdminTransition('Placed', 'Rejected'), true);
  assert.strictEqual(isValidAdminTransition('Placed', 'Preparing'), false);
  assert.strictEqual(isValidAdminTransition('Placed', 'Completed'), false);
  assert.strictEqual(isValidAdminTransition('Accepted', 'Preparing'), true);
  assert.strictEqual(isValidAdminTransition('Accepted', 'Ready for Pickup'), false);
  assert.strictEqual(isValidAdminTransition('Preparing', 'Ready for Pickup'), true);
  assert.strictEqual(isValidAdminTransition('Ready for Pickup', 'Completed'), true);
  assert.strictEqual(isValidAdminTransition('Ready for Pickup', 'Preparing'), false);
  assert.deepStrictEqual(getAllowedAdminTransitions('Completed'), []);
  assert.deepStrictEqual(getAllowedAdminTransitions('Cancelled'), []);
  assert.deepStrictEqual(getAllowedAdminTransitions('Rejected'), []);
});

// 3. Pickup Slots Unit Tests
test('Pickup slots respect operating hours, past times, and Sundays', () => {
  // Reference "now": Wednesday Dec 2, 2026 at 10:10 AM local
  const wedMorning = new Date(2026, 11, 2, 10, 10, 0, 0);
  const days = getAvailablePickupDays(wedMorning);
  assert.strictEqual(days.length, 2);
  assert.strictEqual(days[0].dayLabel, 'Today');
  // At 10:10 AM with 15 min lead, earliest slot today is 10:30 AM
  assert.strictEqual(days[0].slots[0].timeLabel, '10:30 AM');

  // Past slot rejected
  const pastCheck = validateScheduledPickupTime(
    new Date(2026, 11, 2, 9, 30, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(pastCheck.valid, false);

  // Valid future weekday slot (1:30 PM) accepted
  const validWedSlot = validateScheduledPickupTime(
    new Date(2026, 11, 2, 13, 30, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(validWedSlot.valid, true);

  // Outside operating hours (8:00 PM) rejected
  const afterHours = validateScheduledPickupTime(
    new Date(2026, 11, 2, 20, 0, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(afterHours.valid, false);

  // Saturday 4:00 PM rejected (Sat closes at 3:00 PM)
  const satLate = validateScheduledPickupTime(
    new Date(2026, 11, 5, 16, 0, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(satLate.valid, false);

  // Saturday 2:30 PM accepted
  const satValid = validateScheduledPickupTime(
    new Date(2026, 11, 5, 14, 30, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(satValid.valid, true);

  // Sunday closed rejected
  const sundaySlot = validateScheduledPickupTime(
    new Date(2026, 11, 6, 12, 0, 0, 0).toISOString(),
    wedMorning
  );
  assert.strictEqual(sundaySlot.valid, false);
});

// 4. Order ID Generator Unit Test
test('generateOrderId produces ORD-YYYYMMDD-XXXX format', () => {
  const id = generateOrderId();
  assert.match(id, /^ORD-\d{8}-\d{4}$/);
});

// 5. Env Helpers Unit Tests
test('getRequiredEnv and getAllowedOrigins behave securely', () => {
  const prevSecret = process.env.JWT_SECRET;
  const prevOrigins = process.env.CORS_ORIGINS;
  const prevClient = process.env.CLIENT_URL;

  process.env.JWT_SECRET = '';
  assert.throws(() => getRequiredEnv('JWT_SECRET'), /Missing required environment variable/);
  process.env.JWT_SECRET = '  my_secret_value  ';
  assert.strictEqual(getRequiredEnv('JWT_SECRET'), 'my_secret_value');

  process.env.CORS_ORIGINS = 'https://app.canteen.edu, https://admin.canteen.edu';
  process.env.CLIENT_URL = 'http://localhost:5173';
  const origins = getAllowedOrigins();
  assert.deepStrictEqual(origins, [
    'https://app.canteen.edu',
    'https://admin.canteen.edu',
    'http://localhost:5173',
  ]);

  if (prevSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = prevSecret;
  if (prevOrigins === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = prevOrigins;
  if (prevClient === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = prevClient;
});

console.log(`\n🎉 ALL ${passed} UNIT TESTS PASSED!\n`);
