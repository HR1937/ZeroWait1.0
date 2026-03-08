const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generatePublicId(length = 8) {
  let id = "";
  for (let i = 0; i < length; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

module.exports = generatePublicId;
