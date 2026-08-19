import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Fetches total pending approvals for the current user and returns a count.
 * Used in the sidebar to show a badge next to the Approvals nav item.
 */
export function usePendingRequestsCount(currentUser) {
  const enabled = !!currentUser;

  const { data: leaveData } = useQuery({
    queryKey: ['sidebar-pending-leaves'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredLeaveRequests', { filters: { status: 'pending' } });
      return res.data?.leave_requests || [];
    },
    enabled,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: travelData } = useQuery({
    queryKey: ['sidebar-pending-travels'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredTravelRequests', { filters: { status: 'pending' } });
      return res.data?.travel_requests || [];
    },
    enabled,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: loanData } = useQuery({
    queryKey: ['sidebar-pending-loans'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFilteredLoanRequests', { filters: { status: 'pending' } });
      return res.data?.loan_requests || [];
    },
    enabled,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const { data: settlementData } = useQuery({
    queryKey: ['sidebar-pending-settlements', currentUser?.hr_role, currentUser?.role],
    queryFn: async () => {
      const allRequests = await base44.entities.VacationSettlementRequest.list('-created_date');
      if (currentUser?.hr_role === 'hr_supervisor') return allRequests.filter(r => r.status === 'pending_supervisor');
      if (currentUser?.hr_role === 'hr_manager') return allRequests.filter(r => r.status === 'pending_manager');
      if (currentUser?.role === 'admin') return allRequests.filter(r => r.status === 'pending_supervisor' || r.status === 'pending_manager');
      return [];
    },
    enabled,
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const isAdmin = currentUser?.role === 'admin';
  const isManager = currentUser?.role !== 'admin';

  const leaveCount = (leaveData || []).filter(l =>
    isAdmin ? l.current_approver_role === 'hr' : l.current_approver_role === 'manager'
  ).length;

  const travelCount = (travelData || []).filter(t =>
    isAdmin ? t.current_approver_role === 'finance' : t.current_approver_role === 'manager'
  ).length;

  const loanCount = (loanData || []).filter(l =>
    isAdmin
      ? l.current_approver_role === 'hr' || l.current_approver_role === 'senior_management'
      : l.current_approver_role === 'manager'
  ).length;

  const settlementCount = (settlementData || []).length;

  return leaveCount + travelCount + loanCount + settlementCount;
}

export default function PendingRequestsBadge({ count }) {
  if (!count || count === 0) return null;
  return (
    <span className="ml-auto bg-amber-500 text-white text-xs font-bold rounded-full min-w-[20px] h-5 flex items-center justify-center px-1.5">
      {count > 99 ? '99+' : count}
    </span>
  );
}