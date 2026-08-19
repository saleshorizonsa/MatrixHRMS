import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Users, Link as LinkIcon, CheckCircle2, XCircle, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function LinkEmployeesToUsers() {
  const [linkingResults, setLinkingResults] = useState(null);
  const queryClient = useQueryClient();

  const { data: users = [], isLoading: loadingUsers } = useQuery({
    queryKey: ['all-users'],
    queryFn: () => base44.entities.User.list()
  });

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ['all-employees'],
    queryFn: () => base44.entities.Employee.list()
  });

  const linkUsersMutation = useMutation({
    mutationFn: () => base44.functions.invoke('linkUsersToEmployees'),
    onSuccess: (response) => {
      setLinkingResults(response.data.results);
      queryClient.invalidateQueries(['all-users']);
      toast.success(response.data.message);
    },
    onError: (error) => {
      toast.error('Failed to link users: ' + error.message);
    }
  });

  const handleLinkAll = () => {
    if (window.confirm('This will automatically link all users to employees based on email matching. Continue?')) {
      linkUsersMutation.mutate();
    }
  };

  const getStatusBadge = (user) => {
    const employee = employees.find(emp => emp.email?.toLowerCase() === user.email?.toLowerCase());
    
    if (!employee) {
      return <Badge variant="outline" className="text-red-600 border-red-300">No Employee Match</Badge>;
    }
    
    if (user.employee_id === employee.id) {
      return <Badge className="bg-emerald-600">Linked</Badge>;
    }
    
    return <Badge variant="outline" className="text-amber-600 border-amber-300">Not Linked</Badge>;
  };

  const getEmployeeName = (user) => {
    const employee = employees.find(emp => emp.email?.toLowerCase() === user.email?.toLowerCase());
    if (employee) {
      return `${employee.first_name} ${employee.last_name} (${employee.employee_id})`;
    }
    return 'No matching employee';
  };

  if (loadingUsers || loadingEmployees) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-slate-400" />
          <p className="text-slate-600">Loading users and employees...</p>
        </CardContent>
      </Card>
    );
  }

  const linkedCount = users.filter(user => {
    const employee = employees.find(emp => emp.email?.toLowerCase() === user.email?.toLowerCase());
    return employee && user.employee_id === employee.id;
  }).length;

  const notLinkedCount = users.filter(user => {
    const employee = employees.find(emp => emp.email?.toLowerCase() === user.email?.toLowerCase());
    return employee && user.employee_id !== employee.id;
  }).length;

  const noMatchCount = users.filter(user => {
    return !employees.find(emp => emp.email?.toLowerCase() === user.email?.toLowerCase());
  }).length;

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600 mb-1">Total Users</p>
                <p className="text-3xl font-bold text-slate-900">{users.length}</p>
              </div>
              <Users className="w-8 h-8 text-slate-400" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-emerald-700 mb-1">Linked</p>
                <p className="text-3xl font-bold text-emerald-900">{linkedCount}</p>
              </div>
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-amber-700 mb-1">Not Linked</p>
                <p className="text-3xl font-bold text-amber-900">{notLinkedCount}</p>
              </div>
              <AlertCircle className="w-8 h-8 text-amber-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-red-700 mb-1">No Match</p>
                <p className="text-3xl font-bold text-red-900">{noMatchCount}</p>
              </div>
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Info Alert */}
      <Alert>
        <AlertCircle className="w-4 h-4" />
        <AlertDescription>
          <strong>How it works:</strong> Users are automatically linked to employee records based on email matching. 
          This ensures that users can access the system with the correct employee context and permissions.
        </AlertDescription>
      </Alert>

      {/* Action Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <LinkIcon className="w-5 h-5" />
              Auto-Link Users to Employees
            </CardTitle>
            <Button 
              onClick={handleLinkAll}
              disabled={linkUsersMutation.isPending || notLinkedCount === 0}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {linkUsersMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Linking...
                </>
              ) : (
                <>
                  <LinkIcon className="w-4 h-4 mr-2" />
                  Link All Users
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-slate-600 mb-4">
            Click the button above to automatically link all users to their corresponding employee records based on email matching.
          </p>
        </CardContent>
      </Card>

      {/* Results */}
      {linkingResults && (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardHeader>
            <CardTitle className="text-emerald-900">Linking Results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <p><strong>Total Users:</strong> {linkingResults.total_users}</p>
              <p><strong>Total Employees:</strong> {linkingResults.total_employees}</p>
              <p className="text-emerald-700"><strong>Newly Linked:</strong> {linkingResults.linked}</p>
              <p><strong>Already Linked:</strong> {linkingResults.already_linked}</p>
              <p className="text-red-600"><strong>No Match:</strong> {linkingResults.no_match}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* User List */}
      <Card>
        <CardHeader>
          <CardTitle>User-Employee Linkage Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {users.map(user => (
              <div key={user.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-slate-50">
                <div className="flex-1">
                  <p className="font-medium text-slate-900">{user.full_name}</p>
                  <p className="text-sm text-slate-500">{user.email}</p>
                  <p className="text-xs text-slate-400 mt-1">{getEmployeeName(user)}</p>
                </div>
                {getStatusBadge(user)}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}