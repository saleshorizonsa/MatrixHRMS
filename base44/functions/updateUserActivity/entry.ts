import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Get current user
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user has force_logout flag set
    if (user.force_logout) {
      return Response.json({ 
        error: 'Force logout', 
        force_logout: true 
      }, { status: 401 });
    }

    // Update user activity and clear force_logout flag
    const currentTime = new Date().toISOString();
    await base44.asServiceRole.entities.User.update(user.id, {
      is_online: true,
      last_active_at: currentTime,
      force_logout: false
    });

    return Response.json({ 
      success: true,
      last_active_at: currentTime
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});