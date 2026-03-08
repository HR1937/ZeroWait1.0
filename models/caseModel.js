const { pool } = require("../config/db");

async function getOrCreateCase(patientId, departmentId) {
  try {
    // try to create new case
    const [result] = await pool.execute(
      `INSERT INTO cases (patient_id, department_id, status, last_visit_at)
       VALUES (?, ?, 'active', NOW())`,
      [patientId, departmentId],
    );

    return result.insertId;
  } catch (e) {
    // case already exists → fetch it
    const [rows] = await pool.execute(
      `SELECT case_id FROM cases
       WHERE patient_id=? AND department_id=? AND status='active'`,
      [patientId, departmentId],
    );

    if (rows.length === 0) throw e; // real error

    return rows[0].case_id;
  }
}

async function touchCase(caseId) {
  if (!caseId) throw new Error("caseId missing in touchCase");

  await pool.execute(`UPDATE cases SET last_visit_at = NOW() WHERE case_id=?`, [
    caseId,
  ]);
}

module.exports = { getOrCreateCase, touchCase };
