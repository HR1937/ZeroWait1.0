const caseModel = require("../models/caseModel");
const visitModel = require("../models/visit.model");

const generatePublicId = require("../utils/generatePublicId");
const generateAccessCode = require("../utils/generateAccessCode");
const { hashValue } = require("../utils/hash");

async function createVisit(data) {
  const { patient_id, receptionist_id, department_id } = data;

  // DB decides reuse vs new
  const caseId = await caseModel.getOrCreateCase(patient_id, department_id);

  // refresh validity
  await caseModel.touchCase(caseId);

  const publicId = generatePublicId();
  const accessCode = generateAccessCode();
  const codeHash = await hashValue(accessCode);

  await visitModel.createVisit(
    caseId,
    patient_id,
    receptionist_id,
    publicId,
    codeHash,
  );

  return {
    public_id: publicId,
    access_code: accessCode,
  };
}

module.exports = { createVisit };
