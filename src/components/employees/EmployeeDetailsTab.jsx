import React from 'react';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from '@/components/TranslationContext';
import { createPageUrl } from "@/utils";

export default function EmployeeDetailsTab({ formData, setFormData, companies = [], positions = [], employees = [], departments = [], refetchPositions }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';

  // Filter positions by selected company (show all positions, not just published)
  const availablePositions = formData.company_id
    ? positions.filter(p => p.company_id === formData.company_id)
    : positions;
  
  // Get potential managers (exclude the current employee being edited)
  const potentialManagers = employees.filter(emp => emp.id !== formData.id && emp.status === 'active');

  // When a position is selected, auto-fill department and job_title
  const handlePositionChange = (positionId) => {
    const selectedPosition = positions.find(p => p.id === positionId);
    if (selectedPosition) {
      setFormData({
        ...formData,
        position_id: positionId,
        job_title: selectedPosition.position_title,
        department: selectedPosition.department
      });
    } else {
      setFormData({
        ...formData,
        position_id: positionId,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Employee ID *</Label>
          <Input
            value={formData.employee_id}
            onChange={(e) => setFormData({...formData, employee_id: e.target.value})}
            placeholder="e.g., EMP001"
            required
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Company</Label>
          <Select
            value={formData.company_id}
            onValueChange={(val) => setFormData({...formData, company_id: val})}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select company" />
            </SelectTrigger>
            <SelectContent>
              {companies.map(company => (
                <SelectItem key={company.id} value={company.id}>
                  {company.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>First Name *</Label>
          <Input
            value={formData.first_name}
            onChange={(e) => setFormData({...formData, first_name: e.target.value})}
            required
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Last Name *</Label>
          <Input
            value={formData.last_name}
            onChange={(e) => setFormData({...formData, last_name: e.target.value})}
            required
          />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>First Name (Arabic)</Label>
          <Input
            value={formData.first_name_ar}
            onChange={(e) => setFormData({...formData, first_name_ar: e.target.value})}
            dir="rtl"
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Last Name (Arabic)</Label>
          <Input
            value={formData.last_name_ar}
            onChange={(e) => setFormData({...formData, last_name_ar: e.target.value})}
            dir="rtl"
          />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Email *</Label>
          <Input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({...formData, email: e.target.value})}
            required
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Phone</Label>
          <Input
            value={formData.phone}
            onChange={(e) => setFormData({...formData, phone: e.target.value})}
          />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>National ID / Iqama *</Label>
          <Input
            value={formData.national_id}
            onChange={(e) => setFormData({...formData, national_id: e.target.value})}
            required
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Passport Number</Label>
          <Input
            value={formData.passport_number}
            onChange={(e) => setFormData({...formData, passport_number: e.target.value})}
          />
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Date of Birth</Label>
          <Input
            type="date"
            value={formData.date_of_birth}
            onChange={(e) => setFormData({...formData, date_of_birth: e.target.value})}
          />
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Gender</Label>
          <Select
            value={formData.gender}
            onValueChange={(val) => setFormData({...formData, gender: val})}
          >
            <SelectTrigger><SelectValue placeholder="Select gender" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="male">Male</SelectItem>
              <SelectItem value="female">Female</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Marital Status</Label>
          <Select
            value={formData.marital_status}
            onValueChange={(val) => setFormData({...formData, marital_status: val})}
          >
            <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="single">Single</SelectItem>
              <SelectItem value="married">Married</SelectItem>
              <SelectItem value="divorced">Divorced</SelectItem>
              <SelectItem value="widowed">Widowed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>{language === 'ar' ? 'الجنسية' : 'Nationality'}</Label>
          <Select
            value={formData.nationality || ''}
            onValueChange={(val) => setFormData({...formData, nationality: val})}
          >
            <SelectTrigger>
              <SelectValue placeholder={language === 'ar' ? 'اختر الجنسية' : 'Select nationality'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Saudi Arabia">Saudi Arabia</SelectItem>
              <SelectItem value="United Arab Emirates">United Arab Emirates</SelectItem>
              <SelectItem value="Qatar">Qatar</SelectItem>
              <SelectItem value="Kuwait">Kuwait</SelectItem>
              <SelectItem value="Bahrain">Bahrain</SelectItem>
              <SelectItem value="Oman">Oman</SelectItem>
              <SelectItem value="Egypt">Egypt</SelectItem>
              <SelectItem value="Jordan">Jordan</SelectItem>
              <SelectItem value="Lebanon">Lebanon</SelectItem>
              <SelectItem value="Syria">Syria</SelectItem>
              <SelectItem value="Iraq">Iraq</SelectItem>
              <SelectItem value="Yemen">Yemen</SelectItem>
              <SelectItem value="Morocco">Morocco</SelectItem>
              <SelectItem value="Algeria">Algeria</SelectItem>
              <SelectItem value="Tunisia">Tunisia</SelectItem>
              <SelectItem value="Sudan">Sudan</SelectItem>
              <SelectItem value="Libya">Libya</SelectItem>
              <SelectItem value="Palestine">Palestine</SelectItem>
              <SelectItem value="India">India</SelectItem>
              <SelectItem value="Pakistan">Pakistan</SelectItem>
              <SelectItem value="Bangladesh">Bangladesh</SelectItem>
              <SelectItem value="Philippines">Philippines</SelectItem>
              <SelectItem value="Indonesia">Indonesia</SelectItem>
              <SelectItem value="Sri Lanka">Sri Lanka</SelectItem>
              <SelectItem value="Nepal">Nepal</SelectItem>
              <SelectItem value="United States">United States</SelectItem>
              <SelectItem value="United Kingdom">United Kingdom</SelectItem>
              <SelectItem value="Canada">Canada</SelectItem>
              <SelectItem value="Australia">Australia</SelectItem>
              <SelectItem value="Germany">Germany</SelectItem>
              <SelectItem value="France">France</SelectItem>
              <SelectItem value="Other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>{language === 'ar' ? 'أهلية التأمينات' : 'GOSI Eligibility'}</Label>
          <Select
            value={formData.gosi_eligibility || ''}
            onValueChange={(val) => setFormData({...formData, gosi_eligibility: val})}
          >
            <SelectTrigger>
              <SelectValue placeholder={language === 'ar' ? 'اختر الأهلية' : 'Select eligibility'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="saudi">{language === 'ar' ? 'سعودي' : 'Saudi'}</SelectItem>
              <SelectItem value="non_saudi">{language === 'ar' ? 'غير سعودي' : 'Non-Saudi'}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Hire Date *</Label>
          <Input
            type="date"
            value={formData.hire_date}
            onChange={(e) => setFormData({...formData, hire_date: e.target.value})}
            required
          />
        </div>
      </div>

      {/* Position Selection */}
      <div className="p-4 bg-gradient-to-r from-emerald-50 to-blue-50 rounded-lg border-2 border-emerald-200">
        <h3 className={`font-semibold text-slate-900 mb-4 ${isRTL ? 'text-right' : ''}`}>Position & Role</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className={isRTL ? 'text-right block' : ''}>Position</Label>
              <div className="flex items-center gap-2">
                {refetchPositions && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => { refetchPositions(); }}
                    className="text-xs text-emerald-600 hover:text-emerald-700 h-auto py-1"
                  >
                    <RefreshCw className="w-3 h-3 mr-1" />
                    Refresh
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => window.open(createPageUrl('OrgStructure'), '_blank')}
                  className="text-xs text-blue-600 hover:text-blue-700 h-auto py-1"
                >
                  <ExternalLink className="w-3 h-3 mr-1" />
                  Create Position
                </Button>
              </div>
            </div>
            <Select
              value={formData.position_id || 'none'}
              onValueChange={(val) => handlePositionChange(val === 'none' ? null : val)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select position" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (Use Job Title)</SelectItem>
                {availablePositions.map(position => (
                  <SelectItem key={position.id} value={position.id}>
                    {position.position_title} ({position.department})
                    {position.salary_range_max > 0 && ` • Budget: ${position.salary_range_min?.toLocaleString() || 0}-${position.salary_range_max.toLocaleString()} SAR`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className={`text-xs text-slate-500 mt-1 ${isRTL ? 'text-right' : ''}`}>
              Salary must be within position budget. Create positions with salary ranges first.
            </p>
          </div>
          <div>
            <Label className={isRTL ? 'text-right block' : ''}>Job Title (Legacy) *</Label>
            <Input
              value={formData.job_title}
              onChange={(e) => setFormData({...formData, job_title: e.target.value})}
              placeholder="e.g., Software Engineer"
              required
            />
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Department</Label>
          <Select
            value={formData.department}
            onValueChange={(val) => {
              const selectedDept = departments.find(d => d.name === val);
              setFormData({
                ...formData,
                department: val,
                cost_center: selectedDept?.cost_center || formData.cost_center || ''
              });
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent>
              {departments
                .filter((dept, idx, arr) => arr.findIndex(d => d.name === dept.name) === idx)
                .map(dept => (
                  <SelectItem key={dept.id} value={dept.name}>
                    {dept.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Cost Center</Label>
          <Input
            value={formData.cost_center || ''}
            onChange={(e) => setFormData({...formData, cost_center: e.target.value})}
            placeholder="e.g., CC-1001"
          />
          <p className="text-xs text-slate-500 mt-1">Auto-filled from department, or override manually.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Reporting Manager</Label>
          <Select
            value={formData.manager_id || 'none'}
            onValueChange={(val) => setFormData({...formData, manager_id: val === 'none' ? null : val})}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select reporting manager" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {potentialManagers.map(manager => {
                const managerPosition = positions.find(p => p.id === manager.position_id);
                const positionLabel = managerPosition ? managerPosition.position_title : manager.job_title;
                return (
                  <SelectItem key={manager.id} value={manager.id}>
                    {manager.first_name} {manager.last_name} — {positionLabel}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label className={isRTL ? 'text-right block' : ''}>Employment Type</Label>
          <Select
            value={formData.employment_type}
            onValueChange={(val) => setFormData({...formData, employment_type: val})}
          >
            <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="full_time">Full Time</SelectItem>
              <SelectItem value="part_time">Part Time</SelectItem>
              <SelectItem value="contract">Contract</SelectItem>
              <SelectItem value="temporary">Temporary</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg border border-blue-200">
          <div>
            <Label className={`font-medium ${isRTL ? 'text-right block' : ''}`}>
              {language === 'ar' ? 'تمكين الخدمة الذاتية' : 'ESS Portal Access'}
            </Label>
            <p className={`text-xs text-slate-500 mt-1 ${isRTL ? 'text-right' : ''}`}>
              {language === 'ar' ? 'السماح للموظف بالوصول إلى بوابة الخدمة الذاتية' : 'Allow employee to access Employee Self-Service portal'}
            </p>
          </div>
          <Switch
            checked={formData.ess_enabled !== false}
            onCheckedChange={(checked) => setFormData({...formData, ess_enabled: checked})}
          />
        </div>
      </div>

      <div>
        <Label className={isRTL ? 'text-right block' : ''}>Status</Label>
        <Select
          value={formData.status}
          onValueChange={(val) => setFormData({...formData, status: val})}
        >
          <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="on_leave">On Leave</SelectItem>
            <SelectItem value="terminated">Terminated</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}