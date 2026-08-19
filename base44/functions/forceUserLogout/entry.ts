import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { userId } = await req.json();

    if (!userId) {
      return Response.json({ error: 'userId is required' }, { status: 400 });
    }

    // Set force_logout flag to true for the target user
    await base44.asServiceRole.entities.User.update(userId, {
      force_logout: true
    });

    return Response.json({ 
      success: true,
      message: 'User will be disconnected on next activity check'
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});