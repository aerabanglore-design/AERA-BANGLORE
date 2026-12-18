'use client';
// Maps screen keys to components. Drawers (OVERLAYS) and forms (MODALS) open on top of any screen.
import * as Customers from '@/features/customers';
import * as Sites from '@/features/sites';
import * as Jobs from '@/features/jobs';
import * as Stock from '@/features/stock';
import * as Staff from '@/features/staff';
import * as Settings from '@/features/settings';
import * as Accounts from '@/features/accounts';
import * as Renewals from '@/features/renewals';
import * as Payroll from '@/features/payroll';
import * as Banking from '@/features/banking';
import * as Fin from '@/features/finance';
import { Home as Dashboard } from '@/features/dashboard';

export const PAGES = {
  ...Customers.PAGES, ...Sites.PAGES, ...Jobs.PAGES, ...Stock.PAGES, ...Staff.PAGES, ...Settings.PAGES, ...Accounts.PAGES, ...Renewals.PAGES, ...Payroll.PAGES, ...Banking.PAGES,
  dashboard: Dashboard, 'billing-dashboard': Fin.BillingDashboard, 'recurring-billing': Fin.RecurringBilling, 'billing-runs': Fin.BillingRuns,
  invoices: Fin.Invoices, payments: Fin.Payments, outstanding: Fin.Outstanding, ledger: Fin.Ledger, expenses: Fin.Expenses,
};
export const OVERLAYS = { invoice: Fin.InvoiceDrawer, payment: Fin.PaymentDrawer, ...Customers.OVERLAYS, ...Sites.OVERLAYS, ...Jobs.OVERLAYS };
function PaymentNew({ params, onClose }) { return <Fin.RecordPayment preset={params} onClose={onClose} />; }
function ExpenseNew({ onClose }) { return <Fin.ExpenseForm onClose={onClose} />; }
export const MODALS = { 'payment-new': PaymentNew, 'expense-new': ExpenseNew, ...Customers.MODALS, ...Sites.MODALS, ...Jobs.MODALS };
