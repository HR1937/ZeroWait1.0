const { pool } = require("../config/db");

async function createVisit(
  caseId,
  patientId,
  receptionistId,
  publicId,
  codeHash,
) {
  await pool.execute(
    `INSERT INTO visits (case_id, patient_id, receptionist_id, public_id, access_code_hash)
         VALUES (?, ?, ?, ?, ?)`,
    [caseId, patientId, receptionistId, publicId, codeHash],
  );
}

module.exports = { createVisit };
