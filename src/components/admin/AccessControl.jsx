import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { useTranslation } from '@/components/TranslationContext';

// HOC to protect pages based on page_access
export function withPageAccess(Component, pageName) {
  return function ProtectedComponent(props) {
    const { t } = useTranslation();
    const { data: user, isLoading } = useQuery({
      queryKey: ['current-user-access'],
      queryFn: () => base44.auth.me()
    });

    const { data: userData } = useQuery({
      queryKey: ['user-page-access', user?.email],
      queryFn: async () => {
        const users = await base44.entities.User.list();
        return users.find(u => u.email === user.email);
      },
      enabled: !!user?.email
    });

    if (isLoading) {
      return (
        <div className="p-6 lg:p-8">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-slate-200 rounded w-1/4"></div>
            <div className="h-32 bg-slate-200 rounded"></div>
          </div>
        </div>
      );
    }

    // Admin always has access
    if (user?.role === 'admin') {
      return <Component {...props} />;
    }

    // If no page_access defined, allow default access
    if (!userData?.page_access || userData.page_access.length === 0) {
      return <Component {...props} />;
    }

    // Check if user has access to this specific page
    if (!userData.page_access.includes(pageName)) {
      return (
        <div className="p-6 lg:p-8">
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-12 text-center">
              <AlertCircle className="w-16 h-16 mx-auto mb-4 text-red-600" />
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h2>
              <p className="text-slate-600">
                You don't have permission to access this page. Please contact your administrator.
              </p>
            </CardContent>
          </Card>
        </div>
      );
    }

    return <Component {...props} />;
  };
}

// Hook to check if user has access to a page
export function usePageAccess(pageName) {
  const { data: user } = useQuery({
    queryKey: ['current-user-access'],
    queryFn: () => base44.auth.me()
  });

  const { data: userData } = useQuery({
    queryKey: ['user-page-access', user?.email],
    queryFn: async () => {
      const users = await base44.entities.User.list();
      return users.find(u => u.email === user.email);
    },
    enabled: !!user?.email
  });

  // Admin always has access
  if (user?.role === 'admin') {
    return true;
  }

  // If no page_access defined, allow default access
  if (!userData?.page_access || userData.page_access.length === 0) {
    return true;
  }

  // Check if user has access to this specific page
  return userData.page_access.includes(pageName);
}