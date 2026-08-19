import React from "react";
import { DollarSign, Clock, CheckCircle2, TrendingUp } from "lucide-react";
import StatCard from "@/components/hrms/StatCard";

export default function LoanStats({ loans }) {
  const pending = loans.filter((l) => l.status === "pending").length;
  const disbursed = loans.filter((l) => l.status === "disbursed");
  const outstanding = disbursed.reduce(
    (sum, l) => sum + (l.current_balance || l.approved_amount || 0),
    0
  );
  const totalRequested = loans.reduce(
    (sum, l) => sum + (l.amount_requested || 0),
    0
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <StatCard
        title="Total Loan Requests"
        value={loans.length}
        icon={DollarSign}
        bgColor="from-emerald-500 to-emerald-600"
      />
      <StatCard
        title="Pending Approval"
        value={pending}
        icon={Clock}
        bgColor="from-amber-500 to-amber-600"
      />
      <StatCard
        title="Disbursed Loans"
        value={disbursed.length}
        icon={CheckCircle2}
        bgColor="from-blue-500 to-blue-600"
      />
      <StatCard
        title="Outstanding Balance"
        value={`${outstanding.toLocaleString()} SAR`}
        icon={TrendingUp}
        bgColor="from-red-500 to-red-600"
      />
    </div>
  );
}