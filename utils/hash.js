const bcrypt = require("bcrypt");

async function hashValue(value) {
  return await bcrypt.hash(value, 10);
}

async function compareValue(value, hash) {
  return await bcrypt.compare(value, hash);
}

module.exports = { hashValue, compareValue };
