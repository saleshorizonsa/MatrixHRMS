import React, { useState, useEffect } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Circle, Users, Clock, RefreshCw, Power } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function LiveUsersMonitor() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Fetch all users with their activity status
  const { data: users = [], isLoading, refetch } = useQuery({
    queryKey: ['live-users'],
    queryFn: async () => {
      const allUsers = await base44.entities.User.list('-last_active_at');
      return allUsers;
    },
    refetchInterval: autoRefresh ? 10000 : false // Refresh every 10 seconds
  });

  // Determine if user is online (active in last 5 minutes)
  const isUserOnline = (lastActiveAt) => {
    if (!lastActiveAt) return false;
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    return new Date(lastActiveAt) > fiveMinutesAgo;
  };

  const onlineUsers = users.filter(u => isUserOnline(u.last_active_at));
  const offlineUsers = users.filter(u => !isUserOnline(u.last_active_at));

  // Mutation to force user logout
  const disconnectMutation = useMutation({
    mutationFn: async (userId) => {
      await base44.entities.User.update(userId, { force_logout: true });
    },
    onSuccess: () => {
      toast.success('User will be disconnected on next activity check');
      queryClient.invalidateQueries(['live-users']);
    },
    onError: () => {
      toast.error('Failed to disconnect user');
    }
  });

  const handleDisconnect = (user) => {
    if (confirm(`Are you sure you want to disconnect ${user.full_name || user.email}?`)) {
      disconnectMutation.mutate(user.id);
    }
  };

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="border-b bg-gradient-to-r from-green-50 to-white">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-green-600" />
            Live Connected Users
            <Badge variant="outline" className="ml-2">
              {onlineUsers.length} Online
            </Badge>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={autoRefresh ? 'text-green-600' : 'text-slate-400'}
            >
              <RefreshCw className={`w-4 h-4 ${autoRefresh ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {isLoading ? (
          <div className="text-center py-8">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-slate-400" />
            <p className="text-sm text-slate-500 mt-2">Loading users...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Online Users */}
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <Circle className="w-3 h-3 text-green-500 fill-green-500" />
                Online ({onlineUsers.length})
              </h3>
              {onlineUsers.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center bg-slate-50 rounded-lg">
                  No users currently online
                </p>
              ) : (
                <div className="space-y-2">
                  {onlineUsers.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between p-3 rounded-lg border border-green-200 bg-green-50/50 hover:bg-green-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white font-semibold">
                            {user.full_name?.charAt(0) || user.email?.charAt(0).toUpperCase()}
                          </div>
                          <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white"></div>
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{user.full_name || user.email}</p>
                          <p className="text-xs text-slate-500">{user.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <Badge className="bg-green-100 text-green-700 border-green-200">
                            Online
                          </Badge>
                          {user.last_active_at && (
                            <p className="text-xs text-slate-500 mt-1">
                              <Clock className="w-3 h-3 inline mr-1" />
                              {formatDistanceToNow(new Date(user.last_active_at), { addSuffix: true })}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDisconnect(user)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Power className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recently Offline Users */}
            {offlineUsers.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <Circle className="w-3 h-3 text-slate-400" />
                  Recently Offline ({offlineUsers.slice(0, 10).length})
                </h3>
                <div className="space-y-2">
                  {offlineUsers.slice(0, 10).map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-400 to-slate-500 flex items-center justify-center text-white font-semibold">
                            {user.full_name?.charAt(0) || user.email?.charAt(0).toUpperCase()}
                          </div>
                          <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-slate-400 rounded-full border-2 border-white"></div>
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{user.full_name || user.email}</p>
                          <p className="text-xs text-slate-500">{user.email}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className="text-slate-600">
                          Offline
                        </Badge>
                        {user.last_active_at ? (
                          <p className="text-xs text-slate-500 mt-1">
                            <Clock className="w-3 h-3 inline mr-1" />
                            {formatDistanceToNow(new Date(user.last_active_at), { addSuffix: true })}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400 mt-1">Never active</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}