/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import AIAssistant from './pages/AIAssistant';
import AnalyticsDashboard from './pages/AnalyticsDashboard';
import AppSettings from './pages/AppSettings';
import Approvals from './pages/Approvals';
import Assets from './pages/Assets';
import Benefits from './pages/Benefits';
import BudgetManagement from './pages/BudgetManagement';
import ChangeLog from './pages/ChangeLog';
import Companies from './pages/Companies';
import Dashboard from './pages/Dashboard';
import Departments from './pages/Departments';
import Documents from './pages/Documents';
import EOSBManagement from './pages/EOSBManagement';
import ESS from './pages/ESS';
import EmployeeRelations from './pages/EmployeeRelations';
import Employees from './pages/Employees';
import GOSIReporting from './pages/GOSIReporting';
import HRDocumentGenerator from './pages/HRDocumentGenerator';
import HRRequests from './pages/HRRequests';
import HealthSafety from './pages/HealthSafety';
import Home from './pages/Home';
import HousingAllowanceSettlement from './pages/HousingAllowanceSettlement';
import Insurance from './pages/Insurance';
import LeaveAccrualManagement from './pages/LeaveAccrualManagement';
import LeaveManagement from './pages/LeaveManagement';
import MSS from './pages/MSS';
import MasterData from './pages/MasterData';
import Offboarding from './pages/Offboarding';
import Onboarding from './pages/Onboarding';
import OrgStructure from './pages/OrgStructure';
import Payroll from './pages/Payroll';
import PayrollManagement from './pages/PayrollManagement';
import PerformanceManagement from './pages/PerformanceManagement';
import Projects from './pages/Projects';
import PublicHolidays from './pages/PublicHolidays';
import QIWA from './pages/QIWA';
import Recruitment from './pages/Recruitment';
import ReportBuilder from './pages/ReportBuilder';
import Reports from './pages/Reports';
import SINAD from './pages/SINAD';
import Shifts from './pages/Shifts';
import TicketAllowances from './pages/TicketAllowances';
import TimeManagement from './pages/TimeManagement';
import TimeTracking from './pages/TimeTracking';
import Training from './pages/Training';
import TravelExpense from './pages/TravelExpense';
import UserManagement from './pages/UserManagement';
import VacationSettlement from './pages/VacationSettlement';
import __Layout from './Layout.jsx';


export const PAGES = {
    "AIAssistant": AIAssistant,
    "AnalyticsDashboard": AnalyticsDashboard,
    "AppSettings": AppSettings,
    "Approvals": Approvals,
    "Assets": Assets,
    "Benefits": Benefits,
    "BudgetManagement": BudgetManagement,
    "ChangeLog": ChangeLog,
    "Companies": Companies,
    "Dashboard": Dashboard,
    "Departments": Departments,
    "Documents": Documents,
    "EOSBManagement": EOSBManagement,
    "ESS": ESS,
    "EmployeeRelations": EmployeeRelations,
    "Employees": Employees,
    "GOSIReporting": GOSIReporting,
    "HRDocumentGenerator": HRDocumentGenerator,
    "HRRequests": HRRequests,
    "HealthSafety": HealthSafety,
    "Home": Home,
    "HousingAllowanceSettlement": HousingAllowanceSettlement,
    "Insurance": Insurance,
    "LeaveAccrualManagement": LeaveAccrualManagement,
    "LeaveManagement": LeaveManagement,
    "MSS": MSS,
    "MasterData": MasterData,
    "Offboarding": Offboarding,
    "Onboarding": Onboarding,
    "OrgStructure": OrgStructure,
    "Payroll": Payroll,
    "PayrollManagement": PayrollManagement,
    "PerformanceManagement": PerformanceManagement,
    "Projects": Projects,
    "PublicHolidays": PublicHolidays,
    "QIWA": QIWA,
    "Recruitment": Recruitment,
    "ReportBuilder": ReportBuilder,
    "Reports": Reports,
    "SINAD": SINAD,
    "Shifts": Shifts,
    "TicketAllowances": TicketAllowances,
    "TimeManagement": TimeManagement,
    "TimeTracking": TimeTracking,
    "Training": Training,
    "TravelExpense": TravelExpense,
    "UserManagement": UserManagement,
    "VacationSettlement": VacationSettlement,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};