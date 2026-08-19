import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { cancellation_request_id, action, comments } = body;

    if (!cancellation_request_id || !action) {
      return Response.json({ error: 'cancellation_request_id and action are required' }, { status: 400 });
    }

    if (!['approve', 'reject'].includes(action)) {
      return Response.json({ error: 'action must be approve or reject' }, { status: 400 });
    }

    if (action === 'reject' && !comments?.trim()) {
      return Response.json({ error: 'Rejection reason is required' }, { status: 400 });
    }

    // Get the cancellation request
    const cancellationRequest = await base44.asServiceRole.entities.CancellationRequest.get(cancellation_request_id);
    if (!cancellationRequest) {
      return Response.json({ error: 'Cancellation request not found' }, { status: 404 });
    }

    if (cancellationRequest.status !== 'pending') {
      return Response.json({ error: 'This cancellation request has already been processed' }, { status: 400 });
    }

    const today = new Date().toISOString().split('T')[0];

    if (action === 'approve') {
      // Update the cancellation request to approved
      await base44.asServiceRole.entities.CancellationRequest.update(cancellation_request_id, {
        status: 'approved',
        approved_by: user.email,
        approval_date: today,
        approval_comments: comments || '',
      });

      // Update the original request status to cancelled
      const { original_request_id, original_request_entity_name } = cancellationRequest;
      const entityMap = {
        LeaveRequest: base44.asServiceRole.entities.LeaveRequest,
        LoanRequest: base44.asServiceRole.entities.LoanRequest,
        TravelRequest: base44.asServiceRole.entities.TravelRequest,
        ExpenseClaim: base44.asServiceRole.entities.ExpenseClaim,
        ProfileChangeRequest: base44.asServiceRole.entities.ProfileChangeRequest,
      };

      const entity = entityMap[original_request_entity_name];
      if (entity) {
        await entity.update(original_request_id, {
          status: 'cancelled',
        });
      }

      return Response.json({ success: true, message: 'Cancellation approved and original request cancelled.' });
    } else {
      // Reject the cancellation request
      await base44.asServiceRole.entities.CancellationRequest.update(cancellation_request_id, {
        status: 'rejected',
        approved_by: user.email,
        approval_date: today,
        rejection_reason: comments,
      });

      return Response.json({ success: true, message: 'Cancellation request rejected.' });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});