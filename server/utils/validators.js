const mongoose = require('mongoose');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{6,100}$/;

const isNonEmptyString = (val) =>
  typeof val === 'string' && val.trim().length > 0;

const isValidEmail = (email) =>
  typeof email === 'string' && EMAIL_REGEX.test(email.trim());

const isValidPassword = (password) =>
  typeof password === 'string' && PASSWORD_COMPLEXITY_REGEX.test(password);

const isValidHttpUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const isPositiveNumber = (val) => {
  if (val === null || val === undefined || typeof val === 'boolean' || val === '') {
    return false;
  }
  const num = Number(val);
  return Number.isFinite(num) && num > 0;
};

const isPositiveInteger = (val) => {
  if (val === null || val === undefined || typeof val === 'boolean' || val === '') {
    return false;
  }
  const num = Number(val);
  return Number.isInteger(num) && num > 0;
};

const isValidObjectId = (id) =>
  typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);

module.exports = {
  EMAIL_REGEX,
  PASSWORD_COMPLEXITY_REGEX,
  isNonEmptyString,
  isValidEmail,
  isValidPassword,
  isValidHttpUrl,
  isPositiveNumber,
  isPositiveInteger,
  isValidObjectId,
};
