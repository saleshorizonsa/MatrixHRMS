import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTranslation } from '@/components/TranslationContext';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { UserPlus, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const formSchema = z.object({
  email: z.string().email("Invalid email address."),
  role_id: z.string().min(1, "Role is required."),
});

export default function InviteUserForm() {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      role_id: "",
    },
  });

  const { data: roles, isLoading: isLoadingRoles } = useQuery({
    queryKey: ['roles'],
    queryFn: async () => {
      const allRoles = await base44.entities.Role.list();
      return allRoles.filter(role => !role.is_system_role && role.role_code !== 'admin');
    },
  });

  const { data: currentUser } = useQuery({
    queryKey: ['current-user-invite'],
    queryFn: () => base44.auth.me()
  });

  const inviteMutation = useMutation({
    mutationFn: async (values) => {
      // Step 1: Invite user with base "user" role
      await base44.users.inviteUser(values.email, "user");
      
      // Step 2: Assign custom role via UserRole entity
      const selectedRole = roles.find(r => r.id === values.role_id);
      await base44.entities.UserRole.create({
        user_email: values.email,
        role_id: values.role_id,
        company_id: "default", // You might want to make this selectable
        assigned_by: currentUser?.email || "system",
        status: "active"
      });

      return { email: values.email, role_name: selectedRole?.role_name };
    },
    onSuccess: (data) => {
      toast.success(`Invitation sent to ${data.email} with role: ${data.role_name}`);
      form.reset();
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['user-roles'] });
    },
    onError: (error) => {
      console.error("Invitation failed:", error);
      toast.error(t('invitation_failed') + ': ' + (error.message || 'Unknown error'));
    }
  });

  const onSubmit = async (values) => {
    inviteMutation.mutate(values);
  };

  return (
    <Card>
      <CardHeader className={isRTL ? 'text-right' : ''}>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="w-5 h-5" /> {t('invite_user')}
        </CardTitle>
        <CardDescription>{t('invite_user_desc')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Alert className="mb-4 border-blue-200 bg-blue-50">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-sm text-blue-900">
            The user will receive an invitation email to join the app. After accepting, they will have access to pages defined by their assigned role.
          </AlertDescription>
        </Alert>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className={isRTL ? 'text-right' : ''}>
                  <FormLabel>{t('user_email')}</FormLabel>
                  <FormControl>
                    <Input placeholder="email@example.com" {...field} />
                  </FormControl>
                  <FormDescription>
                    Enter the email address of the person you want to invite.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role_id"
              render={({ field }) => (
                <FormItem className={isRTL ? 'text-right' : ''}>
                  <FormLabel>{t('select_role')}</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value} dir={isRTL ? 'rtl' : 'ltr'}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('select_role')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {isLoadingRoles ? (
                        <SelectItem value={null} disabled>{t('fetching_roles')}</SelectItem>
                      ) : (
                        roles?.map((role) => (
                          <SelectItem key={role.id} value={role.id}>
                            {role.role_name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Select the role that determines what pages and features the user can access.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button 
              type="submit" 
              className={`w-full ${isRTL ? 'flex-row-reverse' : ''}`} 
              disabled={inviteMutation.isPending}
            >
              {inviteMutation.isPending ? t('sending') : (
                <>
                  <UserPlus className="w-4 h-4 mr-2" />
                  {t('send_invite')}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}