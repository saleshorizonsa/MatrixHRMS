import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only HR (admin) can reverse EOSB records
    if (user.role !== 'admin') {
      return Response.json({ error: 'Only HR can reverse EOSB records' }, { status: 403 });
    }

    const { eosbRecordId, reason } = await req.json();

    if (!eosbRecordId) {
      return Response.json({ error: 'eosbRecordId is required' }, { status: 400 });
    }

    if (!reason || !reason.trim()) {
      return Response.json({ error: 'Reversal reason is required' }, { status: 400 });
    }

    // Fetch the EOSB record
    const eosbRecords = await base44.asServiceRole.entities.EOSBRecord.filter({ id: eosbRecordId });
    if (eosbRecords.length === 0) {
      return Response.json({ error: 'EOSB record not found' }, { status: 404 });
    }

    const eosbRecord = eosbRecords[0];

    // Already reversed/cancelled — nothing to do
    if (eosbRecord.status === 'reversed' || eosbRecord.status === 'cancelled') {
      return Response.json({ error: 'This EOSB record is already reversed or cancelled' }, { status: 400 });
    }

    const today = new Date().toISOString().split('T')[0];
    const oldStatus = eosbRecord.status;

    // Update the EOSB record status to reversed
    await base44.asServiceRole.entities.EOSBRecord.update(eosbRecordId, {
      status: 'reversed',
      reversed_by: user.email,
      reversal_date: today,
      reversal_reason: reason.trim()
    });

    // Log to ChangeLog for audit trail
    await base44.asServiceRole.entities.ChangeLog.create({
      entity_name: 'EOSBRecord',
      entity_id: eosbRecordId,
      change_type: 'update',
      changed_by_email: user.email,
      changed_by_name: user.full_name || user.email,
      old_values: JSON.stringify({ status: oldStatus, net_eosb_amount: eosbRecord.net_eosb_amount }),
      new_values: JSON.stringify({
        status: 'reversed',
        reversed_by: user.email,
        reversal_date: today,
        reversal_reason: reason.trim()
      }),
      summary: `EOSB record reversed for employee ${eosbRecord.employee_id}. Previous status: ${oldStatus}, Net EOSB: ${eosbRecord.net_eosb_amount} SAR.`,
      notes: `Reversal reason: ${reason.trim()}`
    });

    return Response.json({
      success: true,
      message: 'EOSB record reversed successfully. No payroll impact — EOSB is paid separately by finance.'
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}