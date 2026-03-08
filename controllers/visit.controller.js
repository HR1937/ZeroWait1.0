const visitService = require("../services/visit.service");

async function createVisit(req, res) {
  try {
    const result = await visitService.createVisit(req.body);
    res.status(201).json(result);
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Failed to create visit!" });
  }
}
module.exports = { createVisit };
